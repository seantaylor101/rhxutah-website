import { db } from "./db.js";
import { parseJobDetails } from "./jobDetails.js";
import { parsePayees } from "./payeeTracking.js";

// Visit notes for dispatch. Reads parse stored JSON. Writes touch only the
// columns named below — never the schedule, never JobTread.

const NOTE_COLUMNS = new Set(["estimatedHours", "materialsPickupEnRoute", "materialsPickupLocation"]);

// ── "customer told" and what they were told ───────────────────────────
// When a visit is marked told we also save the dates and crew it had at
// that moment (customerNotifiedFor). If the scheduler, the office or the bot
// later moves the visit to other dates or another crew, "told" reads as out
// of date: customerNotifiedAt comes back null and customerNotifiedStale is
// true, so nobody assumes the customer knows the new date. Moving it back
// makes it current again. A visit already started or done never reads as
// out of date (starting it moves its start to today on purpose). Rows told
// before this was saved have no customerNotifiedFor and read as current.

function dateOnly(value) {
  const v = String(value || "");
  return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
}

function crewIdsOf(piece, parts) {
  const fromParts = (parts || []).map((p) => p.crewId).filter(Boolean);
  const ids = fromParts.length ? fromParts : piece?.crewId ? [piece.crewId] : [];
  return [...new Set(ids)].sort();
}

function partsOfPiece(pieceId) {
  return db.prepare(`SELECT crewId FROM piece_parts WHERE pieceId = ?`).all(pieceId);
}

// what a visit looks like to the customer right now
export function visitPlan(piece, parts = piece?.parts) {
  const start = dateOnly(piece?.startDate);
  return { start, end: dateOnly(piece?.endDate) || start, crews: crewIdsOf(piece, parts) };
}

function parsePlan(raw) {
  try {
    const v = JSON.parse(raw || "null");
    return v && typeof v === "object" ? { start: v.start || null, end: v.end || null, crews: Array.isArray(v.crews) ? v.crews : [] } : null;
  } catch {
    return null;
  }
}

const samePlan = (a, b) => a.start === b.start && a.end === b.end && a.crews.join(",") === b.crews.join(",");

// { customerNotifiedAt, customerNotifiedStale, customerNotifiedFor }
// piece needs startDate, endDate, crewId, startedAt, doneAt, customerNotifiedAt,
// customerNotifiedFor; parts is [{ crewId }] (defaults to piece.parts).
export function notifiedState(piece, parts = piece?.parts) {
  const at = piece?.customerNotifiedAt || null;
  const told = at ? parsePlan(piece.customerNotifiedFor) : null;
  const underway = !!(piece?.startedAt || piece?.doneAt);
  const stale = !!(at && told && !underway && !samePlan(told, visitPlan(piece, parts || [])));
  return {
    customerNotifiedAt: stale ? null : at,
    customerNotifiedStale: stale,
    customerNotifiedFor: told ? { start: told.start, end: told.end } : null,
  };
}

export function dispatchVisitFields(lead, piece) {
  const details = parseJobDetails(lead?.jobDetails);
  const payees = parsePayees(lead?.payees);
  const subInstructions = payees
    .filter((p) => p && p.role !== "pm" && String(p.instructions || "").trim())
    .map((p) => ({
      id: p.id || null,
      name: p.name || "",
      instructions: String(p.instructions).trim(),
    }));
  const hours = piece?.estimatedHours == null || piece.estimatedHours === "" ? null : Number(piece.estimatedHours);
  return {
    instructions: details.instructions || "",
    subInstructions,
    estimatedHours: Number.isFinite(hours) ? hours : null,
    materialsPickupEnRoute: !!piece?.materialsPickupEnRoute,
    materialsPickupLocation: piece?.materialsPickupLocation || "",
    ...notifiedState(piece),
  };
}

function visitRow(id) {
  return db
    .prepare(
      `SELECT id, leadId, crewId, startDate, endDate, startedAt, doneAt, estimatedHours,
              materialsPickupEnRoute, materialsPickupLocation, customerNotifiedAt, customerNotifiedFor
         FROM job_pieces WHERE id = ?`
    )
    .get(id);
}

export function publicVisitNotes(row) {
  if (!row) return null;
  const hours = row.estimatedHours == null ? null : Number(row.estimatedHours);
  return {
    id: row.id,
    leadId: row.leadId,
    estimatedHours: Number.isFinite(hours) ? hours : null,
    materialsPickupEnRoute: !!row.materialsPickupEnRoute,
    materialsPickupLocation: row.materialsPickupLocation || "",
    ...notifiedState(row, partsOfPiece(row.id)),
  };
}

// Hours and the materials-pickup flag. Does not touch dates, crews, or
// customerNotifiedAt.
export function saveVisitNotes(pieceId, body) {
  const existing = visitRow(pieceId);
  if (!existing) return { error: "Visit not found", status: 404 };
  const patch = {};
  if (body && "estimatedHours" in body) {
    if (body.estimatedHours === null || body.estimatedHours === "") patch.estimatedHours = null;
    else {
      const n = Number(body.estimatedHours);
      if (!Number.isFinite(n) || n <= 0 || n > 200) {
        return { error: "Hours has to be a number like 1 or 1.5", status: 400 };
      }
      patch.estimatedHours = Math.round(n * 100) / 100;
    }
  }
  if (body && "materialsPickupEnRoute" in body) patch.materialsPickupEnRoute = body.materialsPickupEnRoute ? 1 : 0;
  if (body && "materialsPickupLocation" in body) {
    patch.materialsPickupLocation = String(body.materialsPickupLocation || "").trim().slice(0, 200);
  }
  const fields = Object.keys(patch).filter((f) => NOTE_COLUMNS.has(f));
  if (!fields.length) return { error: "Nothing to change", status: 400 };
  db.prepare(`UPDATE job_pieces SET ${fields.map((f) => `${f} = @${f}`).join(", ")} WHERE id = @id`).run({
    ...patch,
    id: pieceId,
  });
  return { ok: true, visit: publicVisitNotes(visitRow(pieceId)) };
}

// Writes only customerNotifiedAt and customerNotifiedFor (the visit's dates
// and crew right now, so a later move shows "told" as out of date).
export function setCustomerNotified(pieceId, at) {
  const existing = visitRow(pieceId);
  if (!existing) return { error: "Visit not found", status: 404 };
  let value = null;
  if (at !== null && at !== undefined) {
    const when = new Date(at);
    if (Number.isNaN(when.getTime())) return { error: "Couldn't read that time", status: 400 };
    value = when.toISOString();
  } else if (at === undefined) {
    value = new Date().toISOString();
  }
  const plan = value ? JSON.stringify(visitPlan(existing, partsOfPiece(pieceId))) : null;
  db.prepare(`UPDATE job_pieces SET customerNotifiedAt = ?, customerNotifiedFor = ? WHERE id = ?`).run(value, plan, pieceId);
  const row = visitRow(pieceId);
  return { ok: true, pieceId: row.id, leadId: row.leadId, ...notifiedState(row, partsOfPiece(row.id)) };
}
