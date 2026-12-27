import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import type { Secret, SecretSummary } from "../types";
import { SecretEditor } from "./SecretEditor";

export function SecretList() {
  const [secrets, setSecrets] = useState<SecretSummary[]>([]);
  const [revealed, setRevealed] = useState<Record<string, Secret>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Secret | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.listSecrets();
      setSecrets(data.secrets);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleReveal(id: string) {
    if (revealed[id]) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    const { secret } = await api.getSecret(id);
    setRevealed((prev) => ({ ...prev, [id]: secret }));
  }

  async function copyValue(id: string, value: string) {
    await navigator.clipboard.writeText(value);
  }

  async function remove(id: string) {
    if (!confirm("Delete this secret permanently?")) return;
    await api.deleteSecret(id);
    load();
  }

  function openCreate() {
    setEditing(null);
    setEditorOpen(true);
  }

  function openEdit(secret: Secret) {
    setEditing(secret);
    setEditorOpen(true);
  }

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Secrets</h2>
        <button onClick={openCreate}>+ New secret</button>
      </div>

      {error && <p className="error">{error}</p>}

      {secrets.length === 0 ? (
        <div className="empty">
          <p>No secrets yet.</p>
          <p className="muted">Add one to get started — it's encrypted before it touches disk.</p>
        </div>
      ) : (
        <ul className="secret-list">
          {secrets.map((s) => {
            const r = revealed[s.id];
            return (
              <li key={s.id}>
                <div className="secret-info">
                  <span className="name">{s.name}</span>
                  <span className="muted small">
                    updated {new Date(s.updatedAt).toLocaleString()}
                  </span>
                </div>
                <div className="secret-actions">
                  {r ? (
                    <>
                      <code className="value">{r.value}</code>
                      <button className="ghost" onClick={() => copyValue(s.id, r.value)}>
                        Copy
                      </button>
                      <button className="ghost" onClick={() => toggleReveal(s.id)}>
                        Hide
                      </button>
                    </>
                  ) : (
                    <button className="ghost" onClick={() => toggleReveal(s.id)}>
                      Reveal
                    </button>
                  )}
                  <button className="ghost" onClick={() => openEdit(r ?? { ...s, value: "", note: "" })}>
                    Edit
                  </button>
                  <button className="ghost danger" onClick={() => remove(s.id)}>
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editorOpen && (
        <SecretEditor
          initial={editing}
          onClose={() => setEditorOpen(false)}
          onSaved={() => {
            setEditorOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}
