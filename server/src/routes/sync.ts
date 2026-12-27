import { Router } from "express";
import {
  buildAuthUrl,
  disconnect,
  exchangeCode,
  getGoogleStatus,
  pullVault,
  pushVault,
} from "../drive.js";
import { GOOGLE_CLIENT_ID } from "../config.js";
import { Vault } from "../store.js";
import { setSessionVault, SESSION_COOKIE } from "../session.js";

const router = Router();

router.get("/status", (_req, res) => {
  res.json({ configured: !!GOOGLE_CLIENT_ID, ...getGoogleStatus() });
});

router.get("/auth-url", (_req, res) => {
  if (!GOOGLE_CLIENT_ID) {
    res.status(400).json({ error: "Google OAuth is not configured on the server" });
    return;
  }
  res.json({ url: buildAuthUrl() });
});

router.post("/push", async (_req, res) => {
  try {
    const result = await pushVault(res.locals.vault.exportEncrypted());
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.post("/pull", async (req, res) => {
  const passphrase =
    typeof req.body?.passphrase === "string" ? req.body.passphrase : "";
  if (!passphrase) {
    res.status(400).json({ error: "passphrase required" });
    return;
  }
  try {
    const raw = await pullVault();
    const vault = await Vault.importEncrypted(passphrase, raw.toString("utf8"));
    setSessionVault(req.cookies?.[SESSION_COOKIE], vault);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

router.post("/disconnect", (_req, res) => {
  disconnect();
  res.json({ connected: false });
});

// Public OAuth redirect target (no session required).
export const callbackRouter = Router();
callbackRouter.get("/callback", async (req, res) => {
  const { code, error } = req.query;
  if (error || typeof code !== "string") {
    res
      .status(400)
      .send(
        `<h3>Authorization failed</h3><p>${error ?? "No authorization code returned."}</p>`
      );
    return;
  }
  try {
    await exchangeCode(code);
    res.send(
      `<h3>Sealedrive connected to Google Drive ✓</h3><p>You can close this window and return to the app.</p>`
    );
  } catch (err) {
    res.status(500).send(`<h3>Connection failed</h3><p>${(err as Error).message}</p>`);
  }
});

export default router;
