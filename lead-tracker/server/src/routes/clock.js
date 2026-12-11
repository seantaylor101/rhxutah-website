import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { normalizeClockDate, readClockStatus } from "../clockStatus.js";

// Read-only clock and on-my-way snapshot for the dispatch bot.
// GET /status selects rows and returns them. It does not reschedule, sweep,
// or write. Bot login is accepted for GET only (see botAuth.js). There is
// no other route on this mount.
const router = Router();
router.use(requireAuth("viewer"));

router.get("/status", (req, res) => {
  const date = normalizeClockDate(req.query.date);
  if (!date) return res.status(400).json({ error: "Use a date like 2026-12-11" });
  res.json(readClockStatus(date));
});

export default router;
