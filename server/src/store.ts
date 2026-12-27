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

interface SecretEntry {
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
  secrets: SecretEntry[];
}

interface SecretData {
  name: string;
  value: string;
  note: string;
  filename: string;
  fields: SecretField[];
}

export interface SecretField {
  key: string;
  value: string;
}

export interface Project {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SecretSummary {
  id: string;
  name: string;
  filename: string;
  projectId: string | null;
  fields: SecretField[];
  createdAt: string;
  updatedAt: string;
}

export interface Secret extends SecretSummary {
  value: string;
  note: string;
}

// Tolerantly upgrade vault files from older versions that lack `projects`,
// `projectId`, and `parentId` fields.
function normalize(file: VaultFile): VaultFile {
  if (!Array.isArray(file.projects)) file.projects = [];
  for (const project of file.projects) {
    if (typeof project.parentId !== "string") project.parentId = null;
  }
  for (const entry of file.secrets) {
    if (typeof entry.projectId !== "string") entry.projectId = null;
  }
  return file;
}

function normalizeFields(fields: unknown): SecretField[] {
  if (!Array.isArray(fields)) return [];
  return fields
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
    .map((f) => ({
      key: typeof f.key === "string" ? f.key : "",
      value: typeof f.value === "string" ? f.value : "",
    }))
    .filter((f) => f.key !== "");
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
        version: 4,
        kdf: { ...KDF, salt: salt.toString("base64") },
        verify: encrypt(key, VERIFY_TEXT),
        projects: [],
        secrets: [],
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
    // Promote child projects up one level (no data loss).
    for (const child of this.file.projects) {
      if (child.parentId === id) child.parentId = project.parentId;
    }
    this.file.projects.splice(idx, 1);
    // Unassign secrets that belonged directly to this project.
    for (const entry of this.file.secrets) {
      if (entry.projectId === id) entry.projectId = null;
    }
    this.persist();
    return true;
  }

  // ---- Secrets ----

  list(): SecretSummary[] {
    return this.file.secrets.map((entry) => {
      const data = this.readData(entry);
      return {
        id: entry.id,
        name: data.name,
        filename: data.filename,
        projectId: entry.projectId,
        fields: data.fields,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
      };
    });
  }

  get(id: string): Secret | undefined {
    const entry = this.file.secrets.find((s) => s.id === id);
    if (!entry) return undefined;
    const data = this.readData(entry);
    return {
      id: entry.id,
      name: data.name,
      value: data.value,
      note: data.note,
      filename: data.filename,
      fields: data.fields,
      projectId: entry.projectId,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  add(input: {
    name: string;
    value: string;
    note: string;
    filename: string;
    fields: SecretField[];
    projectId: string | null;
  }): Secret {
    this.assertProject(input.projectId);
    const data: SecretData = {
      name: input.name,
      value: input.value,
      note: input.note,
      filename: input.filename,
      fields: normalizeFields(input.fields),
    };
    const now = new Date().toISOString();
    const entry: SecretEntry = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      projectId: input.projectId,
      blob: encrypt(this.key, JSON.stringify(data)),
    };
    this.file.secrets.push(entry);
    this.persist();
    return {
      id: entry.id,
      name: data.name,
      value: data.value,
      note: data.note,
      filename: data.filename,
      fields: data.fields,
      projectId: entry.projectId,
      createdAt: now,
      updatedAt: now,
    };
  }

  update(
    id: string,
    patch: {
      name?: string;
      value?: string;
      note?: string;
      filename?: string;
      fields?: SecretField[];
      projectId?: string | null;
    }
  ): Secret | undefined {
    const entry = this.file.secrets.find((s) => s.id === id);
    if (!entry) return undefined;
    const current = this.readData(entry);
    const next: SecretData = {
      name: patch.name ?? current.name,
      value: patch.value ?? current.value,
      note: patch.note ?? current.note,
      filename: patch.filename ?? current.filename,
      fields:
        patch.fields !== undefined
          ? normalizeFields(patch.fields)
          : current.fields,
    };
    const nextProjectId =
      patch.projectId !== undefined ? patch.projectId : entry.projectId;
    this.assertProject(nextProjectId);
    entry.blob = encrypt(this.key, JSON.stringify(next));
    entry.projectId = nextProjectId;
    entry.updatedAt = new Date().toISOString();
    this.persist();
    return {
      id,
      name: next.name,
      value: next.value,
      note: next.note,
      filename: next.filename,
      fields: next.fields,
      projectId: nextProjectId,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  remove(id: string): boolean {
    const idx = this.file.secrets.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    this.file.secrets.splice(idx, 1);
    this.persist();
    return true;
  }

  exportEncrypted(): Buffer {
    return Buffer.from(JSON.stringify(this.file, null, 2), "utf8");
  }

  // ---- Internals ----

  private readData(entry: SecretEntry): SecretData {
    const raw = JSON.parse(decrypt(this.key, entry.blob)) as Partial<SecretData>;
    return {
      name: typeof raw.name === "string" ? raw.name : "",
      value: typeof raw.value === "string" ? raw.value : "",
      note: typeof raw.note === "string" ? raw.note : "",
      filename: typeof raw.filename === "string" ? raw.filename : "",
      fields: normalizeFields(raw.fields),
    };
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
    // Cycle check: the new parent must not be a descendant of this project.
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
