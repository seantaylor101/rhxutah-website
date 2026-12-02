import { Router } from "express";
import { randomBytes } from "node:crypto";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  driveClientConfigured,
  driveConnected,
  driveAccount,
  redirectUriFor,
  authUrl,
  finishConnect,
  disconnect,
  lastDriveError,
} from "../googleDrive.js";
import { pendingLocalCount, offloadedStats, sweepToDrive } from "../mediaStore.js";

const router = Router();
const STATE_COOKIE = "drive_oauth_state";

router.get("/status", requireAuth("owner"), (req, res) => {
  const stats = offloadedStats();
  res.json({
    configured: driveClientConfigured(),
    connected: driveConnected(),
    account: driveAccount(),
    redirectUri: redirectUriFor(req),
    onDrive: stats.count,
    onDriveBytes: stats.bytes,
    waiting: pendingLocalCount(),
    lastError: lastDriveError(),
  });
});

// full-page navigation from Settings → Google's consent screen → back to
// /api/drive/callback below
router.get("/connect", requireAuth("owner"), (req, res) => {
  if (!driveClientConfigured()) return res.status(400).send("Google Drive isn't set up on the server yet.");
  const state = randomBytes(16).toString("hex");
  res.cookie(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 10 * 60 * 1000,
  });
  res.redirect(authUrl(redirectUriFor(req), state));
});

router.get("/callback", requireAuth("owner"), async (req, res) => {
  const expected = req.cookies[STATE_COOKIE];
  res.clearCookie(STATE_COOKIE);
  if (req.query.error) return res.redirect(`/?drive=${encodeURIComponent(String(req.query.error))}`);
  if (!expected || req.query.state !== expected || !req.query.code) return res.redirect("/?drive=failed");
  try {
    await finishConnect(String(req.query.code), redirectUriFor(req));
    // start moving what's already on disk right away
    setTimeout(() => sweepToDrive().catch(() => {}), 1000);
    res.redirect("/?drive=connected");
  } catch (err) {
    console.error("Drive connect failed:", err.message);
    res.redirect("/?drive=failed");
  }
});

router.post("/disconnect", requireAuth("owner"), (req, res) => {
  disconnect();
  res.json({ ok: true });
});

router.post("/sync", requireAuth("owner"), (req, res) => {
  sweepToDrive().catch(() => {});
  res.json({ ok: true });
});

export default router;
