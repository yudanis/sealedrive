import fs from "node:fs";
import {
  CREDS_PATH,
  ensureDataDir,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  GOOGLE_REDIRECT_URI,
} from "./config.js";

// undici's `BodyInit` union rejects a generic `Uint8Array` under TS 5.9 even
// though it is valid at runtime. Derive the expected body type from `fetch`.
type FetchBody = NonNullable<NonNullable<Parameters<typeof fetch>[1]>["body"]>;

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
const SCOPES = "https://www.googleapis.com/auth/drive.file";
const FILE_NAME = "sealedrive-vault.json";
const APP_PROP = "sealedrive-app";

interface StoredCreds {
  access_token: string;
  refresh_token?: string;
  expiry_date?: number;
  email?: string;
}

let cachedCreds: StoredCreds | null = null;

function loadCreds(): StoredCreds | null {
  if (cachedCreds) return cachedCreds;
  if (fs.existsSync(CREDS_PATH)) {
    cachedCreds = JSON.parse(fs.readFileSync(CREDS_PATH, "utf8")) as StoredCreds;
    return cachedCreds;
  }
  return null;
}

function saveCreds(creds: StoredCreds): void {
  ensureDataDir();
  cachedCreds = creds;
  fs.writeFileSync(CREDS_PATH, JSON.stringify(creds, null, 2), { mode: 0o600 });
}

export function getGoogleStatus(): { connected: boolean; email: string | null } {
  const creds = loadCreds();
  return { connected: !!creds, email: creds?.email ?? null };
}

export function buildAuthUrl(): string {
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: "code",
    scope: SCOPES,
    access_type: "offline",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeCode(code: string): Promise<StoredCreds> {
  const body = new URLSearchParams({
    code,
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    redirect_uri: GOOGLE_REDIRECT_URI,
    grant_type: "authorization_code",
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`OAuth token exchange failed: ${await res.text()}`);
  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };
  const stored: StoredCreds = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expiry_date: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  const info = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${data.access_token}` },
  });
  if (info.ok) {
    const user = (await info.json()) as { email?: string };
    stored.email = user.email;
  }
  saveCreds(stored);
  return stored;
}

export function disconnect(): void {
  if (fs.existsSync(CREDS_PATH)) fs.rmSync(CREDS_PATH);
  cachedCreds = null;
}

async function getAccessToken(): Promise<string> {
  const creds = loadCreds();
  if (!creds) throw new Error("Not connected to Google Drive");
  if (creds.expiry_date && Date.now() < creds.expiry_date - 60_000) {
    return creds.access_token;
  }
  if (!creds.refresh_token) {
    throw new Error("Missing refresh token — reconnect Google Drive");
  }
  const body = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    refresh_token: creds.refresh_token,
    grant_type: "refresh_token",
  });
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`Token refresh failed: ${await res.text()}`);
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  creds.access_token = data.access_token;
  creds.expiry_date = Date.now() + (data.expires_in ?? 3600) * 1000;
  saveCreds(creds);
  return creds.access_token;
}

async function findVaultFile(token: string): Promise<{ id: string } | null> {
  const q = new URLSearchParams({
    spaces: "drive",
    fields: "files(id,name)",
    q: `name = '${FILE_NAME}' and appProperties has { key='${APP_PROP}' and value='1' }`,
  });
  const res = await fetch(`${DRIVE_FILES}?${q.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive list failed: ${await res.text()}`);
  const data = (await res.json()) as { files?: { id: string; name: string }[] };
  return data.files?.length ? { id: data.files[0].id } : null;
}

function buildMultipart(
  boundary: string,
  metadata: Record<string, unknown>,
  content: Buffer
): Uint8Array {
  const meta = JSON.stringify(metadata);
  const combined = Buffer.concat([
    Buffer.from(`--${boundary}\r\n`),
    Buffer.from(`Content-Type: application/json; charset=UTF-8\r\n\r\n`),
    Buffer.from(meta, "utf8"),
    Buffer.from(`\r\n--${boundary}\r\n`),
    Buffer.from(`Content-Type: application/json\r\n\r\n`),
    content,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return Uint8Array.from(combined);
}

export async function pushVault(
  content: Buffer
): Promise<{ fileId: string; created: boolean }> {
  const token = await getAccessToken();
  const existing = await findVaultFile(token);
  const metadata = {
    name: FILE_NAME,
    mimeType: "application/json",
    appProperties: { [APP_PROP]: "1" },
  };
  const boundary = `sealedrive_${Date.now()}`;
  const body = buildMultipart(boundary, metadata, content);
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": `multipart/related; boundary=${boundary}`,
  };

  if (existing) {
    const res = await fetch(
      `${DRIVE_FILES}/${existing.id}?uploadType=multipart`,
      { method: "PATCH", headers, body: body as unknown as FetchBody }
    );
    if (!res.ok) throw new Error(`Drive update failed: ${await res.text()}`);
    return { fileId: existing.id, created: false };
  }

  const res = await fetch(`${DRIVE_FILES}?uploadType=multipart`, {
    method: "POST",
    headers,
    body: body as unknown as FetchBody,
  });
  if (!res.ok) throw new Error(`Drive upload failed: ${await res.text()}`);
  const data = (await res.json()) as { id: string };
  return { fileId: data.id, created: true };
}

export async function pullVault(): Promise<Buffer> {
  const token = await getAccessToken();
  const existing = await findVaultFile(token);
  if (!existing) throw new Error("No vault file found in Drive");
  const res = await fetch(`${DRIVE_FILES}/${existing.id}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Drive download failed: ${await res.text()}`);
  return Buffer.from(await res.arrayBuffer());
}
