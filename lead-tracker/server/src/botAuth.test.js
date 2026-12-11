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
