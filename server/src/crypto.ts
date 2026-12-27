import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scrypt as scryptCallback,
} from "node:crypto";

const KEY_LEN = 32;

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      keylen,
      { ...options, maxmem: 128 * 1024 * 1024 },
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      }
    );
  });
}

export interface KdfParams {
  algo: "scrypt";
  N: number;
  r: number;
  p: number;
  salt: string; // base64
}

export interface EncryptedBlob {
  iv: string; // base64
  tag: string; // base64
  data: string; // base64
}

export function newSalt(): Buffer {
  return randomBytes(16);
}

export async function deriveKey(
  passphrase: string,
  salt: Buffer,
  params: { N: number; r: number; p: number }
): Promise<Buffer> {
  return scryptAsync(passphrase, salt, KEY_LEN, params);
}

export function encrypt(key: Buffer, plaintext: string): EncryptedBlob {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    data: data.toString("base64"),
  };
}

export function decrypt(key: Buffer, blob: EncryptedBlob): string {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(blob.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(blob.tag, "base64"));
  const data = Buffer.concat([
    decipher.update(Buffer.from(blob.data, "base64")),
    decipher.final(),
  ]);
  return data.toString("utf8");
}
