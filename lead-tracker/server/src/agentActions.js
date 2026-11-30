// Claude's morning brief and the actions it proposes. Each weekday morning
// Claude posts a brief (what it found in JobTread, email and texts) plus a
// list of things it would like to do. Nothing happens until the owner checks
// items off on the Approvals page; Claude then picks up only the approved
// ones, does them, and reports back on each — so every outward-facing step
// (an email, an invoice, a text) has a human yes behind it.
import { randomUUID } from "node:crypto";
import { db } from "./db.js";

db.exec(`
  CREATE TABLE IF NOT EXISTS agent_briefs (
    id TEXT PRIMARY KEY,
    briefDate TEXT NOT NULL,
    summary TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS agent_actions (
    id TEXT PRIMARY KEY,
    briefId TEXT,
    title TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    result TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    decidedAt TEXT,
    finishedAt TEXT
  );
`);

// proposed → approved | rejected; approved → working → done | failed
export const OWNER_STATUSES = new Set(["approved", "rejected", "proposed"]);
export const AGENT_STATUSES = new Set(["working", "done", "failed"]);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function clip(value, max) {
  return String(value ?? "").trim().slice(0, max);
}

export function validateBrief(body = {}) {
  const briefDate = String(body.briefDate || "");
  if (!DATE_RE.test(briefDate)) return { ok: false, error: "briefDate must be YYYY-MM-DD" };
  const summary = clip(body.summary, 20000);
  if (!summary) return { ok: false, error: "summary is required" };
  if (!Array.isArray(body.actions)) return { ok: false, error: "actions must be an array" };
  if (body.actions.length > 50) return { ok: false, error: "At most 50 actions per brief" };
  const actions = [];
  for (const a of body.actions) {
    const title = clip(a?.title, 200);
    if (!title) return { ok: false, error: "Every action needs a title" };
    actions.push({ title, detail: clip(a.detail, 4000), category: clip(a.category, 40) });
  }
  return { ok: true, value: { briefDate, summary, actions } };
}

export function createBrief({ briefDate, summary, actions }, now = new Date()) {
  const createdAt = now.toISOString();
  const brief = { id: randomUUID(), briefDate, summary, createdAt };
  const insertAction = db.prepare(
    `INSERT INTO agent_actions (id, briefId, title, detail, category, status, createdAt)
     VALUES (@id, @briefId, @title, @detail, @category, 'proposed', @createdAt)`
  );
  db.transaction(() => {
    db.prepare(`INSERT INTO agent_briefs (id, briefDate, summary, createdAt) VALUES (@id, @briefDate, @summary, @createdAt)`).run(brief);
    for (const a of actions) insertAction.run({ id: randomUUID(), briefId: brief.id, createdAt, ...a });
  })();
  return { ...brief, actions: actionsForBrief(brief.id) };
}

export function actionsForBrief(briefId) {
  return db.prepare(`SELECT * FROM agent_actions WHERE briefId = ? ORDER BY createdAt, rowid`).all(briefId);
}

export function latestBrief() {
  const brief = db.prepare(`SELECT * FROM agent_briefs ORDER BY createdAt DESC LIMIT 1`).get();
  return brief ? { ...brief, actions: actionsForBrief(brief.id) } : null;
}

export function recentBriefs(limit = 10) {
  return db
    .prepare(`SELECT * FROM agent_briefs ORDER BY createdAt DESC LIMIT ?`)
    .all(limit)
    .map((b) => ({ ...b, actions: actionsForBrief(b.id) }));
}

export function getAction(id) {
  return db.prepare(`SELECT * FROM agent_actions WHERE id = ?`).get(id) || null;
}

export function actionsWithStatus(status) {
  return db.prepare(`SELECT * FROM agent_actions WHERE status = ? ORDER BY createdAt, rowid`).all(status);
}

// the owner's checkboxes: approve or skip proposed items (or undo either
// before Claude has started on it). Items Claude has already picked up or
// finished can't be flipped back.
export function decideActions({ approve = [], reject = [], reset = [] }, now = new Date()) {
  const decidedAt = now.toISOString();
  const update = db.prepare(
    `UPDATE agent_actions SET status = ?, decidedAt = ? WHERE id = ? AND status IN ('proposed', 'approved', 'rejected')`
  );
  let changed = 0;
  db.transaction(() => {
    for (const id of approve) changed += update.run("approved", decidedAt, id).changes;
    for (const id of reject) changed += update.run("rejected", decidedAt, id).changes;
    for (const id of reset) changed += update.run("proposed", null, id).changes;
  })();
  return changed;
}

// Claude reporting progress on an approved item. Only an approved (or
// already-working) item can move — so nothing unapproved can ever be marked
// done.
export function reportAction(id, { status, result, note }, now = new Date()) {
  const action = getAction(id);
  if (!action) return { ok: false, code: 404, error: "Action not found" };
  if (!AGENT_STATUSES.has(status)) return { ok: false, code: 400, error: "status must be working, done or failed" };
  if (!["approved", "working"].includes(action.status)) {
    return { ok: false, code: 409, error: `Action is ${action.status}, not approved` };
  }
  const finishedAt = status === "working" ? null : now.toISOString();
  db.prepare(`UPDATE agent_actions SET status = ?, result = ?, note = ?, finishedAt = ? WHERE id = ?`).run(
    status,
    clip(result, 4000),
    clip(note ?? action.note, 1000),
    finishedAt,
    id
  );
  return { ok: true, action: getAction(id) };
}
