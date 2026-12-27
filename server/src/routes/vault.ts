import { Router } from "express";
import type { SecretField, SecretFile } from "../store.js";

const router = Router();

function parseProjectId(value: unknown): string | null | undefined {
  if (typeof value === "string") return value;
  if (value === null) return null;
  return undefined;
}

function parseFields(value: unknown): SecretField[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return [];
  return value
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
    .map((f) => ({
      key: typeof f.key === "string" ? f.key : "",
      value: typeof f.value === "string" ? f.value : "",
    }))
    .filter((f) => f.key !== "");
}

function parseFiles(value: unknown): SecretFile[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) return [];
  return value
    .filter((f): f is Record<string, unknown> => !!f && typeof f === "object")
    .map((f) => ({
      filename: typeof f.filename === "string" ? f.filename : "",
      content: typeof f.content === "string" ? f.content : "",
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

// ---- Secrets ----

router.get("/secrets", (_req, res) => {
  res.json({ secrets: res.locals.vault.list() });
});

router.post("/secrets", (req, res) => {
  const { name, note, files, fields, projectId } = req.body ?? {};
  if (typeof name !== "string" || name.trim() === "") {
    res.status(400).json({ error: "name is required" });
    return;
  }
  try {
    const secret = res.locals.vault.add({
      name,
      note: typeof note === "string" ? note : "",
      files: parseFiles(files) ?? [],
      fields: parseFields(fields) ?? [],
      projectId: parseProjectId(projectId) ?? null,
    });
    res.status(201).json({ secret });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.get("/secrets/:id", (req, res) => {
  const secret = res.locals.vault.get(req.params.id);
  if (!secret) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json({ secret });
});

router.put("/secrets/:id", (req, res) => {
  const { name, note, files, fields, projectId } = req.body ?? {};
  try {
    const secret = res.locals.vault.update(req.params.id, {
      name: typeof name === "string" ? name : undefined,
      note: typeof note === "string" ? note : undefined,
      files: parseFiles(files),
      fields: parseFields(fields),
      projectId: parseProjectId(projectId),
    });
    if (!secret) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json({ secret });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.delete("/secrets/:id", (req, res) => {
  const ok = res.locals.vault.remove(req.params.id);
  if (!ok) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json({ deleted: true });
});

export default router;
