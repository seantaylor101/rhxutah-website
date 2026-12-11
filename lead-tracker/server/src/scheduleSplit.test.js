import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import Database from "better-sqlite3";

// An older database: visits exist, the parts table does not. The migration
// must add the table and leave every visit's crew and dates alone.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-split-"));
const dbPath = path.join(dir, "leads.db");
process.env.DB_PATH = dbPath;
process.env.BOT_API_KEY = "b".repeat(40);
process.env.SESSION_SECRET = "test-session-secret-not-real";

{
  const old = new Database(dbPath);
  old.exec(`
    CREATE TABLE job_pieces (
      id TEXT PRIMARY KEY,
      leadId TEXT NOT NULL,
      types TEXT NOT NULL DEFAULT '[]',
      crewId TEXT,
      crewLocked INTEGER NOT NULL DEFAULT 0,
      queuePos REAL,
      startDate TEXT,
      endDate TEXT,
      locked INTEGER NOT NULL DEFAULT 0,
      days REAL,
      startedAt TEXT,
      doneAt TEXT,
      createdAt TEXT NOT NULL
    );
  `);
  old.prepare(
    `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
     VALUES ('keep-me', 'lead-old', '["gutters"]', 'crew-dave', 1, 1, '2026-12-28', '2026-12-28', 1, 1, NULL, NULL, '2026-12-01T00:00:00.000Z')`
  ).run();
  old.close();
}

function pieceRow(db, id) {
  return db.prepare(`SELECT id, crewId, crewLocked, startDate, endDate, locked FROM job_pieces WHERE id = ?`).get(id);
}

test("split visit, sub lane, and a visit PATCH that does not move other jobs", async () => {
  const { db } = await import("./db.js");
  const kept = pieceRow(db, "keep-me");
  assert.equal(kept.crewId, "crew-dave");
  assert.equal(kept.crewLocked, 1);
  assert.equal(kept.startDate, "2026-12-28");
  assert.equal(kept.endDate, "2026-12-28");
  assert.equal(kept.locked, 1);
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM piece_parts`).get().n, 0);
  assert.ok(db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'piece_parts'`).get());

  const svc = await import("./scheduleService.js");
  const erick = svc.createCrew(svc.cleanCrewInput({ name: "Erick Funn", kind: "sub", trades: ["roof"], workDays: [1, 2, 3, 4, 5] }).value);
  const fredy = svc.createCrew(
    svc.cleanCrewInput({ name: "Fredy", kind: "sub", trades: ["sidingFull", "soffitFascia"], workDays: [1, 2, 3, 4, 5] }).value
  );
  const dave = svc.createCrew(svc.cleanCrewInput({ name: "Dave & Taylor", kind: "inhouse", trades: ["gutters"], workDays: [1, 2, 3, 4, 5] }).value);

  const addLead = db.prepare(
    `INSERT INTO leads (id, name, job, stage, createdAt, startDate, scheduleLocked, archived) VALUES (?, ?, ?, 'scheduled', '2026-12-01T00:00:00.000Z', ?, ?, 0)`
  );
  addLead.run("kauer", "Kauer", "Roof siding soffit", "2026-12-28", 1);
  addLead.run("schuelke", "Schuelke", "Gutters", "2026-12-28", 1);
  addLead.run("neighbor", "Neighbor", "Exterior paint", "2026-12-15", 0);

  const addPiece = db.prepare(
    `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
     VALUES (@id, @leadId, @types, @crewId, @crewLocked, @queuePos, @startDate, @endDate, @locked, @days, NULL, NULL, '2026-12-01T00:00:00.000Z')`
  );
  addPiece.run({
    id: "kauer-work",
    leadId: "kauer",
    types: '["roof","sidingFull","soffitFascia"]',
    crewId: dave,
    crewLocked: 0,
    queuePos: 1,
    startDate: "2026-12-28",
    endDate: "2026-12-29",
    locked: 1,
    days: 2,
  });
  addPiece.run({
    id: "schuelke-gutters",
    leadId: "schuelke",
    types: '["gutters"]',
    crewId: dave,
    crewLocked: 0,
    queuePos: 2,
    startDate: "2026-12-28",
    endDate: "2026-12-28",
    locked: 1,
    days: 1,
  });
  // unlocked, with a date already stored. A scheduler rerun would move this
  // off Dec 15 toward the earliest open day. A visit PATCH must not.
  addPiece.run({
    id: "neighbor-paint",
    leadId: "neighbor",
    types: '["paint"]',
    crewId: "crew-inhouse",
    crewLocked: 0,
    queuePos: 3,
    startDate: "2026-12-15",
    endDate: "2026-12-16",
    locked: 0,
    days: 2,
  });

  const app = express();
  app.use(express.json());
  const routes = (await import("./routes/schedule.js")).default;
  app.use("/api/schedule", routes);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const port = server.address().port;
    const res = await fetch(`http://127.0.0.1:${port}/api/schedule/pieces/kauer-work`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.BOT_API_KEY}`,
      },
      body: JSON.stringify({
        startDate: "2026-12-28",
        crewId: erick,
        parts: [
          { trade: "roof", crewId: erick },
          { types: ["sidingFull", "soffitFascia"], crewId: fredy },
        ],
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    const jobs = body.jobs.filter((j) => j.pieceId === "kauer-work");
    assert.equal(jobs.length, 2);
    assert.deepEqual(jobs.map((j) => j.crewId).sort(), [erick, fredy].sort());
    assert.ok(jobs.every((j) => j.parts.length === 2));
    assert.equal(jobs.find((j) => j.crewId === erick).label, "Roof");
    assert.equal(jobs.find((j) => j.crewId === fredy).label, "Siding + Soffit & fascia");
    assert.equal(body.jobs.find((j) => j.pieceId === "schuelke-gutters").start, "2026-12-28");
    assert.equal(body.jobs.find((j) => j.pieceId === "schuelke-gutters").conflictWith || null, null);
    assert.equal(body.jobs.find((j) => j.pieceId === "neighbor-paint").start, "2026-12-15");
    assert.ok(!body.jobs.some((j) => j.pieceId === "kauer-work" && j.crewId === dave));

    // the write did not rerun the scheduler
    assert.deepEqual(pieceRow(db, "neighbor-paint"), {
      id: "neighbor-paint",
      crewId: "crew-inhouse",
      crewLocked: 0,
      startDate: "2026-12-15",
      endDate: "2026-12-16",
      locked: 0,
    });
    assert.equal(pieceRow(db, "schuelke-gutters").startDate, "2026-12-28");
    assert.equal(pieceRow(db, "schuelke-gutters").endDate, "2026-12-28");
    assert.equal(pieceRow(db, "schuelke-gutters").crewId, dave);
    const kauer = pieceRow(db, "kauer-work");
    assert.equal(kauer.startDate, "2026-12-28");
    assert.equal(kauer.crewId, erick);
    assert.equal(kauer.crewLocked, 1);
    assert.equal(kauer.locked, 1);

    const parts = db.prepare(`SELECT types, crewId FROM piece_parts WHERE pieceId = 'kauer-work' ORDER BY sortOrder`).all();
    assert.deepEqual(
      parts.map((p) => ({ types: JSON.parse(p.types), crewId: p.crewId })),
      [
        { types: ["roof"], crewId: erick },
        { types: ["sidingFull", "soffitFascia"], crewId: fredy },
      ]
    );

    // a later layout keeps the explicit date and crew, and the locked
    // Schuelke visit keeps its crew and its Dec 28 date. Kauer's trades
    // stay on the subs, so Schuelke is not an overlap on Dave & Taylor.
    const laid = svc.rescheduleAll(new Date("2026-12-10T15:00:00Z"));
    assert.equal(pieceRow(db, "kauer-work").startDate, "2026-12-28");
    assert.equal(pieceRow(db, "kauer-work").crewId, erick);
    assert.equal(pieceRow(db, "schuelke-gutters").startDate, "2026-12-28");
    assert.equal(pieceRow(db, "schuelke-gutters").endDate, "2026-12-28");
    assert.equal(pieceRow(db, "schuelke-gutters").crewId, dave);
    assert.equal(laid.slots["schuelke-gutters"].conflictWith, null);
    assert.ok(!laid.lanes[dave].order.includes("kauer-work"));
    assert.ok(laid.lanes[erick].order.includes("kauer-work"));
    assert.ok(laid.lanes[fredy].order.includes("kauer-work"));
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM piece_parts WHERE pieceId = 'kauer-work'`).get().n, 2);

    // the pre-existing visit is untouched by the migration and by both runs
    assert.deepEqual(pieceRow(db, "keep-me"), kept);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
