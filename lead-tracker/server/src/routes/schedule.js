import { Router } from "express";
import { db } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { logMove } from "../activityLog.js";
import { localDateKey } from "../businessTime.js";
import {
  rescheduleAll,
  buildNeeds,
  listCrews,
  cleanCrewInput,
  createCrew,
  setCrewOffDays,
  releaseAutoCrews,
} from "../scheduleService.js";
import { isDateKey, QUEUE_STAGES, estimateJobDays } from "../../../shared/schedule.js";

// The Schedule screen: every crew's line, the next couple of weeks day by
// day, and the short "Needs you" list. Owner and PM (viewer) can both work
// the schedule (reorder, confirm, rain days, started); adding and editing
// crews is owner-only.
const router = Router();

function snapshot(role = "owner") {
  const s = rescheduleAll();
  const byId = Object.fromEntries(s.leads.map((l) => [l.id, l]));
  const jobs = Object.values(s.slots)
    .filter((slot) => byId[slot.leadId])
    .map((slot) => {
      const l = byId[slot.leadId];
      return {
        ...slot,
        name: l.name,
        job: l.job || "",
        phone: l.phone || "",
        address: l.address || "",
        manager: l.manager || null,
        estimateDays: estimateJobDays(l),
        daysSetByHand: l.actualWorkDays != null,
        queuePos: l.queuePos,
      };
    });
  return {
    today: s.today,
    earliest: s.earliest,
    crews: s.crewList.map((c) => ({ ...c, lane: s.lanes[c.id] })),
    jobs,
    needs: buildNeeds({ crewList: s.crewList, leads: s.leads, slots: s.slots, lanes: s.lanes, today: s.today, role }),
  };
}

router.get("/", requireAuth("viewer"), (req, res) => {
  res.json(snapshot(req.role));
});

// ── crews ─────────────────────────────────────────────────────────────

router.post("/crews", requireAuth("owner"), (req, res) => {
  const result = cleanCrewInput(req.body || {});
  if (!result.ok) return res.status(400).json({ error: result.error });
  createCrew(result.value);
  releaseAutoCrews();
  res.json(snapshot(req.role));
});

router.patch("/crews/:id", requireAuth("owner"), (req, res) => {
  const row = db.prepare(`SELECT * FROM crews WHERE id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: "Crew not found" });
  const result = cleanCrewInput(req.body || {}, row);
  if (!result.ok) return res.status(400).json({ error: result.error });
  const fields = Object.keys(result.value);
  if (fields.length) {
    db.prepare(`UPDATE crews SET ${fields.map((f) => `${f} = @${f}`).join(", ")} WHERE id = @id`).run({ ...result.value, id: row.id });
  }
  if ("trades" in result.value || "kind" in result.value) releaseAutoCrews();
  res.json(snapshot(req.role));
});

// its jobs go back through the automatic crew pick, keeping their place in line
router.delete("/crews/:id", requireAuth("owner"), (req, res) => {
  const crews = listCrews();
  const crew = crews.find((c) => c.id === req.params.id);
  if (!crew) return res.status(404).json({ error: "Crew not found" });
  if (crew.kind === "inhouse" && crews.filter((c) => c.kind === "inhouse").length === 1) {
    return res.status(400).json({ error: "Keep at least one in-house crew" });
  }
  db.prepare(`UPDATE leads SET crewId = NULL, crewLocked = 0 WHERE crewId = ?`).run(crew.id);
  db.prepare(`DELETE FROM crews WHERE id = ?`).run(crew.id);
  res.json(snapshot(req.role));
});

// rain day / day off / sub booked elsewhere: { date, off: true|false }
router.post("/crews/:id/off-days", requireAuth("viewer"), (req, res) => {
  const crew = listCrews().find((c) => c.id === req.params.id);
  if (!crew) return res.status(404).json({ error: "Crew not found" });
  const { date, off } = req.body || {};
  if (!isDateKey(date)) return res.status(400).json({ error: "date must be YYYY-MM-DD" });
  const today = localDateKey();
  // keep the list from growing forever: old days off don't matter anymore
  const kept = crew.offDays.filter((d) => d !== date && d >= today);
  setCrewOffDays(crew.id, off === false ? kept : [...kept, date]);
  res.json(snapshot(req.role));
});

// ── jobs in line ──────────────────────────────────────────────────────

function queueJobOr404(id, res) {
  const row = db.prepare(`SELECT * FROM leads WHERE id = ? AND archived = 0`).get(id);
  if (!row || !["won", "scheduled", "progress"].includes(row.stage)) {
    res.status(404).json({ error: "That job isn't on the schedule" });
    return null;
  }
  return row;
}

// move a job up or down its crew's line, or to the front of it.
// { direction: "up" | "down" | "front" }. Locked jobs and jobs already on
// site have fixed dates, so they're skipped over: "up" swaps with the
// nearest movable job ahead of it.
router.post("/jobs/:id/move", requireAuth("viewer"), (req, res) => {
  const row = queueJobOr404(req.params.id, res);
  if (!row) return;
  if (row.stage === "progress") return res.status(400).json({ error: "That job's already started" });
  if (row.scheduleLocked) return res.status(400).json({ error: "That date's locked. Unlock it first to move it." });
  const { direction } = req.body || {};
  if (!["up", "down", "front"].includes(direction)) return res.status(400).json({ error: "direction must be up, down or front" });

  const s = rescheduleAll();
  const byId = Object.fromEntries(s.leads.map((l) => [l.id, l]));
  const movable = s.lanes[row.crewId].order.filter((id) => {
    const l = byId[id];
    return l && QUEUE_STAGES.has(l.stage) && !l.scheduleLocked;
  });
  const i = movable.indexOf(row.id);
  const setPos = db.prepare(`UPDATE leads SET queuePos = ? WHERE id = ?`);

  if (direction === "front") {
    const min = Math.min(...movable.map((id) => byId[id].queuePos ?? 0));
    setPos.run(min - 1, row.id);
  } else {
    const j = direction === "up" ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < movable.length) {
      const a = byId[movable[i]];
      const b = byId[movable[j]];
      // queuePos can tie on old data; nudge so the swap always changes order
      const pa = a.queuePos ?? 0;
      const pb = b.queuePos ?? 0;
      db.transaction(() => {
        setPos.run(pa === pb ? pb + (direction === "up" ? -0.5 : 0.5) : pb, a.id);
        setPos.run(pa, b.id);
      })();
    }
  }
  res.json(snapshot(req.role));
});

// { crewId?, locked?, startDate?, days? }
//   crewId:    hand it to another crew (keeps its place in line)
//   locked:    true = "customer's been told": pins today's projected date
//              and moves a Won job to Scheduled. false = let it flow again.
//   startDate: a hand-picked date (locks it)
//   days:      how many work days it'll take (empty = back to the estimate)
router.patch("/jobs/:id", requireAuth("viewer"), (req, res) => {
  const row = queueJobOr404(req.params.id, res);
  if (!row) return;
  const body = req.body || {};
  const patch = {};
  let toScheduled = false;

  if ("crewId" in body) {
    if (!listCrews().some((c) => c.id === body.crewId)) return res.status(400).json({ error: "Unknown crew" });
    patch.crewId = body.crewId;
    patch.crewLocked = 1;
  }
  if ("days" in body) {
    if (body.days === null || body.days === "") patch.actualWorkDays = null;
    else {
      const n = Number(body.days);
      if (!Number.isFinite(n) || n <= 0 || n > 120) return res.status(400).json({ error: "days must be a positive number" });
      patch.actualWorkDays = n;
    }
  }
  if ("startDate" in body) {
    if (!isDateKey(body.startDate)) return res.status(400).json({ error: "startDate must be YYYY-MM-DD" });
    patch.startDate = body.startDate;
    patch.scheduleLocked = 1;
  }
  if (body.locked === true) {
    if (!patch.startDate) {
      const s = rescheduleAll();
      const slot = s.slots[row.id];
      if (!slot) return res.status(400).json({ error: "No date to lock yet" });
      patch.startDate = slot.start;
    }
    patch.scheduleLocked = 1;
    if (row.stage === "won") {
      patch.stage = "scheduled";
      patch.scheduledAt = new Date().toISOString();
      toScheduled = true;
    }
  } else if (body.locked === false) {
    patch.scheduleLocked = 0;
  }

  const fields = Object.keys(patch);
  if (!fields.length) return res.status(400).json({ error: "Nothing to change" });
  db.prepare(`UPDATE leads SET ${fields.map((f) => `${f} = @${f}`).join(", ")} WHERE id = @id`).run({ ...patch, id: row.id });
  if (toScheduled) {
    logMove({ type: "lead", entityId: row.id, entityName: row.name, fromStage: "won", toStage: "scheduled", role: req.role });
  }
  res.json(snapshot(req.role));
});

// the crew got going: on to In Progress, with today as the real start
router.post("/jobs/:id/started", requireAuth("viewer"), (req, res) => {
  const row = queueJobOr404(req.params.id, res);
  if (!row) return;
  if (!QUEUE_STAGES.has(row.stage)) return res.status(400).json({ error: "That job's already started" });
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE leads SET stage = 'progress', startDate = @startDate, scheduleLocked = 1, scheduledAt = COALESCE(scheduledAt, @now), paidAt = NULL WHERE id = @id`
  ).run({ id: row.id, startDate: localDateKey(), now });
  logMove({ type: "lead", entityId: row.id, entityName: row.name, fromStage: row.stage, toStage: "progress", role: req.role });
  res.json(snapshot(req.role));
});

export default router;
