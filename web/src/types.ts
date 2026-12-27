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
