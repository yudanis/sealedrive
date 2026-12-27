import type {
  Project,
  Secret,
  SecretField,
  SecretSummary,
  Status,
  SyncStatus,
} from "./types";

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  status: () => request<Status>("/api/status"),
  unlock: (passphrase: string) =>
    request<{ unlocked: boolean; created: boolean }>("/api/unlock", {
      method: "POST",
      body: JSON.stringify({ passphrase }),
    }),
  lock: () => request<{ locked: boolean }>("/api/lock", { method: "POST" }),

  listProjects: () => request<{ projects: Project[] }>("/api/projects"),
  createProject: (name: string, parentId: string | null = null) =>
    request<{ project: Project }>("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name, parentId }),
    }),
  updateProject: (
    id: string,
    input: { name?: string; parentId?: string | null }
  ) =>
    request<{ project: Project }>(`/api/projects/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  deleteProject: (id: string) =>
    request<{ deleted: boolean }>(`/api/projects/${id}`, { method: "DELETE" }),

  listSecrets: () => request<{ secrets: SecretSummary[] }>("/api/secrets"),
  getSecret: (id: string) => request<{ secret: Secret }>(`/api/secrets/${id}`),
  createSecret: (input: {
    name: string;
    value?: string;
    note?: string;
    filename?: string;
    fields?: SecretField[];
    projectId?: string | null;
  }) =>
    request<{ secret: Secret }>("/api/secrets", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  updateSecret: (
    id: string,
    input: Partial<{
      name: string;
      value: string;
      note: string;
      filename: string;
      fields: SecretField[];
      projectId: string | null;
    }>
  ) =>
    request<{ secret: Secret }>(`/api/secrets/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  deleteSecret: (id: string) =>
    request<{ deleted: boolean }>(`/api/secrets/${id}`, { method: "DELETE" }),

  syncStatus: () => request<SyncStatus>("/api/sync/status"),
  authUrl: () => request<{ url: string }>("/api/sync/auth-url"),
  push: () =>
    request<{ ok: boolean; fileId: string; created: boolean }>("/api/sync/push", {
      method: "POST",
    }),
  pull: (passphrase: string) =>
    request<{ ok: boolean }>("/api/sync/pull", {
      method: "POST",
      body: JSON.stringify({ passphrase }),
    }),
  disconnect: () =>
    request<{ connected: boolean }>("/api/sync/disconnect", { method: "POST" }),
};
