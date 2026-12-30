import { useState } from "react";
import { api } from "../api";
import { EntryList } from "./EntryList";
import { SyncPanel } from "./SyncPanel";

type Tab = "entries" | "sync";

export function Dashboard({ onLocked }: { onLocked: () => void }) {
  const [tab, setTab] = useState<Tab>("entries");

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
            className={tab === "entries" ? "active" : ""}
            onClick={() => setTab("entries")}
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
      <main>{tab === "entries" ? <EntryList /> : <SyncPanel />}</main>
    </div>
  );
}
