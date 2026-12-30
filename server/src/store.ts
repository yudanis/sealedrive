import fs from "node:fs";
import { randomUUID } from "node:crypto";
import {
  decrypt,
  deriveKey,
  encrypt,
  newSalt,
  type EncryptedBlob,
  type KdfParams,
} from "./crypto.js";
import { ensureDataDir, VAULT_PATH } from "./config.js";

const KDF = { algo: "scrypt" as const, N: 32768, r: 8, p: 1 };
const VERIFY_TEXT = "sealedrive:ok";

function verifyKey(key: Buffer, verify: EncryptedBlob): boolean {
  try {
    return decrypt(key, verify) === VERIFY_TEXT;
  } catch {
    return false;
  }
}

interface ProjectEntry {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface EntryRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  projectId: string | null;
  blob: EncryptedBlob;
}

interface VaultFile {
  version: number;
  kdf: KdfParams;
  verify: EncryptedBlob;
  projects: ProjectEntry[];
  entries: EntryRecord[];
}

// A single named secret value (an env file, certificate, key, password, …).
export interface Secret {
  name: string;
  value: string;
}

// A non-secret variable (domain, IP, port, username, …).
export interface Variable {
  key: string;
  value: string;
}

interface EntryData {
  name: string;
  note: string;
  secrets: Secret[];
  variables: Variable[];
}

export interface Project {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EntrySummary {
  id: string;
  name: string;
  projectId: string | null;
  secretNames: string[];
  variables: Variable[];
  createdAt: string;
  updatedAt: string;
}

export interface Entry {
  id: string;
  name: string;
  projectId: string | null;
  secrets: Secret[];
  variables: Variable[];
  note: string;
  createdAt: string;
  updatedAt: string;
}

// Tolerantly upgrade vault files from older versions.
function normalize(file: VaultFile): VaultFile {
  if (!Array.isArray(file.projects)) file.projects = [];
  for (const project of file.projects) {
    if (typeof project.parentId !== "string") project.parentId = null;
  }
  // Older vault files stored entries under the `secrets` key.
  const raw = file as unknown as {
    entries?: EntryRecord[];
    secrets?: EntryRecord[];
  };
  if (!Array.isArray(raw.entries)) {
    file.entries = Array.isArray(raw.secrets) ? raw.secrets : [];
  }
  for (const entry of file.entries) {
    if (typeof entry.projectId !== "string") entry.projectId = null;
  }
  return file;
}

function normalizeVariables(value: unknown): Variable[] {
  const items = Array.isArray(value) ? value : [];
  return items
    .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
    .map((v) => ({
      key: typeof v.key === "string" ? v.key : "",
      value: typeof v.value === "string" ? v.value : "",
    }))
    .filter((v) => v.key !== "");
}

function normalizeSecrets(value: unknown): Secret[] {
  const items = Array.isArray(value) ? value : [];
  return items
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .map((s) => ({
      name: typeof s.name === "string" ? s.name : "",
      value: typeof s.value === "string" ? s.value : "",
    }));
}

export class Vault {
  private key: Buffer;
  private file: VaultFile;

  private constructor(key: Buffer, file: VaultFile) {
    this.key = key;
    this.file = normalize(file);
  }

  static exists(): boolean {
    return fs.existsSync(VAULT_PATH);
  }

  static async unlock(
    passphrase: string
  ): Promise<{ vault: Vault; created: boolean }> {
    ensureDataDir();
    if (!fs.existsSync(VAULT_PATH)) {
      const salt = newSalt();
      const key = await deriveKey(passphrase, salt, KDF);
      const file: VaultFile = {
        version: 6,
        kdf: { ...KDF, salt: salt.toString("base64") },
        verify: encrypt(key, VERIFY_TEXT),
        projects: [],
        entries: [],
      };
      const vault = new Vault(key, file);
      vault.persist();
      return { vault, created: true };
    }

    const file = JSON.parse(fs.readFileSync(VAULT_PATH, "utf8")) as VaultFile;
    const key = await deriveKey(passphrase, Buffer.from(file.kdf.salt, "base64"), {
      N: file.kdf.N,
      r: file.kdf.r,
      p: file.kdf.p,
    });
    if (!verifyKey(key, file.verify)) {
      throw new Error("Invalid passphrase");
    }
    return { vault: new Vault(key, file), created: false };
  }

  static async importEncrypted(
    passphrase: string,
    raw: string
  ): Promise<Vault> {
    const file = JSON.parse(raw) as VaultFile;
    const key = await deriveKey(passphrase, Buffer.from(file.kdf.salt, "base64"), {
      N: file.kdf.N,
      r: file.kdf.r,
      p: file.kdf.p,
    });
    if (!verifyKey(key, file.verify)) {
      throw new Error("Invalid passphrase for the synced vault");
    }
    const vault = new Vault(key, file);
    vault.persist();
    return vault;
  }

  // ---- Projects ----

  listProjects(): Project[] {
    return this.file.projects.map((p) => ({ ...p }));
  }

  addProject(name: string, parentId: string | null = null): Project {
    const trimmed = name.trim();
    this.assertProjectNameAvailable(trimmed, parentId);
    this.assertParentExists(parentId);
    const now = new Date().toISOString();
    const project: ProjectEntry = {
      id: randomUUID(),
      name: trimmed,
      parentId,
      createdAt: now,
      updatedAt: now,
    };
    this.file.projects.push(project);
    this.persist();
    return { ...project };
  }

  updateProject(
    id: string,
    patch: { name?: string; parentId?: string | null }
  ): Project | undefined {
    const project = this.file.projects.find((p) => p.id === id);
    if (!project) return undefined;
    if (patch.name !== undefined) {
      const trimmed = patch.name.trim();
      this.assertProjectNameAvailable(trimmed, project.parentId, id);
      project.name = trimmed;
    }
    if (patch.parentId !== undefined) {
      this.assertValidParent(id, patch.parentId);
      project.parentId = patch.parentId;
    }
    project.updatedAt = new Date().toISOString();
    this.persist();
    return { ...project };
  }

  removeProject(id: string): boolean {
    const idx = this.file.projects.findIndex((p) => p.id === id);
    if (idx === -1) return false;
    const project = this.file.projects[idx];
    for (const child of this.file.projects) {
      if (child.parentId === id) child.parentId = project.parentId;
    }
    this.file.projects.splice(idx, 1);
    for (const entry of this.file.entries) {
      if (entry.projectId === id) entry.projectId = null;
    }
    this.persist();
    return true;
  }

  // ---- Entries ----

  listEntries(): EntrySummary[] {
    return this.file.entries.map((record) => {
      const data = this.readData(record);
      return {
        id: record.id,
        name: data.name,
        projectId: record.projectId,
        secretNames: data.secrets.map((s) => s.name),
        variables: data.variables,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      };
    });
  }

  getEntry(id: string): Entry | undefined {
    const record = this.file.entries.find((e) => e.id === id);
    if (!record) return undefined;
    const data = this.readData(record);
    return {
      id: record.id,
      name: data.name,
      projectId: record.projectId,
      secrets: data.secrets,
      variables: data.variables,
      note: data.note,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  addEntry(input: {
    name: string;
    note: string;
    secrets: Secret[];
    variables: Variable[];
    projectId: string | null;
  }): Entry {
    this.assertProject(input.projectId);
    const data: EntryData = {
      name: input.name,
      note: input.note,
      secrets: normalizeSecrets(input.secrets),
      variables: normalizeVariables(input.variables),
    };
    const now = new Date().toISOString();
    const record: EntryRecord = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      projectId: input.projectId,
      blob: encrypt(this.key, JSON.stringify(data)),
    };
    this.file.entries.push(record);
    this.persist();
    return {
      id: record.id,
      name: data.name,
      projectId: record.projectId,
      secrets: data.secrets,
      variables: data.variables,
      note: data.note,
      createdAt: now,
      updatedAt: now,
    };
  }

  updateEntry(
    id: string,
    patch: {
      name?: string;
      note?: string;
      secrets?: Secret[];
      variables?: Variable[];
      projectId?: string | null;
    }
  ): Entry | undefined {
    const record = this.file.entries.find((e) => e.id === id);
    if (!record) return undefined;
    const current = this.readData(record);
    const next: EntryData = {
      name: patch.name ?? current.name,
      note: patch.note ?? current.note,
      secrets:
        patch.secrets !== undefined
          ? normalizeSecrets(patch.secrets)
          : current.secrets,
      variables:
        patch.variables !== undefined
          ? normalizeVariables(patch.variables)
          : current.variables,
    };
    const nextProjectId =
      patch.projectId !== undefined ? patch.projectId : record.projectId;
    this.assertProject(nextProjectId);
    record.blob = encrypt(this.key, JSON.stringify(next));
    record.projectId = nextProjectId;
    record.updatedAt = new Date().toISOString();
    this.persist();
    return {
      id,
      name: next.name,
      projectId: nextProjectId,
      secrets: next.secrets,
      variables: next.variables,
      note: next.note,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  removeEntry(id: string): boolean {
    const idx = this.file.entries.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    this.file.entries.splice(idx, 1);
    this.persist();
    return true;
  }

  exportEncrypted(): Buffer {
    return Buffer.from(JSON.stringify(this.file, null, 2), "utf8");
  }

  // ---- Internals ----

  private readData(record: EntryRecord): EntryData {
    const raw = JSON.parse(decrypt(this.key, record.blob)) as Record<
      string,
      unknown
    >;
    const name = typeof raw.name === "string" ? raw.name : "";
    const note = typeof raw.note === "string" ? raw.note : "";

    let secrets: Secret[];
    if (Array.isArray(raw.secrets)) {
      secrets = normalizeSecrets(raw.secrets);
    } else if (Array.isArray(raw.files)) {
      // Old shape: files = [{ filename, content }].
      secrets = (raw.files as Record<string, unknown>[])
        .filter((f) => !!f && typeof f === "object")
        .map((f) => ({
          name: typeof f.filename === "string" ? f.filename : "",
          value: typeof f.content === "string" ? f.content : "",
        }));
    } else {
      // Legacy shape: single { value, filename }.
      const value = typeof raw.value === "string" ? raw.value : "";
      const filename = typeof raw.filename === "string" ? raw.filename : "";
      secrets =
        value === "" ? [] : [{ name: filename || "value", value }];
    }

    const variables = normalizeVariables(raw.variables ?? raw.fields);

    return { name, note, secrets, variables };
  }

  private assertProject(projectId: string | null): void {
    if (
      projectId !== null &&
      !this.file.projects.some((p) => p.id === projectId)
    ) {
      throw new Error("Unknown project");
    }
  }

  private assertParentExists(parentId: string | null): void {
    if (parentId !== null && !this.file.projects.some((p) => p.id === parentId)) {
      throw new Error("Unknown parent project");
    }
  }

  private assertValidParent(projectId: string, parentId: string | null): void {
    if (parentId === null) return;
    if (parentId === projectId) {
      throw new Error("A project cannot be its own parent");
    }
    const parent = this.file.projects.find((p) => p.id === parentId);
    if (!parent) {
      throw new Error("Unknown parent project");
    }
    let cursor: string | null = parent.id;
    while (cursor !== null) {
      if (cursor === projectId) {
        throw new Error("Cannot move a project under one of its own sub-groups");
      }
      cursor =
        this.file.projects.find((p) => p.id === cursor)?.parentId ?? null;
    }
  }

  private assertProjectNameAvailable(
    name: string,
    parentId: string | null,
    exceptId?: string
  ): void {
    const exists = this.file.projects.some(
      (p) =>
        p.id !== exceptId &&
        p.parentId === parentId &&
        p.name.toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      throw new Error("A group with this name already exists here");
    }
  }

  private persist(): void {
    ensureDataDir();
    const tmp = `${VAULT_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.file, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, VAULT_PATH);
  }
}
