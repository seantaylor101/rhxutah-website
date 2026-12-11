import { db } from "./db.js";
import { parseJobDetails } from "./jobDetails.js";
import { parsePayees } from "./payeeTracking.js";

// Visit notes for dispatch. Reads parse stored JSON. Writes touch only the
// columns named below — never the schedule, never JobTread.

const NOTE_COLUMNS = new Set(["estimatedHours", "materialsPickupEnRoute", "materialsPickupLocation"]);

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
    customerNotifiedAt: piece?.customerNotifiedAt || null,
  };
}

function visitRow(id) {
  return db
    .prepare(
      `SELECT id, leadId, estimatedHours, materialsPickupEnRoute, materialsPickupLocation, customerNotifiedAt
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
    customerNotifiedAt: row.customerNotifiedAt || null,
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

// The only column this writes is customerNotifiedAt.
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
  db.prepare(`UPDATE job_pieces SET customerNotifiedAt = ? WHERE id = ?`).run(value, pieceId);
  const row = visitRow(pieceId);
  return { ok: true, pieceId: row.id, leadId: row.leadId, customerNotifiedAt: row.customerNotifiedAt || null };
}
