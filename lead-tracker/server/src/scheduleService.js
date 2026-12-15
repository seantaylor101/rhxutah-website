import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { localDateKey } from "./businessTime.js";
import { parseJobDetails } from "./jobDetails.js";
import { logMove } from "./activityLog.js";
import { cleanPhone, cleanEmail } from "./contactInfo.js";
import { notifiedState, visitPlan } from "./visitNotes.js";
import {
  buildSchedule,
  crewForType,
  planPieces,
  phaseRange,
  workTypesOf,
  workLabel,
  paceByType,
  addDays,
  CREW_KINDS,
  JOB_TYPES,
  QUEUE_STAGES,
  isDateKey,
  toDateKey,
  LEGACY_TRADE_KEYS,
} from "../../shared/schedule.js";

// Keeps every won job's start date current: runs the shared scheduler over
// the live data and writes the dates it picks back onto the leads, so the
// board, the Job Calendar and the PM's morning/evening pushes all see the
// same dates the Schedule screen shows. Only unlocked dates are ever
// written; a date a person picked stays put.

function parseJsonArray(raw) {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function rowToCrew(row) {
  return {
    id: row.id,
    name: row.name,
    kind: CREW_KINDS.includes(row.kind) ? row.kind : "inhouse",
    workDays: parseJsonArray(row.workDays).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    trades: [...new Set(parseJsonArray(row.trades).flatMap((t) => LEGACY_TRADE_KEYS[t] || [t]))].filter((t) => typeof t === "string"),
    offDays: parseJsonArray(row.offDays).filter(isDateKey),
    sortOrder: row.sortOrder,
    phone: row.phone || "",
    email: row.email || "",
  };
}

// in-house crews first, then subs, then the order they were added
export function listCrews() {
  return db
    .prepare(`SELECT * FROM crews ORDER BY CASE kind WHEN 'inhouse' THEN 0 ELSE 1 END, sortOrder, createdAt`)
    .all()
    .map(rowToCrew);
}

const TRADE_KEYS = new Set([...JOB_TYPES.map((t) => t.key), "other"]);

// validates a create/edit body; returns { ok, value } or { ok: false, error }
export function cleanCrewInput(body, existing = null) {
  const out = {};
  if (!existing || "name" in body) {
    const name = String(body.name || "").trim();
    if (!name) return { ok: false, error: "Give the crew a name" };
    out.name = name.slice(0, 60);
  }
  if (!existing || "kind" in body) {
    const kind = body.kind || "inhouse";
    if (!CREW_KINDS.includes(kind)) return { ok: false, error: "kind must be inhouse or sub" };
    out.kind = kind;
  }
  if (!existing || "workDays" in body) {
    const days = Array.isArray(body.workDays) ? [...new Set(body.workDays.map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [1, 2, 3, 4, 5];
    if (!days.length) return { ok: false, error: "Pick at least one work day" };
    out.workDays = JSON.stringify(days.sort());
  }
  if (!existing || "trades" in body) {
    const trades = Array.isArray(body.trades) ? [...new Set(body.trades)].filter((t) => TRADE_KEYS.has(t)) : [];
    out.trades = JSON.stringify(trades);
  }
  if ("phone" in body) {
    const r = cleanPhone(body.phone);
    if (!r.ok) return r;
    out.phone = r.value;
  }
  if ("email" in body) {
    const r = cleanEmail(body.email);
    if (!r.ok) return r;
    out.email = r.value;
  }
  return { ok: true, value: out };
}

export function createCrew(value) {
  const max = db.prepare(`SELECT MAX(sortOrder) AS m FROM crews`).get().m ?? 0;
  const row = { id: randomUUID(), offDays: "[]", phone: "", email: "", sortOrder: max + 1, createdAt: new Date().toISOString(), ...value };
  db.prepare(
    `INSERT INTO crews (id, name, kind, workDays, trades, offDays, phone, email, sortOrder, createdAt) VALUES (@id, @name, @kind, @workDays, @trades, @offDays, @phone, @email, @sortOrder, @createdAt)`
  ).run(row);
  return row.id;
}

export function setCrewOffDays(crewId, offDays) {
  db.prepare(`UPDATE crews SET offDays = ? WHERE id = ?`).run(JSON.stringify([...new Set(offDays)].sort()), crewId);
}

export function nextQueuePos() {
  const a = db.prepare(`SELECT MAX(queuePos) AS m FROM leads`).get().m ?? 0;
  const b = db.prepare(`SELECT MAX(queuePos) AS m FROM job_pieces`).get().m ?? 0;
  return Math.max(a, b) + 1;
}

function scheduleLeads() {
  return db
    .prepare(`SELECT * FROM leads WHERE archived = 0 AND stage IN ('won', 'scheduled', 'progress')`)
    .all()
    .map((l) => ({ ...l, startDate: toDateKey(l.startDate) }));
}

// One-time fix for the first deploy: a job whose date was locked but saved
// in the old timestamp format got its crew visits created unlocked (and the
// run then failed before saving any dates, so nothing moved). Lock its
// first visit back to that date. Runs once.
function repairFirstRunLocks() {
  if (db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get()) return;
  const leads = scheduleLeads().filter((l) => QUEUE_STAGES.has(l.stage) && l.scheduleLocked && l.startDate);
  const lock = db.prepare(`UPDATE job_pieces SET locked = 1, startDate = ? WHERE id = ?`);
  db.transaction(() => {
    for (const lead of leads) {
      const mine = piecesOf(lead.id);
      if (!mine.length || mine.some((p) => p.locked || p.startedAt)) continue;
      const first = mine.sort((a, b) => firstPhase(a) - firstPhase(b))[0];
      lock.run(lead.startDate, first.id);
    }
    db.prepare(`INSERT INTO settings (key, value) VALUES ('scheduleLockRepair', ?)`).run(new Date().toISOString());
  })();
}

function partsMap() {
  const map = {};
  const rows = db.prepare(`SELECT * FROM piece_parts ORDER BY sortOrder, createdAt, id`).all();
  for (const row of rows) {
    (map[row.pieceId] ||= []).push({
      id: row.id,
      types: parseJsonArray(row.types).filter((t) => typeof t === "string"),
      crewId: row.crewId,
    });
  }
  return map;
}

function rowToPiece(row, parts) {
  return {
    ...row,
    startDate: toDateKey(row.startDate),
    types: parseJsonArray(row.types).filter((t) => typeof t === "string"),
    locked: !!row.locked,
    crewLocked: !!row.crewLocked,
    parts: parts[row.id] || [],
  };
}

export function piecesOf(leadId) {
  const parts = partsMap();
  return db.prepare(`SELECT * FROM job_pieces WHERE leadId = ?`).all(leadId).map((row) => rowToPiece(row, parts));
}

function piecesFor(leads) {
  const ids = new Set(leads.map((l) => l.id));
  const parts = partsMap();
  return db
    .prepare(`SELECT * FROM job_pieces`)
    .all()
    .map((row) => rowToPiece(row, parts))
    .filter((p) => ids.has(p.leadId));
}

// a job that's (re)won starts fresh: its old pieces described a plan that
// no longer applies
export function resetPieces(leadId) {
  const ids = db.prepare(`SELECT id FROM job_pieces WHERE leadId = ?`).all(leadId).map((r) => r.id);
  const delParts = db.prepare(`DELETE FROM piece_parts WHERE pieceId = ?`);
  db.transaction(() => {
    for (const id of ids) delParts.run(id);
    db.prepare(`DELETE FROM job_pieces WHERE leadId = ?`).run(leadId);
  })();
}

function pace() {
  return paceByType(
    db.prepare(`SELECT job, estimateBasics, revenue, startDate, completedAt, actualWorkDays FROM leads WHERE completedAt IS NOT NULL`).all()
  );
}

// an unconfirmed job can't realistically start today (nobody's told the
// customer), so the soonest the scheduler offers is tomorrow. A job that
// isn't confirmed keeps sliding a day at a time, which is the nudge to
// confirm it.
function earliestStart(today) {
  return addDays(today, 1);
}

// a split visit is pinned too: regrouping it would drop the trade assignments
const isPinned = (p) => p.locked || p.crewLocked || p.startedAt || p.doneAt || p.days != null || (p.parts && p.parts.length > 0);
const pieceKey = (p) => `${p.crewId}:${p.types.join("+")}`;
const firstPhase = (p) => phaseRange(p.types)?.min ?? 99;

const insertPiece = db.prepare(
  `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
   VALUES (@id, @leadId, @types, @crewId, 0, @queuePos, @startDate, NULL, @locked, NULL, @startedAt, NULL, @createdAt)`
);

// Make each job's pieces match its work and the current crews. Pieces a
// person touched (date locked, crew picked, day count set, started, done)
// are kept exactly as they are; the rest of the job's work is regrouped
// into crew visits. Runs every reschedule, so editing a job's description,
// filling in its estimate answers, or adding a sub all re-sort on their
// own. Returns true if anything changed.
function syncPieces({ crews, leads, pieces, lanes, today }) {
  let changed = false;
  const crewIds = new Set(crews.map((c) => c.id));
  const now = new Date().toISOString();

  // a crew was removed: untouched visits go to whoever does that work now.
  // a date a person set, a crew a person picked, work already underway, or a
  // visit split by trade keeps its crew.
  for (const p of pieces.filter((p) => !crewIds.has(p.crewId))) {
    if (p.locked || p.crewLocked || p.startedAt || p.doneAt || (p.parts && p.parts.length > 0)) continue;
    db.prepare(`UPDATE job_pieces SET crewId = ?, crewLocked = 0 WHERE id = ?`).run(crewForType(p.types[0], crews, lanes), p.id);
    changed = true;
  }
  if (changed) pieces = piecesFor(leads);

  for (const lead of leads) {
    const mine = pieces.filter((p) => p.leadId === lead.id);
    const pinned = mine.filter(isPinned);
    const auto = mine.filter((p) => !isPinned(p));
    const covered = new Set(pinned.flatMap((p) => [...p.types, ...(p.parts || []).flatMap((part) => part.types || [])]));
    const remaining = workTypesOf(lead).filter((t) => !covered.has(t));
    const preferFor = (t) => auto.find((p) => p.types.includes(t))?.crewId || null;
    const desired = remaining.length ? planPieces(remaining, (t) => crewForType(t, crews, lanes, preferFor(t))) : [];

    const same = desired.map(pieceKey).sort().join("|") === auto.map(pieceKey).sort().join("|");
    if (!same) {
      const fresh = mine.length === 0;
      const base = auto.length ? Math.min(...auto.map((p) => p.queuePos ?? Infinity)) : lead.queuePos ?? nextQueuePos();
      db.transaction(() => {
        const delParts = db.prepare(`DELETE FROM piece_parts WHERE pieceId = ?`);
        for (const p of auto) {
          delParts.run(p.id);
          db.prepare(`DELETE FROM job_pieces WHERE id = ?`).run(p.id);
        }
        const ordered = [...desired].sort((a, b) => firstPhase(a) - firstPhase(b));
        ordered.forEach((g, i) => {
          // a date a person set on the job before it had pieces belongs to
          // its first visit
          const carry = fresh && i === 0 && lead.scheduleLocked && isDateKey(lead.startDate);
          insertPiece.run({
            id: randomUUID(),
            leadId: lead.id,
            types: JSON.stringify(g.types),
            crewId: g.crewId,
            queuePos: Number.isFinite(base) ? base : nextQueuePos(),
            startDate: carry ? lead.startDate : null,
            locked: carry ? 1 : 0,
            startedAt: null,
            createdAt: now,
          });
        });
      })();
      changed = true;
    }

    // a job that's on site has at least one visit underway (e.g. moved to
    // In Progress from the board): call its first visit started
    if (lead.stage === "progress") {
      const current = piecesOf(lead.id);
      if (current.length && !current.some((p) => p.startedAt)) {
        const first = current.sort((a, b) => firstPhase(a) - firstPhase(b))[0];
        db.prepare(`UPDATE job_pieces SET startedAt = ?, startDate = ?, locked = 1 WHERE id = ?`).run(now, lead.startDate || today, first.id);
        changed = true;
      }
    }
  }
  return changed;
}

// Re-lay the whole schedule and save the dates it picks. Cheap (a few dozen
// rows), so it runs after every change that could matter and on a sweep,
// which is also what slides the line forward as days pass.
export function rescheduleAll(now = new Date()) {
  repairFirstRunLocks();
  const crews = listCrews();
  const today = localDateKey(now);
  const earliest = earliestStart(today);
  const p = pace();
  const leads = scheduleLeads();
  let pieces = piecesFor(leads);

  const first = buildSchedule({ crews, pieces, leads, today, earliest, pace: p });
  if (crews.length && syncPieces({ crews, leads, pieces, lanes: first.crews, today })) pieces = piecesFor(leads);
  const result = buildSchedule({ crews, pieces, leads, today, earliest, pace: p });

  const setPiece = db.prepare(`UPDATE job_pieces SET startDate = @startDate, endDate = @endDate WHERE id = @id`);
  const setLead = db.prepare(`UPDATE leads SET startDate = @startDate, scheduleLocked = @locked WHERE id = @id`);
  db.transaction(() => {
    for (const piece of pieces) {
      const slot = result.slots[piece.id];
      if (!slot) continue;
      const startDate = piece.locked || piece.startedAt ? piece.startDate : slot.start;
      if (startDate !== piece.startDate || slot.end !== piece.endDate) setPiece.run({ id: piece.id, startDate, endDate: slot.end });
    }
    // the job's own start date (board, Job Calendar, PM pushes) is its first
    // visit; "locked" once every visit's date is settled
    for (const lead of leads) {
      if (!QUEUE_STAGES.has(lead.stage)) continue;
      const mine = pieces.filter((x) => x.leadId === lead.id && result.slots[x.id]);
      if (!mine.length) continue;
      const startDate = mine.map((x) => result.slots[x.id].start).sort()[0];
      const locked = mine.every((x) => x.locked || x.startedAt) ? 1 : 0;
      if (startDate !== lead.startDate || locked !== lead.scheduleLocked) setLead.run({ id: lead.id, startDate, locked });
    }
  })();

  return {
    crewList: crews,
    lanes: result.crews,
    slots: result.slots,
    leads: scheduleLeads(),
    pieces: piecesFor(leads),
    today,
    earliest,
  };
}

export function safeReschedule() {
  try {
    rescheduleAll();
  } catch (err) {
    console.error("reschedule failed:", err.message);
  }
}

// The schedule as it is stored right now. Pieces that already have a start
// date stay on that date for this read; nothing is written. Used by visit
// edits so saving one visit cannot move another job.
export function presentSchedule(now = new Date()) {
  const crews = listCrews();
  const today = localDateKey(now);
  const earliest = earliestStart(today);
  const leads = scheduleLeads();
  const pieces = piecesFor(leads);
  const frozen = pieces.map((piece) => (isDateKey(piece.startDate) && !piece.startedAt ? { ...piece, locked: true } : piece));
  const result = buildSchedule({ crews, pieces: frozen, leads, today, earliest, pace: pace() });
  const realLocked = Object.fromEntries(pieces.map((piece) => [piece.id, !!piece.locked]));
  for (const slot of Object.values(result.slots)) {
    if (slot.pieceId in realLocked) slot.locked = realLocked[slot.pieceId];
  }
  return { crewList: crews, lanes: result.crews, slots: result.slots, leads, pieces, today, earliest };
}

// parts: [{ id?, types?: string[], trade?: string, crewId }]
// An empty list clears the split and the visit goes back to its one crew.
export function cleanPieceParts(body, crews) {
  if (!Array.isArray(body)) return { ok: false, error: "parts must be a list of trade assignments" };
  const crewIds = new Set(crews.map((c) => c.id));
  const seen = new Set();
  const value = [];
  for (const raw of body) {
    if (!raw || typeof raw !== "object") return { ok: false, error: "Each trade assignment needs a crew" };
    const types = Array.isArray(raw.types) ? raw.types : raw.trade ? [raw.trade] : [];
    const cleanTypes = [...new Set(types.filter((t) => TRADE_KEYS.has(t)))];
    if (!cleanTypes.length) return { ok: false, error: "Each assignment needs a known trade" };
    if (!crewIds.has(raw.crewId)) return { ok: false, error: "Unknown crew" };
    for (const t of cleanTypes) {
      if (seen.has(t)) return { ok: false, error: "A trade can only be assigned once on a visit" };
      seen.add(t);
    }
    value.push({ id: typeof raw.id === "string" && raw.id ? raw.id : null, types: cleanTypes, crewId: raw.crewId });
  }
  return { ok: true, value };
}

export function replacePieceParts(pieceId, parts) {
  const now = new Date().toISOString();
  const existing = new Set(db.prepare(`SELECT id FROM piece_parts WHERE pieceId = ?`).all(pieceId).map((r) => r.id));
  db.prepare(`DELETE FROM piece_parts WHERE pieceId = ?`).run(pieceId);
  const insert = db.prepare(
    `INSERT INTO piece_parts (id, pieceId, types, crewId, sortOrder, createdAt) VALUES (?, ?, ?, ?, ?, ?)`
  );
  parts.forEach((part, i) => {
    const id = part.id && existing.has(part.id) ? part.id : randomUUID();
    insert.run(id, pieceId, JSON.stringify(part.types), part.crewId, i, now);
  });
}

// ── things a person does to a job ─────────────────────────────────────

// "the customer's been told": every visit not yet underway keeps the date
// it has right now
export function confirmLead(leadId) {
  let s;
  try {
    s = rescheduleAll();
  } catch (err) {
    console.error("reschedule failed:", err.message);
    return;
  }
  const lock = db.prepare(`UPDATE job_pieces SET locked = 1, startDate = ? WHERE id = ?`);
  for (const p of s.pieces.filter((p) => p.leadId === leadId && !p.startedAt && !p.doneAt)) {
    if (s.slots[p.id]) lock.run(s.slots[p.id].start, p.id);
  }
  safeReschedule();
  // pressing it means the customer knows these dates, so every visit not
  // yet underway reads as told, for the dates it has now. (The other way
  // round, the bot marking one visit told, does not lock or confirm.)
  const now = new Date().toISOString();
  const told = db.prepare(`UPDATE job_pieces SET customerNotifiedAt = ?, customerNotifiedFor = ? WHERE id = ?`);
  for (const p of piecesOf(leadId).filter((p) => !p.startedAt && !p.doneAt)) {
    told.run(now, JSON.stringify(visitPlan(p)), p.id);
  }
}

// a date typed on the job itself (the lead card's Start date): it's the
// job's first visit. Clearing it hands every visit back to the scheduler.
export function pinLeadStart(leadId, date) {
  safeReschedule();
  const open = piecesOf(leadId).filter((p) => !p.startedAt && !p.doneAt);
  if (!date) {
    db.prepare(`UPDATE job_pieces SET locked = 0 WHERE leadId = ? AND startedAt IS NULL`).run(leadId);
  } else if (open.length) {
    const first = open.sort((a, b) => firstPhase(a) - firstPhase(b) || String(a.startDate).localeCompare(String(b.startDate)))[0];
    db.prepare(`UPDATE job_pieces SET startDate = ?, locked = 1 WHERE id = ?`).run(date, first.id);
  }
  safeReschedule();
}

// moved to In Progress from the board: its first unstarted visit started
export function startFirstPiece(leadId, date) {
  safeReschedule();
  const pieces = piecesOf(leadId);
  if (pieces.some((p) => p.startedAt)) return;
  const first = pieces.sort((a, b) => firstPhase(a) - firstPhase(b) || String(a.startDate).localeCompare(String(b.startDate)))[0];
  if (first) db.prepare(`UPDATE job_pieces SET startedAt = ?, startDate = ?, locked = 1 WHERE id = ?`).run(new Date().toISOString(), date, first.id);
  safeReschedule();
}

export function getPiece(id) {
  const row = db.prepare(`SELECT * FROM job_pieces WHERE id = ?`).get(id);
  return row ? rowToPiece(row, partsMap()) : null;
}

// this crew got going today. The job moves to In Progress if it wasn't yet.
export function markPieceStarted(piece, role) {
  const today = localDateKey();
  const now = new Date().toISOString();
  db.prepare(`UPDATE job_pieces SET startedAt = ?, startDate = ?, locked = 1 WHERE id = ?`).run(now, today, piece.id);
  const lead = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(piece.leadId);
  if (lead && QUEUE_STAGES.has(lead.stage)) {
    db.prepare(
      `UPDATE leads SET stage = 'progress', startDate = @today, scheduledAt = COALESCE(scheduledAt, @now), paidAt = NULL WHERE id = @id`
    ).run({ id: lead.id, today, now });
    logMove({ type: "lead", entityId: lead.id, entityName: lead.name, fromStage: lead.stage, toStage: "progress", role });
  }
  safeReschedule();
}

// this crew's part is finished; their line moves up. Once every visit on
// the job is done, the job moves to Completed (which starts the final-
// report reminders, same as completing it from the board).
export function markPieceDone(piece, role) {
  const now = new Date().toISOString();
  // its bar on the calendar ends the day it actually finished
  db.prepare(`UPDATE job_pieces SET doneAt = ?, startedAt = COALESCE(startedAt, ?), endDate = ? WHERE id = ?`).run(now, now, localDateKey(), piece.id);
  const lead = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(piece.leadId);
  let completed = false;
  if (lead && lead.stage === "progress" && piecesOf(lead.id).every((p) => p.doneAt)) {
    db.prepare(`UPDATE leads SET stage = 'completed', completedAt = ?, paidAt = NULL WHERE id = ?`).run(now, lead.id);
    logMove({ type: "lead", entityId: lead.id, entityName: lead.name, fromStage: "progress", toStage: "completed", role });
    completed = true;
  }
  safeReschedule();
  return { completed };
}

// what the lead card and Job Calendar show for each visit
export function pieceSummaries(leadId) {
  const names = Object.fromEntries(listCrews().map((c) => [c.id, c.name]));
  return piecesOf(leadId)
    .sort((a, b) => firstPhase(a) - firstPhase(b) || String(a.startDate).localeCompare(String(b.startDate)))
    .map((p) => ({
      id: p.id,
      types: p.types,
      label: workLabel(p.types),
      crewId: p.crewId,
      crewName: names[p.crewId] || "",
      startDate: p.startDate,
      endDate: p.endDate,
      locked: p.locked,
      started: !!p.startedAt,
      done: !!p.doneAt,
      estimatedHours: p.estimatedHours == null ? null : Number(p.estimatedHours),
      materialsPickupEnRoute: !!p.materialsPickupEnRoute,
      materialsPickupLocation: p.materialsPickupLocation || "",
      ...notifiedState(p),
      parts: (p.parts || []).map((part) => ({
        id: part.id,
        types: part.types,
        label: workLabel(part.types),
        crewId: part.crewId,
        crewName: names[part.crewId] || "",
      })),
    }));
}

// ── "Needs you" ───────────────────────────────────────────────────────
// Only the decisions a person actually has to make, most urgent first.
// Everything else the schedule handles on its own.

function materialsSorted(lead) {
  const d = parseJobDetails(lead.jobDetails);
  if (d.materials.ordered) return true;
  return Object.values(d.materialsByPayee || {}).some((m) => m.ordered || m.subProviding);
}

// Sean does the scheduling, so the PM (viewer) isn't asked to: his list
// keeps only what happens on site, "did it start?" and materials
const VIEWER_NEED_KINDS = new Set(["start", "materials"]);

export function buildNeeds({ crewList, leads, pieces, slots, lanes, today, role = "owner" }) {
  const crewName = Object.fromEntries(crewList.map((c) => [c.id, c.name]));
  const soon = addDays(today, 7);
  const needs = [];

  for (const lead of leads) {
    const mine = pieces.filter((p) => p.leadId === lead.id && slots[p.id]);
    if (!mine.length) continue;
    const base = { leadId: lead.id, name: lead.name, job: lead.job || "", phone: lead.phone || "" };
    const upcoming = mine.filter((p) => !p.startedAt).map((p) => slots[p.id]).sort((a, b) => a.start.localeCompare(b.start));

    for (const p of mine) {
      const slot = slots[p.id];
      const partNames = (p.parts || []).map((part) => crewName[part.crewId]).filter(Boolean);
      const who = slot.conflictWith
        ? crewName[slot.crewId] || "The crew"
        : partNames.length
          ? partNames.join(" and ")
          : crewName[slot.crewId] || "The crew";
      if (slot.conflictWith) {
        const other = pieces.find((x) => x.id === slot.conflictWith);
        const otherLead = other && leads.find((l) => l.id === other.leadId);
        needs.push({
          ...base,
          pieceId: p.id,
          crewId: slot.crewId,
          date: slot.start,
          kind: "conflict",
          rank: 0,
          title: `${lead.name} overlaps ${otherLead ? otherLead.name : "another job"}`,
          detail: `Both are booked for ${who} on the same days. Unlock one and it'll find the next open spot.`,
        });
      } else if (slot.orderProblem && !p.startedAt) {
        const blocker = slots[slot.orderProblem];
        needs.push({
          ...base,
          pieceId: p.id,
          crewId: slot.crewId,
          date: slot.start,
          kind: "conflict",
          rank: 0,
          title: `${lead.name}: ${slot.label.toLowerCase()} is booked before the ${blocker ? blocker.label.toLowerCase() : "earlier work"} is done`,
          detail: `${blocker ? `${crewName[blocker.crewId]} finishes ${blocker.end}. ` : ""}Unlock it and it'll go right after.`,
        });
      }
      if (!p.startedAt && p.locked && slot.start <= today) {
        needs.push({
          ...base,
          pieceId: p.id,
          crewId: slot.crewId,
          date: slot.start,
          kind: "start",
          rank: 1,
          title: `${who} ${slot.late ? "was supposed to start" : "starts"} ${slot.label.toLowerCase()} at ${lead.name}${slot.late ? "" : " today"}`,
          detail: "Did they get going? Tap Started and the rest of the line adjusts.",
        });
      }
    }

    const unconfirmed = upcoming.filter((s) => !s.locked);
    if (unconfirmed.length && unconfirmed[0].start <= soon) {
      needs.push({
        ...base,
        date: unconfirmed[0].start,
        kind: "confirm",
        rank: 2,
        title: `Tell ${lead.name} their start date${upcoming.length > 1 ? "s" : ""}`,
        detail: "Text them, then tap Confirmed so the dates stay put.",
      });
    }
    if (upcoming.length && upcoming[0].start <= soon && !materialsSorted(lead)) {
      needs.push({ ...base, date: upcoming[0].start, kind: "materials", rank: 3, title: `Order materials for ${lead.name}`, detail: "Nothing's marked ordered yet." });
    }
  }

  // in-house crews only: a sub sitting idle isn't your problem, your own
  // crew sitting idle is
  for (const crew of crewList.filter((c) => c.kind === "inhouse")) {
    const lane = lanes[crew.id];
    if (!lane || !lane.openDays.length) continue;
    needs.push({
      kind: "gap",
      rank: 4,
      crewId: crew.id,
      date: lane.openDays[0],
      days: lane.openDays,
      title: `${crew.name} has ${lane.openDays.length} open day${lane.openDays.length === 1 ? "" : "s"} in the next 3 weeks`,
      detail: "Nothing in line fits there yet. Close a bid, pull a job forward, or plan shop work.",
    });
  }

  const visible = role === "owner" ? needs : needs.filter((n) => VIEWER_NEED_KINDS.has(n.kind));

  // one card per job: its most urgent item leads, the rest ride along as
  // "also" lines, so the list is a handful of jobs, not a pile of chores
  const merged = [];
  const byLead = {};
  for (const n of visible.sort((a, b) => a.rank - b.rank)) {
    if (!n.leadId) {
      merged.push(n);
      continue;
    }
    if (byLead[n.leadId]) {
      byLead[n.leadId].also.push({ kind: n.kind, title: n.title });
      continue;
    }
    byLead[n.leadId] = { ...n, also: [] };
    merged.push(byLead[n.leadId]);
  }
  return merged.sort((a, b) => a.rank - b.rank || String(a.date).localeCompare(String(b.date)));
}
