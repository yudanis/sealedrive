export interface Project {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Variable {
  key: string;
  value: string;
}

export interface Secret {
  name: string;
  value: string;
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

export interface Status {
  locked: boolean;
  initialized: boolean;
  driveConnected: boolean;
}

export interface SyncStatus {
  configured: boolean;
  connected: boolean;
  email: string | null;
}
