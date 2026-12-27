import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import type { Status } from "./types";
import { UnlockScreen } from "./components/UnlockScreen";
import { Dashboard } from "./components/Dashboard";

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await api.status());
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (error) {
    return (
      <div className="center fatal">
        <h1>Sealedrive</h1>
        <p>Could not reach the server.</p>
        <code>{error}</code>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="center">
        <h1>Sealedrive</h1>
        <p>Loading…</p>
      </div>
    );
  }

  if (status.locked) {
    return (
      <UnlockScreen initialized={status.initialized} onUnlocked={refresh} />
    );
  }

  return <Dashboard onLocked={refresh} />;
}
