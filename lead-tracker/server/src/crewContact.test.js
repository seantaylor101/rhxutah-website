import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { cleanPhone, cleanEmail } from "./contactInfo.js";
import { validatePayeeInput } from "./payeeTracking.js";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-test-"));
process.env.DB_PATH = path.join(dir, "leads.db");
process.env.BOT_API_KEY = "t".repeat(40);
process.env.SESSION_SECRET = "test-session-secret-not-real";

test("phone / email validation", () => {
  assert.deepEqual(cleanPhone(""), { ok: true, value: "" });
  assert.deepEqual(cleanPhone(" (801) 555-0123 "), { ok: true, value: "(801) 555-0123" });
  assert.equal(cleanPhone("12345").ok, false);
  assert.equal(cleanPhone("call me maybe 8015550123").ok, false);
  assert.deepEqual(cleanEmail(""), { ok: true, value: "" });
  assert.equal(cleanEmail("mike@example.com").ok, true);
  assert.equal(cleanEmail("nope").ok, false);
});

test("payee contact info is optional and never wiped by an edit that omits it", () => {
  const base = { name: "Luis", role: "sub", agreedAmount: 1000 };
  assert.equal("phone" in validatePayeeInput(base).value, false);
  assert.equal(validatePayeeInput({ ...base, phone: "801-555-0123" }).value.phone, "801-555-0123");
  assert.equal(validatePayeeInput({ ...base, phone: "12" }).ok, false);
});

test("migration adds crew phone/email to an existing database, and is safe to repeat", async () => {
  // an older database: crews table without the new columns, with a crew in it
  const old = new Database(process.env.DB_PATH);
  old.exec(`CREATE TABLE crews (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'inhouse', workDays TEXT NOT NULL DEFAULT '[1,2,3,4,5]', trades TEXT NOT NULL DEFAULT '[]', offDays TEXT NOT NULL DEFAULT '[]', sortOrder INTEGER NOT NULL DEFAULT 0, createdAt TEXT NOT NULL)`);
  old.prepare(`INSERT INTO crews (id, name, kind, createdAt) VALUES ('c1', 'Old Crew', 'sub', '2026-01-01')`).run();
  old.close();

  const { db } = await import("./db.js");
  const cols = db.prepare(`PRAGMA table_info(crews)`).all().map((c) => c.name);
  assert.ok(cols.includes("phone") && cols.includes("email"));

  const svc = await import("./scheduleService.js");
  const existing = svc.listCrews().find((c) => c.id === "c1");
  assert.equal(existing.name, "Old Crew");
  assert.equal(existing.phone, "");
  assert.equal(existing.email, "");

  const input = svc.cleanCrewInput({ name: "Mike's Gutters", kind: "sub", phone: "(801) 555-0199", email: "mike@example.com" });
  assert.ok(input.ok);
  const id = svc.createCrew(input.value);
  const made = svc.listCrews().find((c) => c.id === id);
  assert.equal(made.phone, "(801) 555-0199");
  assert.equal(made.email, "mike@example.com");

  // editing without phone leaves it alone; sending blank clears it; bad value is rejected
  const row = db.prepare(`SELECT * FROM crews WHERE id = ?`).get(id);
  assert.equal("phone" in svc.cleanCrewInput({ name: "Mike's Gutters 2" }, row).value, false);
  assert.equal(svc.cleanCrewInput({ phone: "" }, row).value.phone, "");
  assert.equal(svc.cleanCrewInput({ phone: "abc" }, row).ok, false);

  // running the migration again (a second server start) changes nothing
  const before = JSON.stringify(db.prepare(`SELECT * FROM crews ORDER BY id`).all());
  const again = await import("./db.js?again");
  assert.ok(again.db);
  assert.equal(JSON.stringify(db.prepare(`SELECT * FROM crews ORDER BY id`).all()), before);
});

test("requireAuth: bearer works on job routes, not elsewhere; bad/missing falls back to cookie rules", async () => {
  const { requireAuth } = await import("./middleware/requireAuth.js");
  const run = (minRole, req) => {
    const out = { nexted: false, status: null };
    const res = { status(c) { out.status = c; return this; }, json() { return this; } };
    requireAuth(minRole)({ cookies: {}, headers: {}, ...req }, res, () => (out.nexted = true));
    return out;
  };
  const good = { authorization: `Bearer ${process.env.BOT_API_KEY}` };
  assert.equal(run("owner", { baseUrl: "/api/schedule", headers: good }).nexted, true);
  assert.equal(run("owner", { baseUrl: "/api/leads", headers: good }).nexted, true);
  assert.equal(run("owner", { baseUrl: "/api/payroll", headers: good }).status, 401);
  assert.equal(run("employee", { baseUrl: "/api/timeclock", headers: good }).status, 401);
  assert.equal(run("owner", { baseUrl: "/api/schedule", headers: { authorization: "Bearer wrong" } }).status, 401);
  assert.equal(run("owner", { baseUrl: "/api/schedule" }).status, 401);

  const req = { cookies: {}, baseUrl: "/api/schedule", headers: good };
  requireAuth("owner")(req, { status() { return this; }, json() {} }, () => {});
  assert.equal(req.role, "owner");
});
