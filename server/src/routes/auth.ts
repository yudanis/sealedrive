import { Router } from "express";
import { Vault } from "../store.js";
import {
  createSession,
  destroySession,
  getSession,
  SESSION_COOKIE,
} from "../session.js";
import { getGoogleStatus } from "../drive.js";

const router = Router();

router.get("/status", (req, res) => {
  res.json({
    locked: !getSession(req.cookies?.[SESSION_COOKIE]),
    initialized: Vault.exists(),
    driveConnected: getGoogleStatus().connected,
  });
});

router.post("/unlock", async (req, res) => {
  const passphrase =
    typeof req.body?.passphrase === "string" ? req.body.passphrase : "";
  if (!passphrase) {
    res.status(400).json({ error: "passphrase required" });
    return;
  }
  try {
    const { vault, created } = await Vault.unlock(passphrase);
    const token = createSession(vault);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "strict",
      maxAge: 1000 * 60 * 60 * 12,
    });
    res.json({ unlocked: true, created });
  } catch (err) {
    res.status(401).json({ error: (err as Error).message });
  }
});

router.post("/lock", (req, res) => {
  destroySession(req.cookies?.[SESSION_COOKIE]);
  res.clearCookie(SESSION_COOKIE);
  res.json({ locked: true });
});

export default router;
