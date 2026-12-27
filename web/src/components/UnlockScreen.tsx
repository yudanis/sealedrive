import { useState } from "react";
import { api } from "../api";

export function UnlockScreen({
  initialized,
  onUnlocked,
}: {
  initialized: boolean;
  onUnlocked: () => void;
}) {
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.unlock(passphrase);
      if (result.created) {
        setPassphrase("");
      }
      onUnlocked();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="center">
      <div className="card unlock">
        <img className="logo-img" src="/logo.svg" alt="Sealedrive logo" />
        <h1>Sealedrive</h1>
        <p className="muted">
          {initialized
            ? "Enter your passphrase to unlock your vault."
            : "Create a passphrase to set up your vault. It encrypts everything locally."}
        </p>
        <form onSubmit={submit}>
          <input
            type="password"
            autoFocus
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
            placeholder="Passphrase"
            required
          />
          <button type="submit" disabled={busy || !passphrase}>
            {busy ? "Unlocking…" : initialized ? "Unlock" : "Create vault"}
          </button>
        </form>
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
