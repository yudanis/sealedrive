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

interface SecretEntry {
  id: string;
  createdAt: string;
  updatedAt: string;
  blob: EncryptedBlob;
}

interface VaultFile {
  version: 1;
  kdf: KdfParams;
  verify: EncryptedBlob;
  secrets: SecretEntry[];
}

interface SecretData {
  name: string;
  value: string;
  note: string;
}

export interface Secret extends SecretData {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecretSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export class Vault {
  private key: Buffer;
  private file: VaultFile;

  private constructor(key: Buffer, file: VaultFile) {
    this.key = key;
    this.file = file;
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
        version: 1,
        kdf: { ...KDF, salt: salt.toString("base64") },
        verify: encrypt(key, VERIFY_TEXT),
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

  list(): SecretSummary[] {
    return this.file.secrets.map((entry) => {
      const data = JSON.parse(decrypt(this.key, entry.blob)) as SecretData;
      return {
        id: entry.id,
        name: data.name,
        createdAt: entry.createdAt,
        updatedAt: entry.updatedAt,
      };
    });
  }

  get(id: string): Secret | undefined {
    const entry = this.file.secrets.find((s) => s.id === id);
    if (!entry) return undefined;
    const data = JSON.parse(decrypt(this.key, entry.blob)) as SecretData;
    return {
      id: entry.id,
      name: data.name,
      value: data.value,
      note: data.note,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  }

  add(name: string, value: string, note = ""): Secret {
    const now = new Date().toISOString();
    const entry: SecretEntry = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      blob: encrypt(this.key, JSON.stringify({ name, value, note })),
    };
    this.file.secrets.push(entry);
    this.persist();
    return { id: entry.id, name, value, note, createdAt: now, updatedAt: now };
  }

  update(
    id: string,
    patch: { name?: string; value?: string; note?: string }
  ): Secret | undefined {
    const entry = this.file.secrets.find((s) => s.id === id);
    if (!entry) return undefined;
    const current = JSON.parse(decrypt(this.key, entry.blob)) as SecretData;
    const next: SecretData = {
      name: patch.name ?? current.name,
      value: patch.value ?? current.value,
      note: patch.note ?? current.note,
    };
    entry.blob = encrypt(this.key, JSON.stringify(next));
    entry.updatedAt = new Date().toISOString();
    this.persist();
    return {
      id,
      name: next.name,
      value: next.value,
      note: next.note,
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

  private persist(): void {
    ensureDataDir();
    const tmp = `${VAULT_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.file, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, VAULT_PATH);
  }
}
