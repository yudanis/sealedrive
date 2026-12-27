import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

export const PORT = Number(process.env.PORT ?? 4123);
export const DATA_DIR =
  process.env.SEALEDRIVE_DATA_DIR ?? path.join(os.homedir(), ".sealedrive");

export const VAULT_PATH = path.join(DATA_DIR, "vault.json");
export const CREDS_PATH = path.join(DATA_DIR, "google-credentials.json");

export const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID ?? "";
export const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET ?? "";
export const GOOGLE_REDIRECT_URI =
  process.env.GOOGLE_REDIRECT_URI ?? `http://localhost:${PORT}/api/sync/callback`;

export function ensureDataDir(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
}
