import { useState } from "react";
import { api } from "../api";
import type { Secret, SecretField } from "../types";

export function SecretEditor({
  initial,
  projectOptions,
  defaultProjectId,
  onClose,
  onSaved,
}: {
  initial: Secret | null;
  projectOptions: { id: string; label: string }[];
  defaultProjectId: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [value, setValue] = useState(initial?.value ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [filename, setFilename] = useState(initial?.filename ?? "");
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
          filename,
          fields: cleanFields,
          projectId: project,
        });
      } else {
        await api.createSecret({
          name,
          value,
          note,
          filename,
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
          <div className="field-block">
            <div className="field-label-row">
              <span>
                Secret / value{" "}
                <span className="muted small">
                  (optional — multi-line, e.g. a whole .env file)
                </span>
              </span>
              <button
                type="button"
                className="ghost mini"
                onClick={() => navigator.clipboard.writeText(value)}
              >
                Copy
              </button>
            </div>
            <textarea
              className="value-input"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={"Paste a single secret or a whole env file…\nAPI_KEY=…\nDB_PASSWORD=…\nDATABASE_URL=…"}
              rows={8}
            />
            <span className="muted small line-hint">
              {value.split("\n").length} line{value.split("\n").length === 1 ? "" : "s"}
            </span>
          </div>
          <label>
            Filename <span className="muted small">(optional — used when downloading)</span>
            <input
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="e.g. FE.env or backend.env"
            />
          </label>
          <label>
            Group
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">No project</option>
              {projectOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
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
