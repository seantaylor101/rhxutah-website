import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";

// GET /api/clock/status must report clock-in/out, the visit, and on-my-way
// events, and write nothing. Same bar as scheduleSnapshot.test.js: a paid
// lead is not archived, stored visit dates stay put, and rescheduleAll is
// what actually writes.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-clock-"));
process.env.DB_PATH = path.join(dir, "leads.db");
process.env.BOT_API_KEY = "c".repeat(40);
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

describe("clock status", { concurrency: 1 }, () => {
  let db;
  let svc;
  let server;
  let base;
  let signSession;
  let COOKIE_NAME;

  before(async () => {
    db = (await import("./db.js")).db;
    ({ signSession, COOKIE_NAME } = await import("./auth.js"));
    svc = await import("./scheduleService.js");
    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use("/api/clock", (await import("./routes/clock.js")).default);
    app.use("/api/timeclock", (await import("./routes/timeclock.js")).default);
    server = await new Promise((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  test("GET /api/clock/status returns clock, job, and on-my-way and writes nothing", async () => {
    const empCols = new Set(db.prepare(`PRAGMA table_info(employees)`).all().map((c) => c.name));
    const entryCols = new Set(db.prepare(`PRAGMA table_info(time_entries)`).all().map((c) => c.name));
    assert.ok(empCols.has("crewId"));
    assert.ok(entryCols.has("pieceId"));
    assert.ok(entryCols.has("leadId"));
    assert.ok(entryCols.has("clockIn"));
    assert.ok(db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'on_my_way_events'`).get());

    db.prepare(`UPDATE crews SET name = 'Dave & Taylor', kind = 'inhouse' WHERE id = 'crew-inhouse'`).run();
    db.prepare(
      `INSERT INTO crews (id, name, kind, workDays, trades, offDays, sortOrder, createdAt)
       VALUES ('paint-sub', 'Paint Sub', 'sub', '[1,2,3,4,5]', '["paint"]', '[]', 1, '2026-06-01T00:00:00.000Z')`
    ).run();
    db.prepare(
      `INSERT INTO employees (id, name, passcodeHash, hourlyRate, active, createdAt, crewId)
       VALUES ('dave', 'Dave Poer', 'x', 25, 1, '2026-06-01T00:00:00.000Z', 'crew-inhouse')`
    ).run();
    // No crew pinned. With one in-house crew he still belongs to Dave & Taylor.
    db.prepare(
      `INSERT INTO employees (id, name, passcodeHash, hourlyRate, active, createdAt)
       VALUES ('taylor', 'Taylor Midgley', 'x', 25, 1, '2026-06-01T00:00:00.000Z')`
    ).run();

    db.prepare(
      `INSERT INTO leads (id, name, job, phone, address, stage, createdAt, startDate, scheduleLocked, archived, queuePos)
       VALUES ('ada', 'Ada Chen', 'Gutters', '8015550100', '123 Ridge Rd', 'scheduled', '2026-06-01T00:00:00.000Z', '2026-12-11', 1, 0, 1)`
    ).run();
    db.prepare(
      `INSERT INTO leads (id, name, stage, createdAt, paidAt, archived)
       VALUES ('old-paid', 'Old Paid', 'paid', '2020-01-01T00:00:00.000Z', '2020-01-15T00:00:00.000Z', 0)`
    ).run();
    db.prepare(
      `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
       VALUES ('ada-gutters', 'ada', '["gutters"]', 'crew-inhouse', 1, 1, '2026-12-11', '2026-12-11', 1, 1, NULL, NULL, '2026-06-01T00:00:00.000Z')`
    ).run();
    // Unlocked, stored later than the crew's next open day. A reschedule
    // would pull it forward. This endpoint must leave it.
    db.prepare(
      `INSERT INTO leads (id, name, job, phone, address, stage, createdAt, startDate, scheduleLocked, archived, queuePos)
       VALUES ('neighbor', 'Neighbor', 'Paint', '8015550199', '9 Oak St', 'won', '2026-12-01T00:00:00.000Z', '2026-12-28', 0, 0, 2)`
    ).run();
    db.prepare(
      `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
       VALUES ('neighbor-paint', 'neighbor', '["paint"]', 'crew-inhouse', 0, 2, '2026-12-28', '2026-12-28', 0, 1, NULL, NULL, '2026-06-01T00:00:00.000Z')`
    ).run();

    db.prepare(
      `INSERT INTO time_entries (id, employeeId, clockIn, clockOut, source, status, note, createdAt, pieceId, leadId)
       VALUES ('dave-shift', 'dave', '2026-12-11T15:00:00.000Z', '2026-12-11T23:00:00.000Z', 'app', 'approved', '', '2026-12-11T15:00:00.000Z', 'ada-gutters', 'ada')`
    ).run();
    // A finished shift from the day before, inserted the old way (no visit
    // columns). It must not show up on the 11th.
    db.prepare(
      `INSERT INTO time_entries (id, employeeId, clockIn, clockOut, source, status, note, createdAt)
       VALUES ('taylor-old', 'taylor', '2026-12-10T15:00:00.000Z', '2026-12-10T23:00:00.000Z', 'app', 'approved', '', '2026-12-10T15:00:00.000Z')`
    ).run();
    db.prepare(
      `INSERT INTO on_my_way_events (id, employeeId, crewId, pieceId, leadId, day, createdAt)
       VALUES ('way-1', 'taylor', 'crew-inhouse', 'ada-gutters', 'ada', '2026-12-11', '2026-12-11T14:40:00.000Z')`
    ).run();

    const writes = watchWrites(db);
    const beforeChanges = changes(db);
    const before = tableDump(db);
    assert.equal(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get(), undefined);

    const headers = { Authorization: `Bearer ${process.env.BOT_API_KEY}` };
    const url = `${base}/api/clock/status?date=2026-12-11`;

    assert.equal((await fetch(url)).status, 401);
    assert.equal((await fetch(url, { headers: { Authorization: "Bearer not-the-key" } })).status, 401);
    const badDate = await fetch(`${base}/api/clock/status?date=2026-13-40`, { headers });
    assert.equal(badDate.status, 400);
    // the right key on a write it may not do: 403, not a "bad key" 401
    const posted = await fetch(url, { method: "POST", headers, body: "{}" });
    assert.equal(posted.status, 403);
    const postedOther = await fetch(`${base}/api/clock/on-my-way`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ pieceId: "ada-gutters" }),
    });
    assert.equal(postedOther.status, 403);

    const res = await fetch(url, { headers });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.date, "2026-12-11");
    assert.equal(JSON.stringify(body).includes("hourlyRate"), false);
    assert.equal(JSON.stringify(body).includes("passcode"), false);

    const crew = body.crews.find((c) => c.id === "crew-inhouse");
    assert.equal(crew.name, "Dave & Taylor");
    assert.equal(crew.kind, "inhouse");
    assert.deepEqual(crew.users.map((u) => u.name), ["Dave Poer", "Taylor Midgley"]);
    const paint = body.crews.find((c) => c.id === "paint-sub");
    assert.equal(paint.name, "Paint Sub");
    assert.deepEqual(paint.users, []);

    const dave = crew.users[0];
    assert.deepEqual(Object.keys(dave).sort(), ["entries", "id", "name", "onMyWay"]);
    assert.deepEqual(dave.onMyWay, []);
    assert.equal(dave.entries.length, 1);
    const shift = dave.entries[0];
    assert.equal(shift.clockIn, "2026-12-11T15:00:00.000Z");
    assert.equal(shift.clockOut, "2026-12-11T23:00:00.000Z");
    assert.equal(shift.status, "approved");
    assert.equal(shift.pieceId, "ada-gutters");
    assert.equal(shift.leadId, "ada");
    assert.equal(shift.job.name, "Ada Chen");
    assert.equal(shift.job.address, "123 Ridge Rd");
    assert.equal(shift.job.label, "Gutters");
    assert.equal(shift.job.start, "2026-12-11");
    assert.equal(shift.job.end, "2026-12-11");
    assert.equal(shift.job.pieceId, "ada-gutters");
    assert.equal(shift.job.leadId, "ada");

    const taylor = crew.users[1];
    assert.deepEqual(taylor.entries, []);
    assert.equal(taylor.onMyWay.length, 1);
    assert.equal(taylor.onMyWay[0].id, "way-1");
    assert.equal(taylor.onMyWay[0].at, "2026-12-11T14:40:00.000Z");
    assert.equal(taylor.onMyWay[0].pieceId, "ada-gutters");
    assert.equal(taylor.onMyWay[0].leadId, "ada");
    assert.equal(taylor.onMyWay[0].job.name, "Ada Chen");
    assert.equal(taylor.onMyWay[0].job.address, "123 Ridge Rd");

    assert.equal(changes(db), beforeChanges);
    assert.deepEqual(writes, []);
    assert.deepEqual(tableDump(db), before);
    assert.equal(db.prepare(`SELECT startDate, endDate, locked FROM job_pieces WHERE id = 'neighbor-paint'`).get().startDate, "2026-12-28");
    assert.equal(db.prepare(`SELECT startDate FROM job_pieces WHERE id = 'ada-gutters'`).get().startDate, "2026-12-11");
    assert.equal(db.prepare(`SELECT archived FROM leads WHERE id = 'old-paid'`).get().archived, 0);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM on_my_way_events`).get().n, 1);
    assert.equal(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get(), undefined);

    svc.rescheduleAll(new Date("2026-12-11T15:00:00Z"));
    assert.ok(writes.length > 0);
    assert.ok(changes(db) > beforeChanges);
    assert.ok(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get());
    assert.notDeepEqual(tableDump(db), before);
  });

  test("on my way is one tap per visit per day, and clock-in stores the visit", async () => {
    const { createEmployee } = await import("./employees.js");
    const { localDateKey } = await import("./businessTime.js");
    const today = localDateKey();
    const emp = createEmployee({ name: "Dave Poer", passcode: "dave1234", hourlyRate: 20, crewId: "crew-inhouse" });
    const sub = createEmployee({ name: "Paint Hand", passcode: "paint1234", hourlyRate: 20, crewId: "paint-sub" });
    db.prepare(
      `INSERT INTO leads (id, name, address, stage, createdAt, archived) VALUES ('today-lead', 'Ada Chen', '123 Ridge Rd', 'scheduled', '2026-06-01T00:00:00.000Z', 0)`
    ).run();
    db.prepare(
      `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
       VALUES ('today-job', 'today-lead', '["gutters"]', 'crew-inhouse', 1, 9, ?, ?, 1, 1, NULL, NULL, '2026-06-01T00:00:00.000Z')`
    ).run(today, today);

    const cookie = `${COOKIE_NAME}=${signSession("employee", { eid: emp.id })}`;
    const postWay = (pieceId, extra = {}) =>
      fetch(`${base}/api/timeclock/on-my-way`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookie, ...extra.headers },
        body: JSON.stringify({ pieceId }),
      });

    const first = await postWay("today-job");
    assert.equal(first.status, 200);
    const firstBody = await first.json();
    assert.equal(firstBody.onMyWay.length, 1);
    assert.equal(firstBody.onMyWay[0].pieceId, "today-job");
    assert.equal(firstBody.onMyWay[0].leadId, "today-lead");
    assert.equal(firstBody.crew.kind, "inhouse");
    const todayVisit = firstBody.visits.find((v) => v.pieceId === "today-job");
    assert.equal(todayVisit.address, "123 Ridge Rd");
    assert.equal(todayVisit.today, true);
    assert.equal(firstBody.visits.find((v) => v.pieceId === firstBody.defaultPieceId).today, true);

    const second = await postWay("today-job");
    assert.equal(second.status, 200);
    const secondBody = await second.json();
    assert.equal(secondBody.onMyWay.length, 1);
    assert.equal(secondBody.onMyWay[0].id, firstBody.onMyWay[0].id);
    assert.equal(secondBody.onMyWay[0].at, firstBody.onMyWay[0].at);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM on_my_way_events WHERE employeeId = ?`).get(emp.id).n, 1);

    const missing = await postWay("no-such-job");
    assert.equal(missing.status, 400);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM on_my_way_events WHERE employeeId = ?`).get(emp.id).n, 1);

    const bot = await fetch(`${base}/api/timeclock/on-my-way`, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.BOT_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ pieceId: "today-job" }),
    });
    assert.equal(bot.status, 401);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM on_my_way_events WHERE pieceId = 'today-job'`).get().n, 1);

    const subCookie = `${COOKIE_NAME}=${signSession("employee", { eid: sub.id })}`;
    const subWay = await fetch(`${base}/api/timeclock/on-my-way`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: subCookie },
      body: JSON.stringify({ pieceId: "today-job" }),
    });
    assert.equal(subWay.status, 403);
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM on_my_way_events WHERE employeeId = ?`).get(sub.id).n, 0);

    const clocked = await fetch(`${base}/api/timeclock/clock-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ pieceId: "today-job" }),
    });
    assert.equal(clocked.status, 200);
    const clockBody = await clocked.json();
    assert.equal(clockBody.open.pieceId, "today-job");
    assert.equal(clockBody.open.leadId, "today-lead");
    assert.equal(clockBody.open.job.name, "Ada Chen");
    assert.equal(clockBody.open.job.address, "123 Ridge Rd");
    const row = db.prepare(`SELECT pieceId, leadId, clockOut FROM time_entries WHERE employeeId = ? AND status = 'approved' AND clockOut IS NULL`).get(emp.id);
    assert.equal(row.pieceId, "today-job");
    assert.equal(row.leadId, "today-lead");

    const subClock = await fetch(`${base}/api/timeclock/clock-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: subCookie },
      body: JSON.stringify({ pieceId: "today-job" }),
    });
    assert.equal(subClock.status, 400);
    const subPlain = await fetch(`${base}/api/timeclock/clock-in`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: subCookie },
      body: JSON.stringify({}),
    });
    assert.equal(subPlain.status, 200);
    const subRow = db.prepare(`SELECT pieceId, leadId FROM time_entries WHERE employeeId = ? AND clockOut IS NULL`).get(sub.id);
    assert.equal(subRow.pieceId, null);
    assert.equal(subRow.leadId, null);

    const status = await fetch(`${base}/api/clock/status?date=${today}`, {
      headers: { Authorization: `Bearer ${process.env.BOT_API_KEY}` },
    });
    assert.equal(status.status, 200);
    const statusBody = await status.json();
    const crew = statusBody.crews.find((c) => c.id === "crew-inhouse");
    const dave = crew.users.find((u) => u.id === emp.id);
    assert.ok(dave.entries.some((e) => e.pieceId === "today-job" && e.clockOut === null));
    assert.ok(dave.onMyWay.some((e) => e.pieceId === "today-job" && e.leadId === "today-lead"));
    const hand = statusBody.crews.find((c) => c.id === "paint-sub").users.find((u) => u.id === sub.id);
    assert.equal(hand.onMyWay.length, 0);
    assert.ok(hand.entries.some((e) => e.pieceId === null));

    // A visit split by trade: the in-house crew sees only its part, and can
    // clock to that piece. The sub does not see the gutters part as theirs
    // when the piece itself was handed to the sub.
    db.prepare(
      `INSERT INTO leads (id, name, address, stage, createdAt, archived) VALUES ('split-lead', 'Bea Ortiz', '9 Oak St', 'scheduled', '2026-06-01T00:00:00.000Z', 0)`
    ).run();
    db.prepare(
      `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
       VALUES ('split-piece', 'split-lead', '["gutters","roof"]', 'paint-sub', 1, 10, ?, ?, 1, 1, NULL, NULL, '2026-06-01T00:00:00.000Z')`
    ).run(today, today);
    db.prepare(
      `INSERT INTO piece_parts (id, pieceId, types, crewId, sortOrder, createdAt) VALUES ('part-g', 'split-piece', '["gutters"]', 'crew-inhouse', 0, '2026-06-01T00:00:00.000Z')`
    ).run();
    db.prepare(
      `INSERT INTO piece_parts (id, pieceId, types, crewId, sortOrder, createdAt) VALUES ('part-r', 'split-piece', '["roof"]', 'paint-sub', 1, '2026-06-01T00:00:00.000Z')`
    ).run();
    const daveStatus = await fetch(`${base}/api/timeclock/status`, { headers: { Cookie: cookie } });
    assert.equal(daveStatus.status, 200);
    const daveBody = await daveStatus.json();
    const split = daveBody.visits.find((v) => v.pieceId === "split-piece");
    assert.ok(split);
    assert.equal(split.label, "Gutters");
    assert.equal(split.today, true);
    assert.equal(split.address, "9 Oak St");
    const subStatus = await fetch(`${base}/api/timeclock/status`, { headers: { Cookie: subCookie } });
    const subBody = await subStatus.json();
    const subSplit = subBody.visits.find((v) => v.pieceId === "split-piece");
    assert.ok(subSplit);
    assert.equal(subSplit.label, "Roof");
    assert.equal(subBody.crew.kind, "sub");
  });
});
