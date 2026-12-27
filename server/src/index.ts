import express from "express";
import cookieParser from "cookie-parser";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { PORT } from "./config.js";
import { requireUnlocked } from "./middleware/auth.js";
import authRouter from "./routes/auth.js";
import vaultRouter from "./routes/vault.js";
import syncRouter, { callbackRouter } from "./routes/sync.js";

const app = express();

// CORS for the Vite dev server (http://localhost:5173).
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", req.headers.origin ?? "*");
  res.header("Access-Control-Allow-Credentials", "true");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(express.json());
app.use(cookieParser());

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Public routes.
app.use("/api/sync/callback", callbackRouter);
app.use("/api", authRouter);

// Protected routes.
app.use("/api", requireUnlocked, vaultRouter);
app.use("/api/sync", requireUnlocked, syncRouter);

// Serve the built web app in production.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDist = path.resolve(__dirname, "../../web/dist");
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get("*", (_req, res) => res.sendFile(path.join(webDist, "index.html")));
}

app.listen(PORT, () => {
  console.log(`Sealedrive server listening on http://localhost:${PORT}`);
});
