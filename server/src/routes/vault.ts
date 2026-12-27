import { Router } from "express";

const router = Router();

router.get("/secrets", (_req, res) => {
  res.json({ secrets: res.locals.vault.list() });
});

router.post("/secrets", (req, res) => {
  const { name, value, note } = req.body ?? {};
  if (typeof name !== "string" || typeof value !== "string" || !name || !value) {
    res.status(400).json({ error: "name and value are required" });
    return;
  }
  const secret = res.locals.vault.add(name, value, typeof note === "string" ? note : "");
  res.status(201).json({ secret });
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
  const { name, value, note } = req.body ?? {};
  const secret = res.locals.vault.update(req.params.id, {
    name: typeof name === "string" ? name : undefined,
    value: typeof value === "string" ? value : undefined,
    note: typeof note === "string" ? note : undefined,
  });
  if (!secret) {
    res.status(404).json({ error: "not found" });
    return;
  }
  res.json({ secret });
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
