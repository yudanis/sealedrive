import type { NextFunction, Request, Response } from "express";
import { getSession, SESSION_COOKIE } from "../session.js";

export function requireUnlocked(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const vault = getSession(req.cookies?.[SESSION_COOKIE]);
  if (!vault) {
    res.status(401).json({ error: "Vault is locked" });
    return;
  }
  res.locals.vault = vault;
  next();
}
