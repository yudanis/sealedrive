export interface Project {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SecretField {
  key: string;
  value: string;
}

export interface SecretFile {
  filename: string;
  content: string;
}

export interface SecretSummary {
  id: string;
  name: string;
  projectId: string | null;
  filenames: string[];
  fields: SecretField[];
  createdAt: string;
  updatedAt: string;
}

export interface Secret {
  id: string;
  name: string;
  projectId: string | null;
  files: SecretFile[];
  fields: SecretField[];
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
