import { useState } from "react";
import { api } from "../api";
import type { Secret, SecretField, SecretFile } from "../types";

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
  const [note, setNote] = useState(initial?.note ?? "");
  const [files, setFiles] = useState<SecretFile[]>(initial?.files ?? []);
  const [fields, setFields] = useState<SecretField[]>(initial?.fields ?? []);
  const [projectId, setProjectId] = useState(
    initial ? initial.projectId ?? "" : defaultProjectId ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isEdit = !!initial;

  function updateFile(index: number, patch: Partial<SecretFile>) {
    setFiles((prev) =>
      prev.map((f, i) => (i === index ? { ...f, ...patch } : f))
    );
  }

  function addFile() {
    setFiles((prev) => [...prev, { filename: "", content: "" }]);
  }

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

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
    const cleanFiles = files.filter(
      (f) => f.filename.trim() !== "" || f.content !== ""
    );
    const cleanFields = fields.filter((f) => f.key.trim() !== "");
    try {
      if (isEdit) {
        await api.updateSecret(initial.id, {
          name,
          note,
          files: cleanFiles,
          fields: cleanFields,
          projectId: project,
        });
      } else {
        await api.createSecret({
          name,
          note,
          files: cleanFiles,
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

          <div className="files-editor">
            <div className="field-label-row">
              <span>Files</span>
              <span className="muted small">
                env files, certs, keys, passwords, …
              </span>
            </div>
            {files.map((f, i) => (
              <div className="file-item" key={i}>
                <div className="file-item-head">
                  <input
                    className="file-name"
                    placeholder="Filename (e.g. FE.env)"
                    value={f.filename}
                    onChange={(e) => updateFile(i, { filename: e.target.value })}
                  />
                  <button
                    type="button"
                    className="ghost remove-field"
                    title="Remove file"
                    onClick={() => removeFile(i)}
                  >
                    ✕
                  </button>
                </div>
                <textarea
                  className="value-input"
                  placeholder="File content"
                  rows={5}
                  value={f.content}
                  onChange={(e) => updateFile(i, { content: e.target.value })}
                />
                <span className="muted small line-hint">
                  {f.content.split("\n").length} line
                  {f.content.split("\n").length === 1 ? "" : "s"}
                </span>
              </div>
            ))}
            <button type="button" className="ghost add-field" onClick={addFile}>
              + Add file
            </button>
          </div>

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
