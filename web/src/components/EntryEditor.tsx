import { useState } from "react";
import { api } from "../api";
import type { Entry, Secret, Variable } from "../types";

export function EntryEditor({
  initial,
  projectOptions,
  defaultProjectId,
  onClose,
  onSaved,
}: {
  initial: Entry | null;
  projectOptions: { id: string; label: string }[];
  defaultProjectId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [variables, setVariables] = useState<Variable[]>(
    initial?.variables ?? []
  );
  const [secrets, setSecrets] = useState<Secret[]>(initial?.secrets ?? []);
  const [projectId, setProjectId] = useState(
    initial ? initial.projectId ?? "" : defaultProjectId ?? ""
  );
  const [tab, setTab] = useState<"variables" | "secrets">("variables");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isEdit = !!initial;

  // --- variables ---
  function updateVariable(index: number, key: string, value: string) {
    setVariables((prev) =>
      prev.map((v, i) => (i === index ? { key, value } : v))
    );
  }

  function addVariable() {
    setVariables((prev) => [...prev, { key: "", value: "" }]);
  }

  function removeVariable(index: number) {
    setVariables((prev) => prev.filter((_, i) => i !== index));
  }

  // --- secrets ---
  function updateSecret(index: number, patch: Partial<Secret>) {
    setSecrets((prev) =>
      prev.map((s, i) => (i === index ? { ...s, ...patch } : s))
    );
  }

  function addSecret() {
    setSecrets((prev) => [...prev, { name: "", value: "" }]);
  }

  function removeSecret(index: number) {
    setSecrets((prev) => prev.filter((_, i) => i !== index));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const project = projectId || null;
    const cleanSecrets = secrets.filter(
      (s) => s.name.trim() !== "" || s.value !== ""
    );
    const cleanVariables = variables.filter((v) => v.key.trim() !== "");
    try {
      if (isEdit) {
        await api.updateEntry(initial.id, {
          name,
          note,
          secrets: cleanSecrets,
          variables: cleanVariables,
          projectId: project,
        });
      } else {
        await api.createEntry({
          name,
          note,
          secrets: cleanSecrets,
          variables: cleanVariables,
          projectId: project,
        });
      }
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{isEdit ? "Edit entry" : "New entry"}</h2>
        </div>
        <form id="entry-form" className="modal-body" onSubmit={submit}>
          <label>
            Name
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Production server"
              required
            />
          </label>

          <label>
            Group
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">No group</option>
              {projectOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <div className="tabs">
            <button
              type="button"
              className={`tab${tab === "variables" ? " active" : ""}`}
              onClick={() => setTab("variables")}
            >
              Variables{variables.length > 0 ? ` (${variables.length})` : ""}
            </button>
            <button
              type="button"
              className={`tab${tab === "secrets" ? " active" : ""}`}
              onClick={() => setTab("secrets")}
            >
              Secrets{secrets.length > 0 ? ` (${secrets.length})` : ""}
            </button>
          </div>

          {tab === "variables" ? (
            <div className="fields-editor">
              <span className="muted small">
                Non-secret values — domain, IP, port, username, …
              </span>
              {variables.map((v, i) => (
                <div className="field-row" key={i}>
                  <input
                    placeholder="Key (e.g. domain)"
                    value={v.key}
                    onChange={(e) => updateVariable(i, e.target.value, v.value)}
                  />
                  <input
                    placeholder="Value"
                    value={v.value}
                    onChange={(e) => updateVariable(i, v.key, e.target.value)}
                  />
                  <button
                    type="button"
                    className="ghost remove-field"
                    title="Remove variable"
                    onClick={() => removeVariable(i)}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="ghost add-field" onClick={addVariable}>
                + Add variable
              </button>
            </div>
          ) : (
            <div className="files-editor">
              <span className="muted small">
                Secret values — env files, certs, keys, passwords, …
              </span>
              {secrets.map((s, i) => (
                <div className="file-item" key={i}>
                  <div className="file-item-head">
                    <input
                      className="file-name"
                      placeholder="Name (e.g. FE.env)"
                      value={s.name}
                      onChange={(e) => updateSecret(i, { name: e.target.value })}
                    />
                    <button
                      type="button"
                      className="ghost remove-field"
                      title="Remove secret"
                      onClick={() => removeSecret(i)}
                    >
                      ✕
                    </button>
                  </div>
                  <textarea
                    className="value-input"
                    placeholder="Secret value"
                    rows={5}
                    value={s.value}
                    onChange={(e) => updateSecret(i, { value: e.target.value })}
                  />
                  <span className="muted small line-hint">
                    {s.value.split("\n").length} line
                    {s.value.split("\n").length === 1 ? "" : "s"}
                  </span>
                </div>
              ))}
              <button type="button" className="ghost add-field" onClick={addSecret}>
                + Add secret
              </button>
            </div>
          )}

          <label>
            Note <span className="muted small">(optional)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything you want to remember"
            />
          </label>

          {error && <p className="error">{error}</p>}
        </form>
        <div className="modal-foot">
          <button type="button" className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="entry-form" disabled={busy || !name.trim()}>
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
