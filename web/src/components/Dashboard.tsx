import { useState } from "react";
import { api } from "../api";
import { SecretList } from "./SecretList";
import { SyncPanel } from "./SyncPanel";

type Tab = "secrets" | "sync";

export function Dashboard({ onLocked }: { onLocked: () => void }) {
  const [tab, setTab] = useState<Tab>("secrets");

  async function lock() {
    await api.lock();
    onLocked();
  }

  return (
    <div className="app">
      <header>
        <div className="brand">
          <img className="brand-logo" src="/logo.svg" alt="Sealedrive" />
          Sealedrive
        </div>
        <nav>
          <button
            className={tab === "secrets" ? "active" : ""}
            onClick={() => setTab("secrets")}
          >
            Entries
          </button>
          <button
            className={tab === "sync" ? "active" : ""}
            onClick={() => setTab("sync")}
          >
            Drive Sync
          </button>
        </nav>
        <button className="ghost" onClick={lock}>
          Lock
        </button>
      </header>
      <main>
        {tab === "secrets" ? <SecretList /> : <SyncPanel />}
      </main>
    </div>
  );
}
