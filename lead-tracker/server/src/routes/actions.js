// Approvals: Claude's morning brief and proposed actions.
//
// Owner (signed in):   GET  /api/actions           — latest brief + recent ones
//                      POST /api/actions/decide    — { approve:[ids], reject:[ids], reset:[ids] }
// Claude (API key):    POST /api/actions/agent/briefs        — post the morning brief
//                      GET  /api/actions/agent/approved      — approved, not yet started
//                      POST /api/actions/agent/:id/report    — { status, result }
//
// Claude's calls carry `Authorization: Bearer <AGENT_API_KEY>`; with no key
// set on the server the agent endpoints are simply off.
import { Router } from "express";
import { timingSafeEqual } from "node:crypto";
import { requireAuth } from "../middleware/requireAuth.js";
import { sendPushToRole } from "../pushService.js";
import { createNotification } from "../notifications.js";
import {
  validateBrief,
  createBrief,
  latestBrief,
  recentBriefs,
  decideActions,
  actionsWithStatus,
  reportAction,
} from "../agentActions.js";

const router = Router();

function requireAgentKey(req, res, next) {
  const expected = process.env.AGENT_API_KEY || "";
  const given = String(req.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const ok =
    expected.length >= 24 &&
    given.length === expected.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) return res.status(401).json({ error: "Unauthorized" });
  next();
}

const idList = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 100) : []);

router.get("/", requireAuth("owner"), (req, res) => {
  res.json({ latest: latestBrief(), recent: recentBriefs(10) });
});

router.post("/decide", requireAuth("owner"), (req, res) => {
  const { approve, reject, reset } = req.body || {};
  const approveIds = idList(approve);
  decideActions({ approve: approveIds, reject: idList(reject), reset: idList(reset) });
  res.json({ latest: latestBrief(), recent: recentBriefs(10), approved: approveIds.length });
});

router.post("/agent/briefs", requireAgentKey, async (req, res) => {
  const result = validateBrief(req.body);
  if (!result.ok) return res.status(400).json({ error: result.error });
  const brief = createBrief(result.value);
  const n = brief.actions.length;
  const title = n ? `Morning brief: ${n} thing${n === 1 ? "" : "s"} for you to approve` : "Morning brief is ready";
  const body = n ? brief.actions.map((a) => `• ${a.title}`).join("\n") : brief.summary.slice(0, 300);
  createNotification({ title, body, role: "owner" });
  await sendPushToRole("owner", { title, body, view: "approvals" }).catch((err) =>
    console.error("brief push failed:", err.message)
  );
  res.status(201).json(brief);
});

router.get("/agent/approved", requireAgentKey, (req, res) => {
  res.json(actionsWithStatus("approved"));
});

router.post("/agent/:id/report", requireAgentKey, async (req, res) => {
  const result = reportAction(req.params.id, req.body || {});
  if (!result.ok) return res.status(result.code).json({ error: result.error });
  const { action } = result;
  if (action.status === "done" || action.status === "failed") {
    const title = action.status === "done" ? `Done: ${action.title}` : `Couldn't finish: ${action.title}`;
    createNotification({ title, body: action.result || "", role: "owner" });
    await sendPushToRole("owner", { title, body: action.result || "", view: "approvals" }).catch(() => {});
  }
  res.json(action);
});

export default router;
