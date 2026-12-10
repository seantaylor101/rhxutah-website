import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-office-"));
process.env.DB_PATH = path.join(dir, "leads.db");
process.env.SESSION_SECRET = "test-session-secret-not-real";
process.env.OWNER_PASSCODE = "owner-test-pass";
process.env.VIEWER_PASSCODE = "viewer-test-pass";
process.env.BOT_API_KEY = "b".repeat(40);

function runAuth(requireAuth, cookie, req) {
  const out = { nexted: false, status: null, body: null };
  const res = {
    status(code) {
      out.status = code;
      return this;
    },
    json(body) {
      out.body = body;
      return this;
    },
  };
  requireAuth("viewer")({ cookies: { rhx_session: cookie }, headers: {}, method: "GET", originalUrl: "/api/leads", ...req }, res, () => {
    out.nexted = true;
  });
  return out;
}

test("office can take leads in, and cannot change the schedule", async () => {
  const { createEmployee } = await import("./employees.js");
  const { signSession, COOKIE_NAME } = await import("./auth.js");
  assert.equal(COOKIE_NAME, "rhx_session");
  const { requireAuth, officeMayWrite } = await import("./middleware/requireAuth.js");

  const crew = createEmployee({ name: "Mike", passcode: "mike-pass", hourlyRate: 20, access: "clock" });
  const office = createEmployee({ name: "Pat", passcode: "pat-office", hourlyRate: 0, access: "office" });
  assert.equal(crew.access, "clock");
  assert.equal(office.access, "office");

  const crewCookie = signSession("employee", { eid: crew.id });
  const officeCookie = signSession("employee", { eid: office.id });

  assert.equal(runAuth(requireAuth, crewCookie, { method: "GET", originalUrl: "/api/leads" }).status, 403);
  assert.equal(runAuth(requireAuth, officeCookie, { method: "GET", originalUrl: "/api/leads" }).nexted, true);
  assert.equal(runAuth(requireAuth, officeCookie, { method: "POST", originalUrl: "/api/leads" }).nexted, true);
  assert.equal(
    runAuth(requireAuth, officeCookie, { method: "POST", originalUrl: "/api/schedule/pieces/abc/move" }).status,
    403
  );
  assert.equal(runAuth(requireAuth, officeCookie, { method: "POST", originalUrl: "/api/leads/abc/start-date" }).status, 403);
  assert.equal(officeMayWrite({ method: "PATCH", originalUrl: "/api/leads/abc" }), true);
  assert.equal(officeMayWrite({ method: "POST", originalUrl: "/api/schedule/jobs/abc/confirm" }), false);

  // a bearer key still counts as the owner on lead routes, office or not
  const bot = runAuth(requireAuth, "", {
    method: "GET",
    originalUrl: "/api/leads",
    headers: { authorization: `Bearer ${process.env.BOT_API_KEY}` },
    baseUrl: "/api/leads",
  });
  assert.equal(bot.nexted, true);
});

test("a new lead can store an address, and the list loads visits in one pass", async () => {
  const { db } = await import("./db.js");
  const { insertLead, rowToLead, leadListCache } = await import("./routes/leads.js");
  const lead = insertLead(db, {
    name: "Ada",
    job: "Gutters",
    phone: "(801) 555-0100",
    email: "",
    address: "1 Main St, Lehi, UT",
    source: "google",
  });
  assert.equal(lead.address, "1 Main St, Lehi, UT");

  const crewId = "crew-inhouse";
  db.prepare(
    `INSERT INTO job_pieces (id, leadId, types, crewId, crewLocked, queuePos, startDate, endDate, locked, days, startedAt, doneAt, createdAt)
     VALUES ('piece-1', ?, '["gutters"]', ?, 0, 1, '2026-12-15', '2026-12-15', 1, NULL, NULL, NULL, ?)`
  ).run(lead.id, crewId, new Date().toISOString());
  db.prepare(
    `INSERT INTO lead_media (id, leadId, filename, kind, createdAt, measureData) VALUES ('media-1', ?, 'ada.jpg', 'image', ?, '')`
  ).run(lead.id, new Date().toISOString());

  const row = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(lead.id);
  const direct = rowToLead(row);
  const cached = rowToLead(row, leadListCache([row.id]));
  assert.deepEqual(cached.pieces, direct.pieces);
  assert.equal(cached.pieces.length, 1);
  assert.equal(cached.pieces[0].label.length > 0, true);
  assert.equal(cached.pieces[0].crewName.length > 0, true);
  assert.deepEqual(cached.media, direct.media);
  assert.equal(cached.shareToken, direct.shareToken);
  assert.equal(cached.address, "1 Main St, Lehi, UT");
});
