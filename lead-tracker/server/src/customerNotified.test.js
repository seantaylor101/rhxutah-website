import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// "Customer told" is saved with the dates and crew the visit had at the
// time. If the visit moves, it reads as out of date until told again.
// Pressing Confirm in the office marks every visit not yet underway as told.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-notified-"));
process.env.DB_PATH = path.join(dir, "leads.db");
process.env.SESSION_SECRET = "test-session-secret-not-real";

const { notifiedState, visitPlan } = await import("./visitNotes.js");

test("notifiedState: current, moved, moved back, underway, and old rows", () => {
  const told = JSON.stringify({ start: "2026-12-20", end: "2026-12-21", crews: ["c1"] });
  const base = { crewId: "c1", startDate: "2026-12-20", endDate: "2026-12-21", customerNotifiedAt: "2026-12-11T15:00:00.000Z", customerNotifiedFor: told };

  const same = notifiedState(base, []);
  assert.equal(same.customerNotifiedAt, "2026-12-11T15:00:00.000Z");
  assert.equal(same.customerNotifiedStale, false);
  assert.deepEqual(same.customerNotifiedFor, { start: "2026-12-20", end: "2026-12-21" });

  for (const moved of [{ startDate: "2026-12-22" }, { endDate: "2026-12-22" }, { crewId: "c2" }]) {
    const s = notifiedState({ ...base, ...moved }, []);
    assert.equal(s.customerNotifiedAt, null, JSON.stringify(moved));
    assert.equal(s.customerNotifiedStale, true, JSON.stringify(moved));
    assert.deepEqual(s.customerNotifiedFor, { start: "2026-12-20", end: "2026-12-21" });
  }

  // split onto another crew's lane counts as a different crew
  assert.equal(notifiedState(base, [{ crewId: "c1" }, { crewId: "c2" }]).customerNotifiedStale, true);
  // started visits move to today on purpose; never "out of date"
  assert.equal(notifiedState({ ...base, startDate: "2026-12-18", startedAt: "x" }, []).customerNotifiedStale, false);
  // told before the dates were saved: read as current
  const legacy = notifiedState({ ...base, startDate: "2027-01-05", customerNotifiedFor: null }, []);
  assert.equal(legacy.customerNotifiedAt, "2026-12-11T15:00:00.000Z");
  assert.equal(legacy.customerNotifiedStale, false);
  // never told
  assert.deepEqual(notifiedState({ ...base, customerNotifiedAt: null }, []), {
    customerNotifiedAt: null,
    customerNotifiedStale: false,
    customerNotifiedFor: null,
  });
  // one-day visit with no end date
  assert.deepEqual(visitPlan({ crewId: "c1", startDate: "2026-12-20", endDate: null }, []), { start: "2026-12-20", end: "2026-12-20", crews: ["c1"] });
});

test("bot marking told goes stale when the visit moves; Confirm marks visits told", async () => {
  const { db } = await import("./db.js");
  const { setCustomerNotified } = await import("./visitNotes.js");
  const svc = await import("./scheduleService.js");
  const crew = svc.listCrews().find((c) => c.kind === "inhouse");

  db.prepare(
    `INSERT INTO leads (id, name, address, stage, createdAt, startDate, scheduleLocked, archived)
     VALUES ('lay', 'Layton Paint', '1 Elm, Layton', 'won', '2026-06-01T00:00:00.000Z', NULL, 0, 0)`
  ).run();
  db.prepare(
    `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
     VALUES ('lay-paint', 'lay', '["paint"]', ?, 1, 1, '2026-12-20', '2026-12-21', 1, 2, NULL, NULL, '2026-06-01T00:00:00.000Z')`
  ).run(crew.id);

  // the bot tells the customer: no lock change, no stage change
  const told = setCustomerNotified("lay-paint", "2026-12-11T15:30:00.000Z");
  assert.equal(told.customerNotifiedAt, "2026-12-11T15:30:00.000Z");
  assert.equal(told.customerNotifiedStale, false);
  assert.equal(db.prepare(`SELECT stage FROM leads WHERE id = 'lay'`).get().stage, "won");

  // the office moves the visit two days later
  db.prepare(`UPDATE job_pieces SET startDate = '2026-12-22', endDate = '2026-12-23' WHERE id = 'lay-paint'`).run();
  let [summary] = svc.pieceSummaries("lay");
  assert.equal(summary.customerNotifiedAt, null);
  assert.equal(summary.customerNotifiedStale, true);
  assert.deepEqual(summary.customerNotifiedFor, { start: "2026-12-20", end: "2026-12-21" });

  // Confirm in the office: told again, for the dates the visit has now
  svc.confirmLead("lay");
  [summary] = svc.pieceSummaries("lay");
  assert.ok(summary.customerNotifiedAt);
  assert.equal(summary.customerNotifiedStale, false);
  assert.deepEqual(summary.customerNotifiedFor, { start: summary.startDate, end: summary.endDate || summary.startDate });
});
