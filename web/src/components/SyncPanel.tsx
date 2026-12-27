import { useEffect, useState } from "react";
import { api } from "../api";
import type { SyncStatus } from "../types";

export function SyncPanel() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pullPass, setPullPass] = useState("");
  const [showPull, setShowPull] = useState(false);

  async function load() {
    setStatus(await api.syncStatus());
  }

  useEffect(() => {
    load();
  }, []);

  async function connect() {
    setError(null);
    try {
      const { url } = await api.authUrl();
      const win = window.open(url, "_blank", "width=600,height=700");
      if (!win) {
        setMessage("Open this URL to connect: " + url);
        return;
      }
      setMessage("Complete sign-in in the new window, then refresh below.");
      const timer = setInterval(async () => {
        const s = await api.syncStatus();
        if (s.connected) {
          clearInterval(timer);
          setMessage(null);
          setStatus(s);
        }
      }, 1500);
      setTimeout(() => clearInterval(timer), 120000);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function push() {
    setBusy("push");
    setError(null);
    try {
      const r = await api.push();
      setMessage(r.created ? "Vault uploaded to Drive ✓" : "Vault updated in Drive ✓");
      setShowPull(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function pull(e: React.FormEvent) {
    e.preventDefault();
    setBusy("pull");
    setError(null);
    try {
      await api.pull(pullPass);
      setMessage("Vault restored from Drive ✓");
      setPullPass("");
      setShowPull(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    if (!confirm("Disconnect Google Drive? Your synced file stays in Drive.")) return;
    await api.disconnect();
    load();
  }

  if (!status) return <div className="panel">Loading…</div>;

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Drive Sync</h2>
      </div>

      <div className="sync-status">
        {status.connected ? (
          <p>
            ✅ Connected to Google Drive
            {status.email ? <span className="muted"> as {status.email}</span> : null}
          </p>
        ) : (
          <p>
            ⚠️ Not connected
            {status.configured ? null : (
              <span className="muted"> — configure Google OAuth in server/.env first</span>
            )}
          </p>
        )}
      </div>

      {!status.configured && (
        <p className="error">
          Server is missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET. See README.
        </p>
      )}

      <div className="sync-actions">
        {!status.connected ? (
          <button onClick={connect} disabled={!status.configured}>
            Connect Google Drive
          </button>
        ) : (
          <>
            <button onClick={push} disabled={busy !== null}>
              {busy === "push" ? "Uploading…" : "Push vault to Drive"}
            </button>
            <button className="ghost" onClick={() => setShowPull((v) => !v)}>
              Pull / restore from Drive
            </button>
            <button className="ghost danger" onClick={disconnect}>
              Disconnect
            </button>
          </>
        )}
      </div>

      {showPull && (
        <form className="pull-form" onSubmit={pull}>
          <p className="muted small">
            Restoring overwrites your local vault with the copy in Drive. Enter the
            vault's passphrase to confirm.
          </p>
          <input
            type="password"
            value={pullPass}
            onChange={(e) => setPullPass(e.target.value)}
            placeholder="Vault passphrase"
            required
          />
          <button type="submit" disabled={busy !== null || !pullPass}>
            {busy === "pull" ? "Restoring…" : "Restore now"}
          </button>
        </form>
      )}

      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}

      <p className="muted small">
        Sync uploads the entire encrypted vault as a single file
        (<code>sealedrive-vault.json</code>) to Drive. The passphrase never leaves
        your device — Drive only ever sees ciphertext.
      </p>
    </div>
  );
}
