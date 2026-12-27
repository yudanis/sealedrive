import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import type { Project, Secret, SecretSummary } from "../types";
import { SecretEditor } from "./SecretEditor";

type Filter = "all" | "unassigned" | string;

export function SecretList() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [secrets, setSecrets] = useState<SecretSummary[]>([]);
  const [revealed, setRevealed] = useState<Record<string, Secret>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Secret | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingName, setRenamingName] = useState("");

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([api.listProjects(), api.listSecrets()]);
      setProjects(p.projects);
      setSecrets(s.secrets);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const countFor = (projectId: string | null) =>
    secrets.filter((s) => s.projectId === projectId).length;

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

  async function copyValue(value: string) {
    await navigator.clipboard.writeText(value);
  }

  async function removeSecret(id: string) {
    if (!confirm("Delete this secret permanently?")) return;
    await api.deleteSecret(id);
    setRevealed((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    load();
  }

  function openCreate() {
    setEditing(null);
    setEditorOpen(true);
  }

  async function openEdit(id: string) {
    const { secret } = await api.getSecret(id);
    setEditing(secret);
    setEditorOpen(true);
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault();
    const name = newProjectName.trim();
    if (!name) return;
    try {
      await api.createProject(name);
      setNewProjectName("");
      setCreating(false);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function renameProject(e: React.FormEvent) {
    e.preventDefault();
    const name = renamingName.trim();
    if (!name || !renamingId) return;
    try {
      await api.renameProject(renamingId, name);
      setRenamingId(null);
      setRenamingName("");
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function removeProject(id: string) {
    if (
      !confirm(
        "Delete this project? Its secrets will be moved to 'Unassigned' (not deleted)."
      )
    )
      return;
    await api.deleteProject(id);
    if (filter === id) setFilter("all");
    load();
  }

  const filtered =
    filter === "all"
      ? secrets
      : secrets.filter((s) =>
          filter === "unassigned" ? s.projectId === null : s.projectId === filter
        );

  const activeProject =
    filter !== "all" && filter !== "unassigned"
      ? projects.find((p) => p.id === filter)
      : undefined;

  const heading =
    filter === "all"
      ? "All entries"
      : filter === "unassigned"
      ? "Unassigned"
      : activeProject?.name ?? "Entries";

  const defaultProjectId =
    filter !== "all" && filter !== "unassigned" ? filter : null;

  function renderList(list: SecretSummary[]) {
    return (
      <ul className="secret-list">
        {list.map((s) => {
          const r = revealed[s.id];
          return (
            <li key={s.id}>
              <div className="row-top">
                <div className="secret-info">
                  <span className="name">{s.name}</span>
                  {s.fields.length > 0 && (
                    <span className="muted small fields-preview">
                      {s.fields.map((f) => `${f.key}: ${f.value}`).join(" · ")}
                    </span>
                  )}
                  <span className="muted small">
                    updated {new Date(s.updatedAt).toLocaleString()}
                  </span>
                </div>
                <div className="secret-actions">
                  {r ? (
                    <button className="ghost" onClick={() => toggleReveal(s.id)}>
                      Hide
                    </button>
                  ) : (
                    <button className="ghost" onClick={() => toggleReveal(s.id)}>
                      Reveal
                    </button>
                  )}
                  <button className="ghost" onClick={() => openEdit(s.id)}>
                    Edit
                  </button>
                  <button className="ghost danger" onClick={() => removeSecret(s.id)}>
                    Delete
                  </button>
                </div>
              </div>
              {r && (
                <div className="reveal-block">
                  <pre className="value-block">{r.value}</pre>
                  <div className="reveal-actions">
                    <button className="ghost" onClick={() => copyValue(r.value)}>
                      Copy
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="secrets-layout">
      <aside className="sidebar">
        <div className="sidebar-title">Projects</div>
        <ul className="project-list">
          <li
            className={filter === "all" ? "active" : ""}
            onClick={() => setFilter("all")}
          >
            <span>All entries</span>
            <span className="count">{secrets.length}</span>
          </li>
          <li
            className={filter === "unassigned" ? "active" : ""}
            onClick={() => setFilter("unassigned")}
          >
            <span>Unassigned</span>
            <span className="count">{countFor(null)}</span>
          </li>
          {projects.map((p) => (
            <li
              key={p.id}
              className={filter === p.id ? "active" : ""}
              onClick={() => setFilter(p.id)}
            >
              {renamingId === p.id ? (
                <form onSubmit={renameProject} className="inline-form">
                  <input
                    autoFocus
                    value={renamingName}
                    onChange={(e) => setRenamingName(e.target.value)}
                    onBlur={() => {
                      setRenamingId(null);
                      setRenamingName("");
                    }}
                  />
                </form>
              ) : (
                <>
                  <span className="project-name">{p.name}</span>
                  <span className="count">{countFor(p.id)}</span>
                  <span className="row-actions">
                    <button
                      title="Rename"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(p.id);
                        setRenamingName(p.name);
                      }}
                    >
                      ✎
                    </button>
                    <button
                      title="Delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeProject(p.id);
                      }}
                    >
                      🗑
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
        <div className="sidebar-footer">
          {creating ? (
            <form onSubmit={createProject} className="inline-form">
              <input
                autoFocus
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onBlur={() => {
                  setCreating(false);
                  setNewProjectName("");
                }}
                placeholder="Project name"
              />
            </form>
          ) : (
            <button className="ghost new-project" onClick={() => setCreating(true)}>
              + New project
            </button>
          )}
        </div>
      </aside>

      <section className="secrets-main">
        <div className="panel-head">
          <h2>{heading}</h2>
          <button onClick={openCreate}>+ New entry</button>
        </div>

        {error && <p className="error">{error}</p>}

        {filtered.length === 0 ? (
          <div className="empty">
            <p>No entries here.</p>
            <p className="muted">
              Add one — it's encrypted before it touches disk.
            </p>
          </div>
        ) : filter === "all" ? (
          <>
            {projects.map((p) => {
              const list = filtered.filter((s) => s.projectId === p.id);
              return list.length ? (
                <div key={p.id} className="group">
                  <h3 className="group-title">{p.name}</h3>
                  {renderList(list)}
                </div>
              ) : null;
            })}
            {(() => {
              const unassigned = filtered.filter((s) => s.projectId === null);
              return unassigned.length ? (
                <div className="group">
                  <h3 className="group-title">Unassigned</h3>
                  {renderList(unassigned)}
                </div>
              ) : null;
            })()}
          </>
        ) : (
          renderList(filtered)
        )}
      </section>

      {editorOpen && (
        <SecretEditor
          initial={editing}
          projects={projects}
          defaultProjectId={defaultProjectId}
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
