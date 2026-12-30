import { Router } from "express";
import type { Secret, Variable } from "../store.js";

const router = Router();

function parseProjectId(value: unknown): string | null | undefined {
  if (typeof value === "string") return value;
  if (value === null) return null;
  return undefined;
}

function parseVariables(value: unknown): Variable[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is Record<string, unknown> => !!v && typeof v === "object")
    .map((v) => ({
      key: typeof v.key === "string" ? v.key : "",
      value: typeof v.value === "string" ? v.value : "",
    }))
    .filter((v) => v.key !== "");
}

function parseSecrets(value: unknown): Secret[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return [];
  return value
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .map((s) => ({
      name: typeof s.name === "string" ? s.name : "",
      value: typeof s.value === "string" ? s.value : "",
    }));
}

// ---- Projects ----

router.get("/projects", (_req, res) => {
  res.json({ projects: res.locals.vault.listProjects() });
});

router.post("/projects", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) {
    res.status(400).json({ error: "name is required" });
    return;
  }
  try {
    const parentId = parseProjectId(req.body?.parentId) ?? null;
    res.status(201).json({ project: res.locals.vault.addProject(name, parentId) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put("/projects/:id", (req, res) => {
  const { name, parentId } = req.body ?? {};
  const patch: { name?: string; parentId?: string | null } = {};
  if (typeof name === "string" && name.trim() !== "") patch.name = name.trim();
  if (parentId !== undefined) patch.parentId = parseProjectId(parentId) ?? null;
  if (Object.keys(patch).length === 0) {
    res.status(400).json({ error: "nothing to update" });
    return;
  }
  try {
    const project = res.locals.vault.updateProject(req.params.id, patch);
    if (!project) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ project });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.delete("/projects/:id", (req, res) => {
  const ok = res.locals.vault.removeProject(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json({ deleted: true });
});

// ---- Entries ----

router.get("/entries", (_req, res) => {
  res.json({ entries: res.locals.vault.listEntries() });
});

router.post("/entries", (req, res) => {
  const { name, note, secrets, variables, projectId } = req.body ?? {};
  if (typeof name !== "string" || name.trim() === "") {
    res.status(400).json({ error: "name is required" });
    return;
  }
  try {
    const entry = res.locals.vault.addEntry({
      name,
      note: typeof note === "string" ? note : "",
      secrets: parseSecrets(secrets) ?? [],
      variables: parseVariables(variables) ?? [],
      projectId: parseProjectId(projectId) ?? null,
    });
    res.status(201).json({ entry });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get("/entries/:id", (req, res) => {
  const entry = res.locals.vault.getEntry(req.params.id);
  if (!entry) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json({ entry });
});

router.put("/entries/:id", (req, res) => {
  const { name, note, secrets, variables, projectId } = req.body ?? {};
  try {
    const entry = res.locals.vault.updateEntry(req.params.id, {
      name: typeof name === "string" ? name : undefined,
      note: typeof note === "string" ? note : undefined,
      secrets: parseSecrets(secrets),
      variables: parseVariables(variables),
      projectId: parseProjectId(projectId),
    });
    if (!entry) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ entry });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.delete("/entries/:id", (req, res) => {
  const ok = res.locals.vault.removeEntry(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json({ deleted: true });
});

export default router;
