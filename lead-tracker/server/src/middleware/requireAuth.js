import { COOKIE_NAME, verifySession } from "../auth.js";
import { getActiveEmployee, normalizeAccess } from "../employees.js";
import { isValidBotRequest, botMayUse } from "../botAuth.js";

// Office logins can read the same job screens as the project manager and
// can write lead intake (create, contact edits, early stage moves). They
// cannot change the schedule, payroll, settings, or money fields. Reads
// stay open; anything else has to be on this list.
export function officeMayWrite(req) {
  const url = String(req.originalUrl || "").split("?")[0];
  if (req.method === "POST" && url === "/api/leads") return true;
  if (req.method === "POST" && /^\/api\/leads\/[^/]+\/move$/.test(url)) return true;
  if (req.method === "PATCH" && /^\/api\/leads\/[^/]+$/.test(url)) return true;
  if (req.method === "POST" && url === "/api/notifications/read-all") return true;
  if (req.method === "POST" && /^\/api\/notifications\/[^/]+\/read$/.test(url)) return true;
  if (req.method === "POST" && (url === "/api/push/subscribe" || url === "/api/push/unsubscribe")) return true;
  return false;
}

// minRole:
//   "viewer"   — owner or viewer (the lead board). Employee logins are
//                refused: they only ever see their own time clock.
//   "owner"    — owner only
//   "employee" — an employee login whose employee is still active; sets
//                req.employee
//   "any"      — any valid session (used by /auth/me)
//
// A valid `Authorization: Bearer <BOT_API_KEY>` header counts as the owner on
// the job-side routes listed in botAuth.js (never "employee" routes, payroll,
// backups, Drive or settings). The passcode cookie login is unchanged.
export function requireAuth(minRole = "viewer") {
  return (req, res, next) => {
    if (minRole !== "employee" && req.headers.authorization && botMayUse(req.baseUrl) && isValidBotRequest(req.headers.authorization)) {
      req.role = "owner";
      req.bot = true;
      return next();
    }

    const token = req.cookies[COOKIE_NAME];
    const session = token && verifySession(token);
    if (!session) return res.status(401).json({ error: "Not authenticated" });

    if (session.role === "employee") {
      // checked on every request so turning an employee off (or deleting
      // them) cuts their phone off right away, not when the cookie expires
      const employee = getActiveEmployee(session.eid);
      if (!employee) return res.status(401).json({ error: "Not authenticated" });
      if (normalizeAccess(employee.access) === "office") {
        if (minRole === "employee") return res.status(403).json({ error: "Employee login required" });
        if (minRole === "owner") return res.status(403).json({ error: "Editor access required" });
        req.role = "office";
        req.employee = employee;
        if (req.method !== "GET" && req.method !== "HEAD" && !officeMayWrite(req)) {
          return res.status(403).json({ error: "That isn't available on an office login" });
        }
        return next();
      }
      if (minRole !== "employee" && minRole !== "any") {
        return res.status(403).json({ error: "Not available on an employee login" });
      }
      req.role = "employee";
      req.employee = employee;
      return next();
    }

    if (minRole === "employee") return res.status(403).json({ error: "Employee login required" });
    if (minRole === "owner" && session.role !== "owner") {
      return res.status(403).json({ error: "Editor access required" });
    }
    req.role = session.role;
    next();
  };
}
