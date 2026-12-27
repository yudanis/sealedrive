import { Fragment, useCallback, useEffect, useState } from "react";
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

  const [createState, setCreateState] = useState<{
    parentId: string | null;
  } | null>(null);
  const [newName, setNewName] = useState("");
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

  // --- tree helpers ---
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const childrenByParent = new Map<string | null, Project[]>();
  for (const p of projects) {
    const key = p.parentId;
    if (!childrenByParent.has(key)) childrenByParent.set(key, []);
    childrenByParent.get(key)!.push(p);
  }

  function projectPath(id: string): string {
    const parts: string[] = [];
    let cursor: string | null = id;
    let guard = 0;
    while (cursor && guard++ < 100) {
      const p = projectById.get(cursor);
      if (!p) break;
      parts.unshift(p.name);
      cursor = p.parentId;
    }
    return parts.join(" / ");
  }

  const countFor = (projectId: string | null) =>
    secrets.filter((s) => s.projectId === projectId).length;

  // --- secret actions ---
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

  function downloadFile(filename: string, content: string) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function fallbackFilename(name: string, index: number, count: number) {
    const base = name.replace(/[\\/:*?"<>|]/g, "_").trim() || "entry";
    return count > 1 ? `${base}-${index + 1}.txt` : `${base}.txt`;
  }

  async function removeSecret(id: string) {
    if (!confirm("Delete this entry permanently?")) return;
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

  // --- project actions ---
  async function createProject(e: React.FormEvent, parentId: string | null) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      await api.createProject(name, parentId);
      setNewName("");
      setCreateState(null);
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
      await api.updateProject(renamingId, { name });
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
        "Delete this group? Its sub-groups move up a level and its entries move to Unassigned (nothing is deleted)."
      )
    )
      return;
    await api.deleteProject(id);
    if (filter === id) setFilter("all");
    load();
  }

  // --- derived ---
  const filtered =
    filter === "all"
      ? secrets
      : secrets.filter((s) =>
          filter === "unassigned" ? s.projectId === null : s.projectId === filter
        );

  const heading =
    filter === "all"
      ? "All entries"
      : filter === "unassigned"
      ? "Unassigned"
      : projectById.has(filter)
      ? projectPath(filter)
      : "Entries";

  const defaultProjectId =
    filter !== "all" && filter !== "unassigned" ? filter : null;

  const projectOptions = projects
    .map((p) => ({ id: p.id, label: projectPath(p.id) }))
    .sort((a, b) => a.label.localeCompare(b.label));

  // --- render helpers ---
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
                  {s.filenames.filter(Boolean).map((fn) => (
                    <span key={fn} className="file-badge">
                      📄 {fn}
                    </span>
                  ))}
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
                  {r.files.length === 0 ? (
                    <p className="muted small">No files in this entry.</p>
                  ) : (
                    r.files.map((f, i) => (
                      <div className="file-reveal" key={i}>
                        {f.filename && (
                          <div className="file-reveal-name">📄 {f.filename}</div>
                        )}
                        <pre className="value-block">{f.content}</pre>
                        <div className="reveal-actions">
                          <button
                            className="ghost"
                            onClick={() =>
                              downloadFile(
                                f.filename ||
                                  fallbackFilename(s.name, i, r.files.length),
                                f.content
                              )
                            }
                          >
                            Download
                          </button>
                          <button className="ghost" onClick={() => copyValue(f.content)}>
                            Copy
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  function renderProjectNode(p: Project, depth: number) {
    const children = childrenByParent.get(p.id) ?? [];
    const isRenaming = renamingId === p.id;
    const isCreatingChild = createState?.parentId === p.id;
    return (
      <Fragment key={p.id}>
        <li
          className={filter === p.id ? "active" : ""}
          style={{ paddingLeft: 10 + depth * 16 }}
          onClick={() => setFilter(p.id)}
        >
          {isRenaming ? (
            <form
              className="inline-form"
              onClick={(e) => e.stopPropagation()}
              onSubmit={renameProject}
            >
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
                  title="New sub-group"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCreateState({ parentId: p.id });
                    setNewName("");
                  }}
                >
                  ＋
                </button>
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
        {isCreatingChild && (
          <li key="new" style={{ paddingLeft: 10 + (depth + 1) * 16 }}>
            <form
              className="inline-form"
              onSubmit={(e) => createProject(e, p.id)}
            >
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onBlur={() => {
                  setCreateState(null);
                  setNewName("");
                }}
                placeholder="Sub-group name"
              />
            </form>
          </li>
        )}
        {children.map((c) => renderProjectNode(c, depth + 1))}
      </Fragment>
    );
  }

  return (
    <div className="secrets-layout">
      <aside className="sidebar">
        <div className="sidebar-title">Groups</div>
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
          {(childrenByParent.get(null) ?? []).map((p) => renderProjectNode(p, 0))}
        </ul>
        <div className="sidebar-footer">
          {createState?.parentId === null ? (
            <form
              className="inline-form"
              onSubmit={(e) => createProject(e, null)}
            >
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onBlur={() => {
                  setCreateState(null);
                  setNewName("");
                }}
                placeholder="Group name"
              />
            </form>
          ) : (
            <button
              className="ghost new-project"
              onClick={() => {
                setCreateState({ parentId: null });
                setNewName("");
              }}
            >
              + New group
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
            <p className="muted">Add one — it's encrypted before it touches disk.</p>
          </div>
        ) : filter === "all" ? (
          <>
            {projects.map((p) => {
              const list = filtered.filter((s) => s.projectId === p.id);
              return list.length ? (
                <div key={p.id} className="group">
                  <h3 className="group-title">{projectPath(p.id)}</h3>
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
          projectOptions={projectOptions}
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
