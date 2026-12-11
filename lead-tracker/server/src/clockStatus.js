import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { addDays, isDateKey, localDateKey, localMidnight } from "./payroll.js";
import { workLabel } from "../../shared/schedule.js";

// Clock-in job and "On my way" reads. The bot status route may only call
// readClockStatus(). That function selects rows. It does not reschedule,
// sweep the archive, or write.

function parseTypes(raw) {
  try {
    const value = JSON.parse(raw || "[]");
    return Array.isArray(value) ? value.filter((t) => typeof t === "string") : [];
  } catch {
    return [];
  }
}

function isCalendarDate(value) {
  if (!isDateKey(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Missing date means today in Utah. A bad date is null so the route can 400.
export function normalizeClockDate(value) {
  if (value === undefined || value === null || value === "") return localDateKey();
  const date = String(value);
  return isCalendarDate(date) ? date : null;
}

function listCrewRows() {
  return db.prepare(`SELECT id, name, kind, sortOrder FROM crews ORDER BY sortOrder, name COLLATE NOCASE`).all();
}

// An employee with no crew pinned belongs to the in-house crew when there
// is exactly one (Dave Poer and Taylor Midgley). A pinned id that no longer
// exists does not fall through to that default.
export function resolveCrew(employee, crews = listCrewRows()) {
  if (!employee) return null;
  if (employee.crewId) return crews.find((c) => c.id === employee.crewId) || null;
  const inhouse = crews.filter((c) => c.kind === "inhouse");
  return inhouse.length === 1 ? inhouse[0] : null;
}

function loadVisits() {
  const pieces = db
    .prepare(
      `SELECT p.id AS pieceId, p.leadId, p.types, p.crewId, p.startDate AS start, p.endDate AS end,
              p.startedAt, p.doneAt, l.name AS name, l.address AS address, l.job AS job,
              l.stage AS stage, l.archived AS archived
         FROM job_pieces p
         JOIN leads l ON l.id = p.leadId`
    )
    .all();
  const parts = db.prepare(`SELECT pieceId, types, crewId FROM piece_parts`).all();
  const partsByPiece = {};
  for (const part of parts) (partsByPiece[part.pieceId] ||= []).push(part);
  return pieces.map((piece) => {
    const pieceParts = partsByPiece[piece.pieceId] || [];
    const crewIds = pieceParts.length
      ? [...new Set(pieceParts.map((p) => p.crewId).filter(Boolean))]
      : piece.crewId
        ? [piece.crewId]
        : [];
    return {
      ...piece,
      parts: pieceParts,
      crewIds,
      started: !!piece.startedAt,
      done: !!piece.doneAt,
      archived: !!piece.archived,
    };
  });
}

function labelFor(visit, crewId) {
  const mine = crewId ? visit.parts.filter((p) => p.crewId === crewId) : [];
  const types = mine.length ? mine.flatMap((p) => parseTypes(p.types)) : parseTypes(visit.types);
  return workLabel(types) || "Work";
}

export function jobSummary(visit, crewId) {
  if (!visit) return null;
  return {
    pieceId: visit.pieceId,
    leadId: visit.leadId,
    name: visit.name || "",
    address: visit.address || "",
    label: labelFor(visit, crewId),
    start: isDateKey(visit.start) ? visit.start : null,
    end: isDateKey(visit.end) ? visit.end : null,
  };
}

function coversDay(visit, day) {
  if (visit.started && !visit.done) return true;
  if (!isDateKey(visit.start)) return false;
  const end = isDateKey(visit.end) ? visit.end : visit.start;
  return visit.start <= day && end >= day;
}

function inPicker(visit, day) {
  if (visit.done || visit.archived || visit.stage === "lost") return false;
  if (coversDay(visit, day)) return true;
  if (!isDateKey(visit.start)) return false;
  const end = isDateKey(visit.end) ? visit.end : visit.start;
  return end >= addDays(day, -1) && visit.start <= addDays(day, 7);
}

function toClientVisit(visit, crewId, day) {
  const job = jobSummary(visit, crewId);
  return { ...job, job: visit.job || "", today: coversDay(visit, day), started: visit.started && !visit.done };
}

function sortVisits(a, b) {
  if (a.today !== b.today) return a.today ? -1 : 1;
  if (a.started !== b.started) return a.started ? -1 : 1;
  return (a.start || "").localeCompare(b.start || "") || a.name.localeCompare(b.name) || a.pieceId.localeCompare(b.pieceId);
}

// Visits this person can clock in to, plus today's on-my-way taps.
// Reads only.
export function employeeBoard(employee, day = localDateKey()) {
  const crews = listCrewRows();
  const crew = resolveCrew(employee, crews);
  const visits = loadVisits();
  const mine = crew
    ? visits
        .filter((v) => v.crewIds.includes(crew.id) && inPicker(v, day))
        .map((v) => toClientVisit(v, crew.id, day))
        .sort(sortVisits)
    : [];
  const defaultPieceId = mine.find((v) => v.today)?.pieceId || null;
  return {
    crew: crew ? { id: crew.id, name: crew.name, kind: crew.kind } : null,
    visits: mine,
    defaultPieceId,
    onMyWay: eventsFor(employee.id, day, visits, crew?.id || null),
  };
}

function eventsFor(employeeId, day, visits, crewId) {
  const rows = db
    .prepare(
      `SELECT id, pieceId, leadId, crewId, createdAt FROM on_my_way_events
        WHERE employeeId = ? AND day = ? ORDER BY createdAt`
    )
    .all(employeeId, day);
  const byId = new Map(visits.map((v) => [v.pieceId, v]));
  return rows.map((row) => ({
    id: row.id,
    at: row.createdAt,
    pieceId: row.pieceId,
    leadId: row.leadId,
    job: jobSummary(byId.get(row.pieceId), row.crewId || crewId),
  }));
}

export function assignedVisit(crewId, pieceId) {
  if (!crewId || typeof pieceId !== "string" || !pieceId) return null;
  return loadVisits().find((v) => v.pieceId === pieceId && v.crewIds.includes(crewId)) || null;
}

// One tap per person, per visit, per Utah day. A second tap keeps the first
// timestamp and does not insert another row.
export function recordOnMyWay(employee, pieceId) {
  if (typeof pieceId !== "string" || !pieceId.trim()) return { error: "Which job?", status: 400 };
  const crew = resolveCrew(employee);
  if (!crew || crew.kind !== "inhouse") return { error: "On my way is for the in-house crew", status: 403 };
  const visit = assignedVisit(crew.id, pieceId.trim());
  if (!visit || visit.archived || visit.stage === "lost") {
    return { error: "That job isn't on your crew's schedule", status: 400 };
  }
  if (visit.done) return { error: "That visit is already done", status: 400 };
  const day = localDateKey();
  db.prepare(
    `INSERT OR IGNORE INTO on_my_way_events (id, employeeId, crewId, pieceId, leadId, day, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(randomUUID(), employee.id, crew.id, visit.pieceId, visit.leadId, day, new Date().toISOString());
  return { ok: true };
}

function dayBounds(date) {
  return { start: localMidnight(date), end: localMidnight(addDays(date, 1)) };
}

// GET /api/clock/status. Selects only — no inserts, updates, or schedule work.
export function readClockStatus(date) {
  const crews = listCrewRows();
  const { start, end } = dayBounds(date);
  const employees = db.prepare(`SELECT id, name, active, crewId FROM employees`).all();
  const entries = db
    .prepare(
      `SELECT id, employeeId, clockIn, clockOut, status, pieceId, leadId
         FROM time_entries
        WHERE clockIn < ? AND (clockOut IS NULL OR clockOut > ?)
        ORDER BY clockIn`
    )
    .all(end.toISOString(), start.toISOString());
  const events = db
    .prepare(
      `SELECT id, employeeId, crewId, pieceId, leadId, createdAt
         FROM on_my_way_events
        WHERE day = ?
        ORDER BY createdAt`
    )
    .all(date);

  const visits = loadVisits();
  const byPiece = new Map(visits.map((v) => [v.pieceId, v]));
  const entriesBy = new Map();
  for (const entry of entries) {
    const list = entriesBy.get(entry.employeeId) || [];
    list.push(entry);
    entriesBy.set(entry.employeeId, list);
  }
  const eventsBy = new Map();
  for (const event of events) {
    const list = eventsBy.get(event.employeeId) || [];
    list.push(event);
    eventsBy.set(event.employeeId, list);
  }

  const groups = new Map(
    crews.map((crew) => [crew.id, { id: crew.id, name: crew.name, kind: crew.kind, sortOrder: crew.sortOrder, users: [] }])
  );
  const unassigned = [];

  for (const emp of employees) {
    const mineEntries = entriesBy.get(emp.id) || [];
    const mineEvents = eventsBy.get(emp.id) || [];
    if (!emp.active && !mineEntries.length && !mineEvents.length) continue;
    const crew = resolveCrew(emp, crews);
    const user = {
      id: emp.id,
      name: emp.name,
      entries: mineEntries.map((entry) => ({
        id: entry.id,
        clockIn: entry.clockIn,
        clockOut: entry.clockOut || null,
        status: entry.status,
        pieceId: entry.pieceId || null,
        leadId: entry.leadId || null,
        job: jobSummary(byPiece.get(entry.pieceId), crew?.id || null),
      })),
      onMyWay: mineEvents.map((event) => ({
        id: event.id,
        at: event.createdAt,
        pieceId: event.pieceId,
        leadId: event.leadId,
        job: jobSummary(byPiece.get(event.pieceId), event.crewId || crew?.id || null),
      })),
    };
    if (crew && groups.has(crew.id)) groups.get(crew.id).users.push(user);
    else unassigned.push(user);
  }

  const byName = (a, b) => a.name.localeCompare(b.name);
  const crewList = [...groups.values()]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map(({ sortOrder, ...crew }) => ({ ...crew, users: crew.users.sort(byName) }));
  if (unassigned.length) crewList.push({ id: null, name: null, kind: null, users: unassigned.sort(byName) });
  return { date, crews: crewList };
}
