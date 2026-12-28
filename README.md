# 🔐 Sealedrive

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Store secrets locally — encrypted at rest — and sync them to Google Drive.

Sealedrive is a self-hosted, local-first vault for credentials, API keys, and
other sensitive info. Everything is encrypted with a key derived from your
passphrase (scrypt + AES-256-GCM) **before** it ever touches disk. The vault is
a single encrypted JSON file that you can sync to your own Google Drive. Your
passphrase never leaves your device, and Drive only ever sees ciphertext.

> **Status:** MVP. Local single-user web app. In-memory sessions (a server
> restart re-locks the vault).

## Screenshot

![Sealedrive lock screen](docs/screenshot.png)

## Features

- 🔒 **Encrypted at rest** — scrypt key derivation + AES-256-GCM per-secret
- 🔑 **Master passphrase** — one passphrase unlocks everything
- 🗂️ **Structured entries** — a name, a set of non-secret **variables** (domain,
  IP, port, username, …), one or more **secrets** (`.env`, certs, keys,
  passwords, …), and a note — with reveal/copy/download per secret
- 📁 **Nested groups** — organize entries into a hierarchy (e.g. `envilab → Staging`
  and `envilab → Production`), with create/rename/delete and an "Unassigned" bucket
- ☁️ **Google Drive sync** — push/pull the encrypted vault as a single file
- 🖥️ **Full web UI** — React + Vite frontend, Express + TypeScript backend

## Stack

| Layer    | Tech                                   |
| -------- | -------------------------------------- |
| Backend  | Node.js 20, Express 4, TypeScript (ESM) |
| Frontend | React 18, Vite 5, TypeScript           |
| Crypto   | Node `crypto` (scrypt, AES-256-GCM)    |
| Sync     | Google Drive API v3 (`drive.file` scope) |

## Prerequisites

- **Node.js 20+** (18 works too). Use nvm:
  ```bash
  nvm use
  ```

## Getting started

```bash
yarn install
yarn dev
```

- Web app: http://localhost:5173
- API server: http://localhost:4123

The first time you unlock, Sealedrive creates a vault at `~/.sealedrive/vault.json`
(override with `SEALEDRIVE_DATA_DIR`). There is no "sign up" — your passphrase
**is** your key, and it cannot be recovered if forgotten.

### Production build

```bash
yarn build
yarn start
```

The server serves the built web app on http://localhost:4123.

## Setting up Google Drive sync

1. Go to the [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials).
2. **Create credentials → OAuth client ID → Web application**.
3. Add an **Authorized redirect URI**:
   `http://localhost:4123/api/sync/callback`
4. Copy `server/.env.example` to `server/.env` and fill in:
   ```
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_REDIRECT_URI=http://localhost:4123/api/sync/callback
   ```
5. Restart the server, open the app, go to **Drive Sync → Connect Google Drive**.

> The app requests the `drive.file` scope, so it can only see the single
> `sealedrive-vault.json` file it creates — not your whole Drive.

## How it works

- **Unlock** → passphrase → scrypt (N=32768, r=8, p=1) → 32-byte key, verified
  against a known-value blob in the vault file.
- **Store** → each entry's `{ name, note, files[], fields[] }` (secrets and
  variables) is encrypted with AES-256-GCM (random IV per entry) and written to
  `vault.json` atomically (mode `0600`). Entries reference a group by id; groups
  form a hierarchy via `parentId`, and group names are grouping labels only.
- **Sync** → the entire encrypted vault file is uploaded to Drive using
  `appProperties` to identify it. Pull downloads it back and overwrites the
  local vault after verifying the passphrase.

## Project layout

```
sealedrive/
├── package.json          # yarn workspaces root
├── server/               # Express + TypeScript API
│   └── src/
│       ├── index.ts      # app entry
│       ├── config.ts     # env + paths
│       ├── crypto.ts     # scrypt + AES-256-GCM
│       ├── store.ts      # encrypted vault (Vault class)
│       ├── session.ts    # in-memory sessions
│       ├── drive.ts      # Google OAuth + Drive API
│       └── routes/       # auth, vault, sync
└── web/                  # React + Vite frontend
    └── src/
        ├── App.tsx
        ├── api.ts
        └── components/   # UnlockScreen, Dashboard, SecretList, SecretEditor, SyncPanel
```

## Security notes

- The master key is held **in memory only** and scoped to a session cookie; it
  is never written to disk in plaintext.
- Secrets are only ever decrypted in memory when revealed.
- Google tokens are stored at `~/.sealedrive/google-credentials.json` with
  `0600` permissions.
- **This is an MVP** — production hardening (rate-limiting, audit log, key
  rotation, multi-user, secret generation, browser extension) is not included.

## Roadmap ideas

- [ ] Argon2id KDF option
- [ ] Secret generation (passwords/tokens)
- [ ] Search across secrets
- [ ] Automatic sync (on change + timer)
- [ ] Multi-vault and sharing
- [ ] CLI (`sealedrive` command)
- [ ] Conflict resolution for concurrent edits

## License

[MIT](LICENSE)
