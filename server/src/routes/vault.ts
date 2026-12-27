import { Router } from "express";

const router = Router();

function parseProjectId(value: unknown): string | null | undefined {
  if (typeof value === "string") return value;
  if (value === null) return null;
  return undefined;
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
    res.status(201).json({ project: res.locals.vault.addProject(name) });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

router.put("/projects/:id", (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) {
    res.status(400).json({ error: "name is required" });
    return;
  }
  try {
    const project = res.locals.vault.renameProject(req.params.id, name);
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
  const { name, value, note, projectId } = req.body ?? {};
  if (typeof name !== "string" || typeof value !== "string" || !name || !value) {
    res.status(400).json({ error: "name and value are required" });
    return;
  }
  try {
    const secret = res.locals.vault.add(
      name,
      value,
      typeof note === "string" ? note : "",
      parseProjectId(projectId) ?? null
    );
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
  const { name, value, note, projectId } = req.body ?? {};
  try {
    const secret = res.locals.vault.update(req.params.id, {
      name: typeof name === "string" ? name : undefined,
      value: typeof value === "string" ? value : undefined,
      note: typeof note === "string" ? note : undefined,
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
