import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { localDateKey } from "./businessTime.js";
import { parseJobDetails } from "./jobDetails.js";
import {
  buildSchedule,
  pickCrew,
  paceByType,
  addDays,
  CREW_KINDS,
  JOB_TYPES,
  QUEUE_STAGES,
  isDateKey,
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
  return { ok: true, value: out };
}

export function createCrew(value) {
  const max = db.prepare(`SELECT MAX(sortOrder) AS m FROM crews`).get().m ?? 0;
  const row = { id: randomUUID(), offDays: "[]", sortOrder: max + 1, createdAt: new Date().toISOString(), ...value };
  db.prepare(
    `INSERT INTO crews (id, name, kind, workDays, trades, offDays, sortOrder, createdAt) VALUES (@id, @name, @kind, @workDays, @trades, @offDays, @sortOrder, @createdAt)`
  ).run(row);
  return row.id;
}

export function setCrewOffDays(crewId, offDays) {
  db.prepare(`UPDATE crews SET offDays = ? WHERE id = ?`).run(JSON.stringify([...new Set(offDays)].sort()), crewId);
}

// after crews are added, edited or removed: jobs the system placed itself
// (crew picked automatically, date not locked) get their crew picked again,
// so e.g. adding a gutter sub sends the gutter jobs waiting in line to them.
// Anything a person placed by hand stays where it is.
export function releaseAutoCrews() {
  db.prepare(
    `UPDATE leads SET crewId = NULL WHERE archived = 0 AND stage IN ('won', 'scheduled') AND scheduleLocked = 0 AND crewLocked = 0`
  ).run();
}

export function nextQueuePos() {
  return (db.prepare(`SELECT MAX(queuePos) AS m FROM leads`).get().m ?? 0) + 1;
}

function scheduleLeads() {
  return db.prepare(`SELECT * FROM leads WHERE archived = 0 AND stage IN ('won', 'scheduled', 'progress')`).all();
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

// Re-lay the whole schedule and save any start date that moved. Cheap (a
// few dozen rows), so it runs after every change that could matter and on a
// sweep, which is also what slides the line forward as days pass.
export function rescheduleAll(now = new Date()) {
  const crews = listCrews();
  const today = localDateKey(now);
  const earliest = earliestStart(today);
  const p = pace();
  let leads = scheduleLeads();
  const crewIds = new Set(crews.map((c) => c.id));

  // anything without a crew (or whose crew was removed) gets one picked for it
  const homeless = leads.filter((l) => !crewIds.has(l.crewId));
  if (homeless.length && crews.length) {
    const setCrew = db.prepare(`UPDATE leads SET crewId = ?, queuePos = COALESCE(queuePos, ?) WHERE id = ?`);
    for (const lead of homeless.sort((a, b) => (a.queuePos ?? Infinity) - (b.queuePos ?? Infinity))) {
      const housed = leads.filter((l) => crewIds.has(l.crewId));
      const { crews: lanes } = buildSchedule({ crews, leads: housed, today, earliest, pace: p });
      lead.crewId = pickCrew(lead, crews, lanes);
      lead.queuePos ??= nextQueuePos();
      setCrew.run(lead.crewId, lead.queuePos, lead.id);
    }
    leads = scheduleLeads();
  }

  const result = buildSchedule({ crews, leads, today, earliest, pace: p });

  const setStart = db.prepare(`UPDATE leads SET startDate = ? WHERE id = ?`);
  const save = db.transaction(() => {
    for (const lead of leads) {
      const slot = result.slots[lead.id];
      if (!slot || lead.scheduleLocked || !QUEUE_STAGES.has(lead.stage)) continue;
      if (lead.startDate !== slot.start) setStart.run(slot.start, lead.id);
    }
  });
  save();

  return { crewList: crews, lanes: result.crews, slots: result.slots, leads: scheduleLeads(), today, earliest };
}

export function safeReschedule() {
  try {
    rescheduleAll();
  } catch (err) {
    console.error("reschedule failed:", err.message);
  }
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

export function buildNeeds({ crewList, leads, slots, lanes, today, role = "owner" }) {
  const byId = Object.fromEntries(leads.map((l) => [l.id, l]));
  const crewName = Object.fromEntries(crewList.map((c) => [c.id, c.name]));
  const soon = addDays(today, 7);
  const needs = [];

  for (const lead of leads) {
    const slot = slots[lead.id];
    if (!slot) continue;
    const base = { leadId: lead.id, name: lead.name, job: lead.job || "", phone: lead.phone || "", crewId: slot.crewId, date: slot.start };

    if (slot.conflictWith) {
      const other = byId[slot.conflictWith];
      needs.push({
        ...base,
        kind: "conflict",
        rank: 0,
        title: `${lead.name} overlaps ${other ? other.name : "another job"}`,
        detail: `Both are set for ${crewName[slot.crewId] || "the same crew"} on the same days. Unlock one and it'll find the next open spot.`,
      });
    }
    if (QUEUE_STAGES.has(lead.stage) && lead.scheduleLocked && slot.start <= today) {
      needs.push({
        ...base,
        kind: "start",
        rank: 1,
        title: `${lead.name} ${slot.late ? "was supposed to start" : "starts today"}`,
        detail: "Did the crew get going? Tap Started and the rest of the line adjusts.",
      });
    } else if (QUEUE_STAGES.has(lead.stage) && !lead.scheduleLocked && slot.start <= soon) {
      needs.push({
        ...base,
        kind: "confirm",
        rank: 2,
        title: `Tell ${lead.name} their start date`,
        detail: "Text them, then tap Confirmed so the date stays put.",
      });
    }
    if (QUEUE_STAGES.has(lead.stage) && slot.start <= soon && !materialsSorted(lead)) {
      needs.push({
        ...base,
        kind: "materials",
        rank: 3,
        title: `Order materials for ${lead.name}`,
        detail: "Nothing's marked ordered yet.",
      });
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

  if (role !== "owner") {
    const kept = needs.filter((n) => VIEWER_NEED_KINDS.has(n.kind));
    needs.length = 0;
    needs.push(...kept);
  }

  // one card per job: its most urgent item leads, the rest ride along as
  // "also" lines, so the list is a handful of jobs, not a pile of chores
  const merged = [];
  const byLead = {};
  for (const n of needs.sort((a, b) => a.rank - b.rank)) {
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
