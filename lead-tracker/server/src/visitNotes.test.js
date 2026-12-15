import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import cookieParser from "cookie-parser";

// Setting "customer told" and the visit notes may write only those columns.
// Stored dates stay put, and the scheduler's first-run repair is not inserted.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-visit-notes-"));
process.env.DB_PATH = path.join(dir, "leads.db");
process.env.BOT_API_KEY = "n".repeat(40);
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
  return writes;
}

test("customer-notified and visit notes write only their own columns", async () => {
  const { db } = await import("./db.js");
  db.prepare(
    `INSERT INTO leads (id, name, address, stage, createdAt, startDate, scheduleLocked, archived)
     VALUES ('syr', 'Syracuse Gutters', '10 Main, Syracuse', 'scheduled', '2026-06-01T00:00:00.000Z', '2026-12-20', 1, 0)`
  ).run();
  db.prepare(
    `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
     VALUES ('syr-gutters', 'syr', '["gutters"]', 'crew-inhouse', 1, 1, '2026-12-20', '2026-12-20', 1, 1, NULL, NULL, '2026-06-01T00:00:00.000Z')`
  ).run();

  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use("/api/schedule", (await import("./routes/schedule.js")).default);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const headers = { Authorization: `Bearer ${process.env.BOT_API_KEY}`, "Content-Type": "application/json" };
  const pieceCols = () => db.prepare(`SELECT * FROM job_pieces WHERE id = 'syr-gutters'`).get();

  try {
    const before = pieceCols();
    assert.equal(before.startDate, "2026-12-20");
    assert.equal(before.customerNotifiedAt, null);
    assert.equal(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get(), undefined);

    const writes = watchWrites(db);
    const denied = await fetch(`${base}/api/schedule/pieces/syr-gutters/customer-notified`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(denied.status, 401);

    const noted = await fetch(`${base}/api/schedule/pieces/syr-gutters/customer-notified`, {
      method: "POST",
      headers,
      body: JSON.stringify({ at: "2026-12-11T15:30:00.000Z" }),
    });
    assert.equal(noted.status, 200);
    const notedBody = await noted.json();
    assert.equal(notedBody.pieceId, "syr-gutters");
    assert.equal(notedBody.leadId, "syr");
    assert.equal(notedBody.customerNotifiedAt, "2026-12-11T15:30:00.000Z");
    assert.deepEqual(writes, ["UPDATE job_pieces SET customerNotifiedAt = ?, customerNotifiedFor = ? WHERE id = ?"]);
    assert.equal(notedBody.customerNotifiedStale, false);
    assert.deepEqual(notedBody.customerNotifiedFor, { start: "2026-12-20", end: "2026-12-20" });

    let row = pieceCols();
    assert.equal(row.customerNotifiedAt, "2026-12-11T15:30:00.000Z");
    assert.equal(row.startDate, before.startDate);
    assert.equal(row.endDate, before.endDate);
    assert.equal(row.locked, before.locked);
    assert.equal(row.crewId, before.crewId);
    assert.equal(row.estimatedHours, null);

    const hours = await fetch(`${base}/api/schedule/pieces/syr-gutters/details`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({
        estimatedHours: 1,
        materialsPickupEnRoute: true,
        materialsPickupLocation: "ABC Supply, Syracuse",
      }),
    });
    assert.equal(hours.status, 200);
    const hoursBody = await hours.json();
    assert.equal(hoursBody.estimatedHours, 1);
    assert.equal(hoursBody.materialsPickupEnRoute, true);
    assert.equal(hoursBody.materialsPickupLocation, "ABC Supply, Syracuse");
    assert.equal(hoursBody.customerNotifiedAt, "2026-12-11T15:30:00.000Z");
    assert.ok(writes.every((sql) => !/startDate|endDate|locked|crewId/i.test(sql)));
    assert.equal(writes.length, 2);

    row = pieceCols();
    assert.equal(row.startDate, "2026-12-20");
    assert.equal(row.endDate, "2026-12-20");
    assert.equal(row.locked, 1);
    assert.equal(row.estimatedHours, 1);
    assert.equal(row.materialsPickupEnRoute, 1);
    assert.equal(row.materialsPickupLocation, "ABC Supply, Syracuse");
    assert.equal(db.prepare(`SELECT startDate FROM leads WHERE id = 'syr'`).get().startDate, "2026-12-20");
    assert.equal(db.prepare(`SELECT value FROM settings WHERE key = 'scheduleLockRepair'`).get(), undefined);

    const cleared = await fetch(`${base}/api/schedule/pieces/syr-gutters/customer-notified`, {
      method: "POST",
      headers,
      body: JSON.stringify({ at: null }),
    });
    assert.equal(cleared.status, 200);
    assert.equal((await cleared.json()).customerNotifiedAt, null);
    assert.equal(pieceCols().customerNotifiedAt, null);
    assert.equal(pieceCols().estimatedHours, 1);
    assert.equal(pieceCols().startDate, "2026-12-20");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
