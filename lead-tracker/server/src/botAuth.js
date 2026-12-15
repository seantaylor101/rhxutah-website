import { createHash, timingSafeEqual } from "node:crypto";

// Service login for a bot (e.g. the scheduling/dispatch assistant).
//
// `Authorization: Bearer <token>` is compared against the BOT_API_KEY
// environment variable. A valid token gets owner-level access, but only on
// the job-side routes in BOT_ROUTE_PREFIXES (schedule, leads and their job
// details / photos, warranty, activity), and never the BOT_BLOCKED ones
// (deletes, payees and payments, share links, estimates). GET /api/clock is the exception:
// the same key may read clock and on-my-way status, and nothing else on
// that mount (no POST, no time-clock punches). Payroll, backups, Google
// Drive, settings, house measuring and the employee time clock stay
// passcode-only. If BOT_API_KEY is unset (or shorter
// than 24 characters, which is too weak to trust) bot login is switched off
// entirely and every Bearer header is ignored.
//
// The two values are hashed before comparing so timingSafeEqual always gets
// equal-length buffers and the comparison time doesn't depend on how much of
// a guess was right.

export const MIN_BOT_KEY_LENGTH = 24;

// where a bot login is accepted (matched against the router's mount path)
export const BOT_ROUTE_PREFIXES = ["/api/schedule", "/api/leads", "/api/warranty", "/api/activity", "/api/auth"];

// GET only. POST/PUT/DELETE on this mount are refused even with the key.
const BOT_READ_ONLY_PREFIXES = ["/api/clock"];

// Inside those mounts, things a dispatch bot never needs and that would do
// real damage if the key leaked or the bot got confused. Matched against the
// path below the mount (req.path), every method unless one is named.
//   - deleting anything (leads, warranty claims, photos, crews, follow-ups…)
//   - payees and their payments, and the payee PDF
//   - customer share links
//   - starting or drafting estimates and editing estimate answers
const BOT_BLOCKED = [
  { method: "DELETE" },
  { base: "/api/leads", path: /^\/[^/]+\/payees(\/|$)/ },
  { base: "/api/leads", path: /^\/[^/]+\/share\/?$/ },
  { base: "/api/leads", path: /^\/[^/]+\/(start-estimate|draft-estimate|estimate-basics|trade-answers)\/?$/ },
];

const under = (base, p) => base === p || base.startsWith(p + "/");

// baseUrl is the router's mount (req.baseUrl), path the rest (req.path)
export function botMayUse(baseUrl, method = "GET", path = "/") {
  const base = String(baseUrl || "");
  const verb = String(method || "GET").toUpperCase();
  const rest = String(path || "/");
  if (BOT_READ_ONLY_PREFIXES.some((p) => under(base, p))) return verb === "GET";
  if (!BOT_ROUTE_PREFIXES.some((p) => under(base, p))) return false;
  return !BOT_BLOCKED.some(
    (rule) => (!rule.method || rule.method === verb) && (!rule.base || under(base, rule.base)) && (!rule.path || rule.path.test(rest))
  );
}

const sha = (v) => createHash("sha256").update(String(v)).digest();

export function botKeyConfigured(env = process.env) {
  return typeof env.BOT_API_KEY === "string" && env.BOT_API_KEY.length >= MIN_BOT_KEY_LENGTH;
}

export function bearerToken(header) {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(String(header || ""));
  return m ? m[1] : null;
}

// true only when bot login is enabled and the header carries the right key
export function isValidBotRequest(authorizationHeader, env = process.env) {
  if (!botKeyConfigured(env)) return false;
  const token = bearerToken(authorizationHeader);
  if (!token) return false;
  return timingSafeEqual(sha(token), sha(env.BOT_API_KEY));
}
