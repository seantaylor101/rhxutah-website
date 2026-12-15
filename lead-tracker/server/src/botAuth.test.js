import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidBotRequest, botKeyConfigured, bearerToken, botMayUse } from "./botAuth.js";

const KEY = "k".repeat(40);

test("bot login is off when BOT_API_KEY is unset, empty or too short", () => {
  for (const env of [{}, { BOT_API_KEY: "" }, { BOT_API_KEY: "short" }]) {
    assert.equal(botKeyConfigured(env), false);
    assert.equal(isValidBotRequest("Bearer short", env), false);
    assert.equal(isValidBotRequest("Bearer ", env), false);
  }
});

test("accepts only the exact key as a Bearer token", () => {
  const env = { BOT_API_KEY: KEY };
  assert.equal(isValidBotRequest(`Bearer ${KEY}`, env), true);
  assert.equal(isValidBotRequest(`bearer ${KEY}`, env), true);
  assert.equal(isValidBotRequest(`Bearer ${KEY}x`, env), false);
  assert.equal(isValidBotRequest(`Bearer ${KEY.slice(1)}`, env), false);
  assert.equal(isValidBotRequest(KEY, env), false);
  assert.equal(isValidBotRequest(`Basic ${KEY}`, env), false);
  assert.equal(isValidBotRequest(undefined, env), false);
});

test("bearerToken parsing", () => {
  assert.equal(bearerToken("Bearer abc"), "abc");
  assert.equal(bearerToken("Bearer"), null);
  assert.equal(bearerToken("Bearer a b"), null);
});

test("bot may use job-side routes only", () => {
  for (const p of ["/api/schedule", "/api/leads", "/api/warranty", "/api/activity", "/api/auth", "/api/clock"]) assert.equal(botMayUse(p), true, p);
  for (const p of ["/api/payroll", "/api/backups", "/api/drive", "/api/settings", "/api/timeclock", "/api/measure", "/api/leadsX", "/api"]) assert.equal(botMayUse(p), false, p);
  assert.equal(botMayUse("/api/clock", "GET"), true);
  assert.equal(botMayUse("/api/clock", "POST"), false);
  assert.equal(botMayUse("/api/clock", "PUT"), false);
  assert.equal(botMayUse("/api/clock", "DELETE"), false);
  assert.equal(botMayUse("/api/schedule", "POST"), true);
});

test("bot key is kept off deletes, payees, share links and estimates", () => {
  // still allowed: the dispatch work
  assert.equal(botMayUse("/api/leads", "GET", "/"), true);
  assert.equal(botMayUse("/api/leads", "PATCH", "/abc/job-details"), true);
  assert.equal(botMayUse("/api/leads", "PATCH", "/abc/start-date"), true);
  assert.equal(botMayUse("/api/leads", "POST", "/abc/media"), true);
  assert.equal(botMayUse("/api/schedule", "PATCH", "/pieces/p1"), true);
  assert.equal(botMayUse("/api/schedule", "POST", "/pieces/p1/customer-notified"), true);
  assert.equal(botMayUse("/api/schedule", "POST", "/jobs/abc/confirm"), true);
  assert.equal(botMayUse("/api/warranty", "POST", "/w1/move"), true);

  // deletes, anywhere
  for (const [base, p] of [["/api/leads", "/abc"], ["/api/leads", "/abc/media/m1"], ["/api/warranty", "/w1"], ["/api/schedule", "/crews/c1"], ["/api/leads", "/abc/followups/f1"]]) {
    assert.equal(botMayUse(base, "DELETE", p), false, `DELETE ${base}${p}`);
  }
  // payees and payments, any method (the PDF too)
  for (const [m, p] of [["GET", "/abc/payees/x/pdf"], ["POST", "/abc/payees"], ["PATCH", "/abc/payees/x"], ["POST", "/abc/payees/x/payments"]]) {
    assert.equal(botMayUse("/api/leads", m, p), false, `${m} ${p}`);
  }
  // share links and estimates
  for (const p of ["/abc/share", "/abc/start-estimate", "/abc/draft-estimate", "/abc/estimate-basics", "/abc/trade-answers"]) {
    assert.equal(botMayUse("/api/leads", "POST", p), false, p);
    assert.equal(botMayUse("/api/leads", "PATCH", p), false, p);
  }
});
