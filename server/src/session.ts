import { randomBytes } from "node:crypto";
import type { Vault } from "./store.js";

export const SESSION_COOKIE = "sd_session";

// In-memory session store. Keys are held in memory only, so a server
// restart always locks the vault again.
const sessions = new Map<string, Vault>();

export function createSession(vault: Vault): string {
  const token = randomBytes(32).toString("base64url");
  sessions.set(token, vault);
  return token;
}

export function getSession(token: string | undefined): Vault | undefined {
  return token ? sessions.get(token) : undefined;
}

export function setSessionVault(token: string | undefined, vault: Vault): void {
  if (token) sessions.set(token, vault);
}

export function destroySession(token: string | undefined): void {
  if (token) sessions.delete(token);
}
