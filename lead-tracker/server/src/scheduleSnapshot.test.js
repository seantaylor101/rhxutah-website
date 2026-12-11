import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";

// GET /api/schedule/snapshot must show stored dates and write nothing.
// GET /api/schedule calls rescheduleAll(), which saves computed dates, so
// the dispatch bot is not allowed to use it.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-snapshot-"));
const dbPath = path.join(dir, "leads.db");
process.env.DB_PATH = dbPath;
process.env.BOT_API_KEY = "s".repeat(40);
process.env.SESSION_SECRET = "test-session-secret-not-real";

const WRITE_SQL = /^\s*(insert|update|delete|replace|create|drop|alter)\b/i;

function watchWrites(database) {
  const writes = [];
  const origPrepare = database.prepare.bind(database);
  database.prepare = (sql) => {
    const stmt = origPrepare(sql);
    const text = String(sql);
    if (!WRITE_SQL.test(text)) return stmt;
    const origRun = stmt.run.bind(stmt);
    stmt.run = (...args) => {
      writes.push(text.replace(/\s+/g, " ").trim());
      return origRun(...args);
    };
    return stmt;
  };
  const origExec = database.exec.bind(database);
  database.exec = (sql) => {
    const text = String(sql);
    if (WRITE_SQL.test(text)) writes.push(text.replace(/\s+/g, " ").trim());
    return origExec(sql);
  };
  return writes;
}

function tableDump(database) {
  const names = database
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`)
    .pluck()
    .all();
  const dump = {};
  for (const name of names) dump[name] = database.prepare(`SELECT * FROM "${name}"`).all();
  return dump;
}

function changes(database) {
  return database.prepare(`SELECT total_changes() AS n`).get().n;
}

test("GET /api/schedule/snapshot returns stored dates and writes nothing", async () => {
  const { db } = await import("./db.js");
  const svc = await import("./scheduleService.js");

  db.prepare(
    `UPDATE crews SET name = 'My Crew', workDays = '[1,2,3,4,5]', offDays = '["2026-12-25"]' WHERE id = 'crew-inhouse'`
  ).run();
  const paint = svc.createCrew(
    svc.cleanCrewInput({ name: "Paint Sub", kind: "sub", trades: ["paint"], workDays: [1, 2, 3, 4, 5] }).value
  );

  db.prepare(
    `INSERT INTO leads (id, name, job, phone, address, stage, createdAt, startDate, scheduleLocked, archived, queuePos)
     VALUES (@id, @name, @job, @phone, @address, @stage, @createdAt, @startDate, @scheduleLocked, 0, @queuePos)`
  ).run({
    id: "ada",
    name: "Ada Chen",
    job: "Gutters and paint",
    phone: "8015550100",
    address: "123 Ridge Rd",
    stage: "scheduled",
    createdAt: "2026-06-01T00:00:00.000Z",
    startDate: "2026-12-28",
    scheduleLocked: 0,
    queuePos: 1,
  });
  db.prepare(
    `INSERT INTO leads (id, name, job, phone, address, stage, createdAt, startDate, scheduleLocked, archived, queuePos)
     VALUES ('bea', 'Bea Ortiz', 'Gutters', '8015550199', '9 Oak St', 'won', '2026-12-01T00:00:00.000Z', NULL, 0, 0, 2)`
  ).run();
  // A paid lead from a past month. GET /api/leads would archive it. This
  // endpoint must leave it alone.
  db.prepare(
    `INSERT INTO leads (id, name, stage, createdAt, paidAt, archived)
     VALUES ('old-paid', 'Old Paid', 'paid', '2020-01-01T00:00:00.000Z', '2020-01-15T00:00:00.000Z', 0)`
  ).run();

  const addPiece = db.prepare(
    `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
     VALUES (@id, @leadId, @types, @crewId, 0, @queuePos, @startDate, @endDate, @locked, @days, NULL, NULL, '2026-06-01T00:00:00.000Z')`
  );
  // Unlocked, with a stored day later than the crew's next open day. A
  // reschedule would pull it forward. The snapshot must keep this day.
  addPiece.run({
    id: "ada-gutters",
    leadId: "ada",
    types: '["gutters"]',
    crewId: "crew-inhouse",
    queuePos: 1,
    startDate: "2026-12-28",
    endDate: "2026-12-28",
    locked: 0,
    days: 1,
  });
  addPiece.run({
    id: "ada-paint",
    leadId: "ada",
    types: '["paint"]',
    crewId: paint,
    queuePos: 2,
    startDate: "2026-12-28",
    endDate: "2026-12-29",
    locked: 1,
    days: 2,
  });
  db.prepare(`UPDATE leads SET jobDetails = ?, payees = ? WHERE id = 'ada'`).run(
    JSON.stringify({ instructions: "Park on the street. Dog in the yard." }),
    JSON.stringify([
      { id: "erick", name: "Erick Funn", role: "sub", agreedAmount: 100, instructions: "Roof first, then call Sean." },
      { id: "sean", name: "Sean", role: "pm", agreedAmount: 50, instructions: "PM note, not for the crew." },
      { id: "quiet", name: "Quiet Sub", role: "sub", agreedAmount: 10, instructions: "  " },
    ])
  );
  db.prepare(
    `UPDATE job_pieces SET estimatedHours = 1, materialsPickupEnRoute = 1, materialsPickupLocation = 'ABC Supply, Syracuse' WHERE id = 'ada-gutters'`
  ).run();
  db.prepare(`UPDATE job_pieces SET customerNotifiedAt = '2026-12-10T18:00:00.000Z' WHERE id = 'ada-paint'`).run();

  // No stored date. The response may show a computed day; the row must stay empty.
  addPiece.run({
    id: "bea-gutters",
    leadId: "bea",
    types: '["gutters"]',
    crewId: "crew-inhouse",
    queuePos: 3,
    startDate: null,
    endDate: null,
    locked: 0,
    days: 1,
  });

  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  const routes = (await import("./routes/schedule.js")).default;
  app.use("/api/schedule", routes);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const writes = watchWrites(db);
  const beforeChanges = changes(db);
  const before = tableDump(db);
  assert.equal(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get(), undefined);

  try {
    const port = server.address().port;
    const url = `http://127.0.0.1:${port}/api/schedule/snapshot`;
    const headers = { Authorization: `Bearer ${process.env.BOT_API_KEY}` };

    const denied = await fetch(url);
    assert.equal(denied.status, 401);
    const wrong = await fetch(url, { headers: { Authorization: "Bearer not-the-key" } });
    assert.equal(wrong.status, 401);

    const res = await fetch(url, { headers });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.error, undefined);
    assert.match(body.today, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(Array.isArray(body.jobs));
    assert.ok(Array.isArray(body.crews));
    assert.ok(Array.isArray(body.needs));

    const gutters = body.jobs.find((j) => j.pieceId === "ada-gutters");
    assert.ok(gutters);
    assert.equal(gutters.leadId, "ada");
    assert.equal(gutters.name, "Ada Chen");
    assert.equal(gutters.phone, "8015550100");
    assert.equal(gutters.address, "123 Ridge Rd");
    assert.equal(gutters.crewId, "crew-inhouse");
    assert.equal(gutters.start, "2026-12-28");
    assert.equal(gutters.end, "2026-12-28");
    assert.equal(gutters.locked, false);
    assert.equal(gutters.instructions, "Park on the street. Dog in the yard.");
    assert.deepEqual(gutters.subInstructions, [{ id: "erick", name: "Erick Funn", instructions: "Roof first, then call Sean." }]);
    assert.equal(gutters.estimatedHours, 1);
    assert.equal(gutters.materialsPickupEnRoute, true);
    assert.equal(gutters.materialsPickupLocation, "ABC Supply, Syracuse");
    assert.equal(gutters.customerNotifiedAt, null);
    const paintVisit = gutters.siblings.find((s) => s.pieceId === "ada-paint");
    assert.ok(paintVisit);
    assert.equal(paintVisit.crewId, paint);
    assert.equal(paintVisit.start, "2026-12-28");

    const locked = body.jobs.find((j) => j.pieceId === "ada-paint");
    assert.equal(locked.instructions, "Park on the street. Dog in the yard.");
    assert.equal(locked.subInstructions.length, 1);
    assert.equal(locked.subInstructions[0].name, "Erick Funn");
    assert.equal(locked.estimatedHours, null);
    assert.equal(locked.materialsPickupEnRoute, false);
    assert.equal(locked.materialsPickupLocation, "");
    assert.equal(locked.customerNotifiedAt, "2026-12-10T18:00:00.000Z");
    assert.equal(locked.locked, true);
    assert.equal(locked.crewId, paint);
    assert.equal(locked.start, "2026-12-28");
    assert.equal(locked.end, "2026-12-29");
    assert.ok(locked.siblings.some((s) => s.pieceId === "ada-gutters"));

    const open = body.jobs.find((j) => j.pieceId === "bea-gutters");
    assert.ok(open);
    assert.equal(open.leadId, "bea");
    assert.equal(open.name, "Bea Ortiz");
    assert.equal(open.phone, "8015550199");
    assert.equal(open.address, "9 Oak St");
    assert.equal(open.instructions, "");
    assert.deepEqual(open.subInstructions, []);
    assert.equal(open.estimatedHours, null);
    assert.equal(open.materialsPickupEnRoute, false);
    assert.equal(open.customerNotifiedAt, null);
    assert.match(open.start, /^\d{4}-\d{2}-\d{2}$/);

    const crew = body.crews.find((c) => c.id === "crew-inhouse");
    assert.ok(crew);
    assert.equal(crew.name, "My Crew");
    assert.deepEqual(crew.workDays, [1, 2, 3, 4, 5]);
    assert.deepEqual(crew.offDays, ["2026-12-25"]);
    assert.equal(crew.lane.crewId, "crew-inhouse");
    assert.ok(Array.isArray(crew.lane.openDays));
    assert.ok(crew.lane.openDays.length > 0);
    const sub = body.crews.find((c) => c.id === paint);
    assert.equal(sub.name, "Paint Sub");
    assert.ok(Array.isArray(sub.workDays));
    assert.ok(Array.isArray(sub.offDays));
    assert.ok(Array.isArray(sub.lane.openDays));

    assert.equal(changes(db), beforeChanges);
    assert.deepEqual(writes, []);
    assert.deepEqual(tableDump(db), before);
    assert.equal(db.prepare(`SELECT startDate, endDate, locked FROM job_pieces WHERE id = 'ada-gutters'`).get().startDate, "2026-12-28");
    assert.equal(db.prepare(`SELECT startDate FROM job_pieces WHERE id = 'bea-gutters'`).get().startDate, null);
    assert.equal(db.prepare(`SELECT archived FROM leads WHERE id = 'old-paid'`).get().archived, 0);
    assert.equal(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get(), undefined);

    // The same rows are ones rescheduleAll would rewrite. The canary is the
    // first-run lock repair, which that function always inserts.
    svc.rescheduleAll(new Date("2026-12-11T15:00:00Z"));
    assert.ok(writes.length > 0);
    assert.ok(changes(db) > beforeChanges);
    assert.ok(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get());
    assert.notDeepEqual(tableDump(db), before);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
