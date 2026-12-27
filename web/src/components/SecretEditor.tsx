import { useState } from "react";
import { api } from "../api";
import type { Project, Secret, SecretField } from "../types";

export function SecretEditor({
  initial,
  projects,
  defaultProjectId,
  onClose,
  onSaved,
}: {
  initial: Secret | null;
  projects: Project[];
  defaultProjectId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [value, setValue] = useState(initial?.value ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [fields, setFields] = useState<SecretField[]>(initial?.fields ?? []);
  const [projectId, setProjectId] = useState(
    initial ? initial.projectId ?? "" : defaultProjectId ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isEdit = !!initial;

  function updateField(index: number, key: string, value: string) {
    setFields((prev) =>
      prev.map((f, i) => (i === index ? { key, value } : f))
    );
  }

  function addField() {
    setFields((prev) => [...prev, { key: "", value: "" }]);
  }

  function removeField(index: number) {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const project = projectId || null;
    const cleanFields = fields.filter((f) => f.key.trim() !== "");
    try {
      if (isEdit) {
        await api.updateSecret(initial.id, {
          name,
          value,
          note,
          fields: cleanFields,
          projectId: project,
        });
      } else {
        await api.createSecret({
          name,
          value,
          note,
          fields: cleanFields,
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
        <h2>{isEdit ? "Edit entry" : "New entry"}</h2>
        <form onSubmit={submit}>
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
            Secret value <span className="muted small">(optional)</span>
            <textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Password, token, API key — or leave blank for info-only entries"
              rows={3}
            />
          </label>
          <label>
            Project
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <div className="fields-editor">
            <span className="field-label">
              Additional info <span className="muted small">(domain, IP, port, …)</span>
            </span>
            {fields.map((f, i) => (
              <div className="field-row" key={i}>
                <input
                  placeholder="Key (e.g. domain)"
                  value={f.key}
                  onChange={(e) => updateField(i, e.target.value, f.value)}
                />
                <input
                  placeholder="Value"
                  value={f.value}
                  onChange={(e) => updateField(i, f.key, e.target.value)}
                />
                <button
                  type="button"
                  className="ghost remove-field"
                  title="Remove field"
                  onClick={() => removeField(i)}
                >
                  ✕
                </button>
              </div>
            ))}
            <button type="button" className="ghost add-field" onClick={addField}>
              + Add field
            </button>
          </div>
          <label>
            Note <span className="muted small">(optional)</span>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything you want to remember"
            />
          </label>
          {error && <p className="error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" disabled={busy || !name.trim()}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
