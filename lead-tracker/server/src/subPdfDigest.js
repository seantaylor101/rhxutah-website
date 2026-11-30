// Friday 9am report to the owner: every sub/PM on a job scheduled for next
// week (Mon–Sun), and what still stands between them and their PDF going out
// — no instructions written, materials not ordered, PDF not sent, or sent
// before the job was rescheduled. Same once-a-day settings dedup as
// jobDigest.js, so a server that starts late on Friday still sends it.
import { db } from "./db.js";
import { sendPushToRole } from "./pushService.js";
import { createNotification } from "./notifications.js";
import { BUSINESS_TZ } from "./businessTime.js";
import { parsePayees, payeePdfStatus } from "./payeeTracking.js";
import { parseJobDetails } from "./jobDetails.js";
import { jobTitle, scheduledDayLabel } from "../../shared/payeePdfName.js";

const SWEEP_MS = 5 * 60 * 1000;
const REPORT_HOUR = 9;
const FRIDAY = 5;

function localParts(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    hourCycle: "h23",
    weekday: "short",
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(map.weekday);
  return { dateKey: `${map.year}-${map.month}-${map.day}`, hour: Number(map.hour) % 24, weekday };
}

function addDays(dateKey, n) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function readSetting(key) {
  const row = db.prepare(`SELECT value FROM settings WHERE key = ?`).get(key);
  return row ? row.value : "";
}

function writeSetting(key, value) {
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (@key, @value) ON CONFLICT(key) DO UPDATE SET value = @value`
  ).run({ key, value });
}

// what's still to do for one payee, empty when their PDF is current
export function payeeTodo(lead, payee, details) {
  const todo = [];
  if (!String(payee.instructions || "").trim()) todo.push("write instructions");
  const materials = details.materialsByPayee?.[payee.id];
  if (!materials?.subProviding && !materials?.ordered) todo.push("order materials");
  const status = payeePdfStatus(payee, lead.startDate);
  if (status === "unsent") todo.push("send PDF");
  if (status === "resend") todo.push("resend PDF (job was rescheduled)");
  return todo;
}

// next Monday through Sunday, from a Friday
export function nextWeekRange(fridayKey) {
  return { from: addDays(fridayKey, 3), to: addDays(fridayKey, 9) };
}

export function buildSubPdfReport(leads) {
  const lines = [];
  let open = 0;
  let noPayees = 0;
  for (const lead of leads) {
    const day = scheduledDayLabel(lead.startDate);
    const payees = parsePayees(lead.payees);
    const details = parseJobDetails(lead.jobDetails);
    if (!payees.length) {
      noPayees++;
      lines.push(`• ${day} — ${jobTitle(lead)}: no sub/PM assigned yet`);
      continue;
    }
    for (const payee of payees) {
      const todo = payeeTodo(lead, payee, details);
      if (!todo.length) continue;
      open++;
      lines.push(`• ${day} — ${jobTitle(lead)} → ${payee.name}: ${todo.join(", ")}`);
    }
  }
  return { lines, open, noPayees };
}

function jobsScheduledBetween(from, to) {
  return db
    .prepare(
      `SELECT * FROM leads WHERE stage IN ('won', 'scheduled') AND archived = 0
       AND startDate >= ? AND startDate <= ? ORDER BY startDate, name`
    )
    .all(from, to);
}

export async function sendDueSubPdfDigest(now = new Date()) {
  const { dateKey, hour, weekday } = localParts(now);
  if (weekday !== FRIDAY || hour < REPORT_HOUR) return;
  if (readSetting("subPdfDigestSentDate") === dateKey) return;
  writeSetting("subPdfDigestSentDate", dateKey);

  const { from, to } = nextWeekRange(dateKey);
  const leads = jobsScheduledBetween(from, to);
  const { lines, open, noPayees } = buildSubPdfReport(leads);

  // unlike the PM digests this always goes out — "nothing to send" is
  // itself worth knowing on a Friday
  let title;
  let body;
  if (!leads.length) {
    title = "Sub PDFs: no jobs scheduled next week";
    body = "Nothing is on the schedule for next week yet.";
  } else if (!lines.length) {
    title = `Sub PDFs: all set for next week's ${leads.length} job${leads.length === 1 ? "" : "s"}`;
    body = "Every sub/PM on next week's jobs has a current PDF.";
  } else {
    const count = open + noPayees;
    title = `Sub PDFs: ${count} to handle for next week`;
    body = lines.join("\n");
  }

  createNotification({ title, body, role: "owner" });
  await sendPushToRole("owner", { title, body }).catch((err) =>
    console.error("sub PDF digest push failed:", err.message)
  );
}

export function startSubPdfDigestScheduler() {
  const run = () => sendDueSubPdfDigest().catch((err) => console.error("sub PDF digest sweep failed:", err.message));
  run();
  setInterval(run, SWEEP_MS);
}
