import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";

process.env.DB_PATH = path.join(os.tmpdir(), `agentActions-test-${process.pid}.db`);
const { validateBrief, createBrief, decideActions, reportAction, actionsWithStatus, latestBrief } = await import(
  "./agentActions.js"
);

const sample = () =>
  validateBrief({
    briefDate: "2026-12-01",
    summary: "3 invoices in draft, Bell adjuster hasn't replied.",
    actions: [
      { title: "Draft Bell follow-up", detail: "Ask for status on supplement" },
      { title: "Draft Erick Funn estimate" },
    ],
  }).value;

test("rejects malformed briefs", () => {
  assert.equal(validateBrief({}).ok, false);
  assert.equal(validateBrief({ briefDate: "2026-12-01", summary: "x", actions: [{}] }).ok, false);
});

test("only approved actions can be worked, and skipped ones never are", () => {
  const brief = createBrief(sample());
  const [a, b] = brief.actions;
  assert.equal(a.status, "proposed");

  // can't report on something that wasn't approved
  assert.equal(reportAction(a.id, { status: "done", result: "x" }).code, 409);

  decideActions({ approve: [a.id], reject: [b.id] });
  assert.deepEqual(actionsWithStatus("approved").map((x) => x.id), [a.id]);
  assert.equal(reportAction(b.id, { status: "done" }).code, 409);

  assert.equal(reportAction(a.id, { status: "working" }).ok, true);
  // once started, the owner's checkbox can't pull it back
  decideActions({ reset: [a.id] });
  const done = reportAction(a.id, { status: "done", result: "Draft saved in Gmail" });
  assert.equal(done.ok, true);
  assert.equal(done.action.status, "done");
  assert.equal(latestBrief().actions.find((x) => x.id === a.id).result, "Draft saved in Gmail");
});
