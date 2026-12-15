import { Router } from "express";
import { db } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { localDateKey } from "../businessTime.js";
import { sendDueReportReminders } from "../reportReminders.js";
import { logMove } from "../activityLog.js";
import {
  rescheduleAll,
  presentSchedule,
  buildNeeds,
  listCrews,
  cleanCrewInput,
  createCrew,
  setCrewOffDays,
  confirmLead,
  getPiece,
  markPieceStarted,
  markPieceDone,
  cleanPieceParts,
  replacePieceParts,
} from "../scheduleService.js";
import { isDateKey, workLabel } from "../../../shared/schedule.js";
import { dispatchVisitFields, saveVisitNotes, setCustomerNotified } from "../visitNotes.js";

// The Schedule screen: every crew's line, the next couple of weeks day by
// day, and the short "Needs you" list. Each entry in a line is one crew
// visit ("piece") of a job; a combo job has one per crew. Owner and PM can
// both work the schedule (reorder, confirm, rain days, started, done);
// adding and editing crews is owner-only.
const router = Router();

// If the scheduler itself trips on something, still send the crews so the
// screen loads and crews can be set up; the error shows at the top.
function snapshot(role = "owner", opts = {}) {
  try {
    return buildSnapshot(role, opts);
  } catch (err) {
    console.error("schedule snapshot failed:", err);
    return {
      today: localDateKey(),
      earliest: null,
      crews: listCrews().map((c) => ({ ...c, lane: { crewId: c.id, order: [], openDays: [], window: [], bookedThrough: null, daysBooked: 0 } })),
      jobs: [],
      needs: [],
      error: "The schedule couldn't be worked out just now. Crews can still be set up below.",
    };
  }
}

function buildSnapshot(role, { persist = true } = {}) {
  const s = persist ? rescheduleAll() : presentSchedule();
  const leadById = Object.fromEntries(s.leads.map((l) => [l.id, l]));
  const pieceById = Object.fromEntries(s.pieces.map((p) => [p.id, p]));
  const jobs = Object.values(s.slots)
    .filter((slot) => leadById[slot.leadId] && !slot.summaryOnly)
    .map((slot) => {
      const l = leadById[slot.leadId];
      const piece = pieceById[slot.pieceId];
      if (!piece) return null;
      const siblings = s.pieces
        .filter((p) => p.leadId === l.id && p.id !== slot.pieceId)
        .map((p) => ({ pieceId: p.id, crewId: p.crewId, label: workLabel(p.types), start: s.slots[p.id]?.start || p.startDate, end: s.slots[p.id]?.end || p.endDate, done: !!p.doneAt, started: !!p.startedAt }));
      return {
        ...slot,
        stage: l.stage,
        name: l.name,
        job: l.job || "",
        phone: l.phone || "",
        address: l.address || "",
        manager: l.manager || null,
        daysSetByHand: piece.days != null,
        queuePos: piece.queuePos,
        siblings,
        partId: slot.partId || null,
        visitTypes: piece.types,
        visitCrewId: piece.crewId,
        parts: (piece.parts || []).map((part) => ({
          id: part.id,
          types: part.types,
          label: workLabel(part.types),
          crewId: part.crewId,
        })),
        // Notes, hours, pickup, and "customer told" are for the read-only
        // snapshot only. GET /api/schedule stays the response it already was.
        ...(persist ? {} : dispatchVisitFields(l, piece)),
      };
    })
    .filter(Boolean);
  return {
    today: s.today,
    earliest: s.earliest,
    crews: s.crewList.map((c) => ({ ...c, lane: s.lanes[c.id] })),
    jobs,
    needs: buildNeeds({ crewList: s.crewList, leads: s.leads, pieces: s.pieces, slots: s.slots, lanes: s.lanes, today: s.today, role }),
  };
}

router.get("/", requireAuth("viewer"), (req, res) => {
  res.json(snapshot(req.role));
});

// Read-only copy of GET / for the dispatch bot. Same response, built from
// the dates already stored. presentSchedule does not run the scheduler,
// sync visits, or sweep the archive, and it writes nothing. Registered
// before any /:param route so "snapshot" is not captured as an id.
router.get("/snapshot", requireAuth("viewer"), (req, res) => {
  res.json(snapshot(req.role, { persist: false }));
});

// ── crews ─────────────────────────────────────────────────────────────

router.post("/crews", requireAuth("owner"), (req, res) => {
  const result = cleanCrewInput(req.body || {});
  if (!result.ok) return res.status(400).json({ error: result.error });
  createCrew(result.value);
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

// ── jobs and their crew visits ────────────────────────────────────────

function pieceOr404(id, res) {
  const piece = getPiece(id);
  const lead = piece && db.prepare(`SELECT * FROM leads WHERE id = ? AND archived = 0`).get(piece.leadId);
  if (!piece || !lead || !["won", "scheduled", "progress"].includes(lead.stage)) {
    res.status(404).json({ error: "That job isn't on the schedule" });
    return null;
  }
  return { piece, lead };
}

// move a visit up or down its crew's line, or to the front of it.
// { direction: "up" | "down" | "front" }. Locked and started visits have
// fixed dates, so they're skipped over.
router.post("/pieces/:id/move", requireAuth("viewer"), (req, res) => {
  const found = pieceOr404(req.params.id, res);
  if (!found) return;
  const { piece } = found;
  if (piece.startedAt) return res.status(400).json({ error: "That crew's already started" });
  if (piece.locked) return res.status(400).json({ error: "That date's locked. Unlock it first to move it." });
  const { direction } = req.body || {};
  if (!["up", "down", "front"].includes(direction)) return res.status(400).json({ error: "direction must be up, down or front" });

  const s = rescheduleAll();
  const byId = Object.fromEntries(s.pieces.map((p) => [p.id, p]));
  const movable = s.lanes[piece.crewId].order.filter((id) => byId[id] && !byId[id].locked && !byId[id].startedAt);
  const i = movable.indexOf(piece.id);
  const setPos = db.prepare(`UPDATE job_pieces SET queuePos = ? WHERE id = ?`);

  if (direction === "front") {
    setPos.run(Math.min(...movable.map((id) => byId[id].queuePos ?? 0)) - 1, piece.id);
  } else {
    const j = direction === "up" ? i - 1 : i + 1;
    if (i >= 0 && j >= 0 && j < movable.length) {
      const a = byId[movable[i]];
      const b = byId[movable[j]];
      const pa = a.queuePos ?? 0;
      const pb = b.queuePos ?? 0;
      db.transaction(() => {
        // queuePos can tie (pieces of one job share it); nudge so the swap
        // always changes the order
        setPos.run(pa === pb ? pb + (direction === "up" ? -0.5 : 0.5) : pb, a.id);
        setPos.run(pa, b.id);
      })();
    }
  }
  res.json(snapshot(req.role));
});

// { crewId?, locked?, startDate?, days?, parts? } for one visit.
// Saves this visit only. It does not rerun the scheduler, so other jobs'
// dates stay where they are. A later schedule load still places unlocked
// work; a locked visit keeps its date, and a crew picked here stays.
//   crewId:    hand the whole visit to another crew (keeps its place in line)
//   locked:    true pins the date it already has; false lets it flow again
//              the next time the schedule is laid out
//   startDate: a hand-picked date (locks it)
//   days:      work days this visit takes (empty = back to the estimate)
//   parts:     split the visit by trade. Each item is { crewId, types } or
//              { crewId, trade }. [] clears the split. Omitted leaves parts alone.
router.patch("/pieces/:id", requireAuth("viewer"), (req, res) => {
  const found = pieceOr404(req.params.id, res);
  if (!found) return;
  const { piece } = found;
  const body = req.body || {};
  const patch = {};
  const crews = listCrews();

  if ("crewId" in body) {
    if (!crews.some((c) => c.id === body.crewId)) return res.status(400).json({ error: "Unknown crew" });
    patch.crewId = body.crewId;
    patch.crewLocked = 1;
  }
  if ("days" in body) {
    if (body.days === null || body.days === "") patch.days = null;
    else {
      const n = Number(body.days);
      if (!Number.isFinite(n) || n <= 0 || n > 120) return res.status(400).json({ error: "days must be a positive number" });
      patch.days = n;
    }
  }
  if ("startDate" in body) {
    if (!isDateKey(body.startDate)) return res.status(400).json({ error: "startDate must be YYYY-MM-DD" });
    patch.startDate = body.startDate;
    patch.locked = 1;
  }
  if (body.locked === true && !patch.startDate) {
    if (!isDateKey(piece.startDate)) return res.status(400).json({ error: "No date to lock yet" });
    patch.startDate = piece.startDate;
    patch.locked = 1;
  } else if (body.locked === false) {
    patch.locked = 0;
  }

  let partsWrite = null;
  if ("parts" in body) {
    const cleaned = cleanPieceParts(body.parts, crews);
    if (!cleaned.ok) return res.status(400).json({ error: cleaned.error });
    partsWrite = cleaned.value;
    if (partsWrite.length) patch.crewLocked = 1;
  }

  const fields = Object.keys(patch);
  if (!fields.length && !partsWrite) return res.status(400).json({ error: "Nothing to change" });
  db.transaction(() => {
    if (fields.length) {
      db.prepare(`UPDATE job_pieces SET ${fields.map((f) => `${f} = @${f}`).join(", ")} WHERE id = @id`).run({ ...patch, id: piece.id });
    }
    if (partsWrite) replacePieceParts(piece.id, partsWrite);
  })();
  res.json(snapshot(req.role, { persist: false }));
});

// Hours and materials pickup for one visit. Writes only those columns.
router.patch("/pieces/:id/details", requireAuth("viewer"), (req, res) => {
  const result = saveVisitNotes(req.params.id, req.body || {});
  if (result.error) return res.status(result.status).json({ error: result.error });
  res.json(result.visit);
});

// Bot (or the office) records that the customer was told about this visit.
// Writes customerNotifiedAt (and the dates/crew it was told for) and nothing
// else: it does not lock dates or change the job's stage. Omit `at` to use
// the current time; send `at: null` to clear it.
router.post("/pieces/:id/customer-notified", requireAuth("viewer"), (req, res) => {
  const body = req.body || {};
  const at = "at" in body ? body.at : undefined;
  const result = setCustomerNotified(req.params.id, at);
  if (result.error) return res.status(result.status).json({ error: result.error });
  const { ok, ...body2 } = result;
  res.json(body2);
});

router.post("/pieces/:id/started", requireAuth("viewer"), (req, res) => {
  const found = pieceOr404(req.params.id, res);
  if (!found) return;
  if (found.piece.startedAt) return res.status(400).json({ error: "Already started" });
  markPieceStarted(found.piece, req.role);
  res.json(snapshot(req.role));
});

router.post("/pieces/:id/done", requireAuth("viewer"), (req, res) => {
  const found = pieceOr404(req.params.id, res);
  if (!found) return;
  if (found.piece.doneAt) return res.status(400).json({ error: "Already done" });
  const { completed } = markPieceDone(found.piece, req.role);
  if (completed) sendDueReportReminders().catch((err) => console.error("report reminder sweep failed:", err.message));
  res.json(snapshot(req.role));
});

// "the customer's been told": every visit keeps its current date, and a
// Won job moves to Scheduled
router.post("/jobs/:leadId/confirm", requireAuth("viewer"), (req, res) => {
  const lead = db.prepare(`SELECT * FROM leads WHERE id = ? AND archived = 0`).get(req.params.leadId);
  if (!lead || !["won", "scheduled", "progress"].includes(lead.stage)) return res.status(404).json({ error: "That job isn't on the schedule" });
  confirmLead(lead.id);
  if (lead.stage === "won") {
    db.prepare(`UPDATE leads SET stage = 'scheduled', scheduledAt = ? WHERE id = ?`).run(new Date().toISOString(), lead.id);
    logMove({ type: "lead", entityId: lead.id, entityName: lead.name, fromStage: "won", toStage: "scheduled", role: req.role });
  }
  res.json(snapshot(req.role));
});

export default router;
