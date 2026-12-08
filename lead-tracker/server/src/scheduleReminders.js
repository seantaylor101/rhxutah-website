import { db } from "./db.js";
import { sendPushToRole } from "./pushService.js";
import { createNotification } from "./notifications.js";
import { BUSINESS_TZ, localDateKey } from "./businessTime.js";
import { addDays } from "../../shared/schedule.js";

const SWEEP_MS = 5 * 60 * 1000;

// see appointmentDigest.js's localHour for why the % 24 guard is here
function localHour(date) {
  const raw = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: BUSINESS_TZ, hour: "numeric", hour12: false }).format(date)
  );
  return raw % 24;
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

// Every won job gets a start date automatically now (see scheduleService.js),
// so "unscheduled" isn't a thing anymore. What still needs a person is
// telling the customer: won jobs starting within a week whose date hasn't
// been confirmed (locked) yet. Skipped when Sean is the tagged manager,
// since those calls are his, not something Dave needs a reminder about.
function unscheduledWonLeads() {
  const soon = addDays(localDateKey(new Date()), 7);
  return db
    .prepare(
      `SELECT * FROM leads WHERE stage = 'won' AND archived = 0 AND scheduleLocked = 0 AND startDate IS NOT NULL AND startDate <= ? AND (manager IS NULL OR manager != 'Sean') ORDER BY startDate`
    )
    .all(soon);
}

// Once-a-day push (plus a matching in-app alert) to the PM, starting at 7am
// local, listing won jobs that still haven't been moved to "scheduled".
// Dedup'd by local calendar date (scheduleReminderSentDate in settings), same
// approach as the appointment digests in appointmentDigest.js — a
// late-starting server still catches up instead of silently skipping the
// day. Unlike those digests, this sends nothing when there's no backlog (but
// still marks the day handled) — it's a nag about jobs piling up unscheduled,
// not a daily all-clear.
export async function sendDueScheduleReminders() {
  const now = new Date();
  if (localHour(now) < 7) return;

  const todayKey = localDateKey(now);
  if (readSetting("scheduleReminderSentDate") === todayKey) return;
  writeSetting("scheduleReminderSentDate", todayKey);

  const leads = unscheduledWonLeads();
  if (leads.length === 0) return;

  const title = `${leads.length} customer${leads.length === 1 ? "" : "s"} to confirm a start date with`;
  const body = leads.map((l) => `${l.name}${l.job ? ` (${l.job})` : ""}: ${l.startDate}`).join("\n");

  try {
    createNotification({ title, body, role: "viewer" });
  } catch (err) {
    console.error("failed to log schedule reminder notification:", err.message);
  }

  await sendPushToRole("viewer", { title, body }).catch((err) =>
    console.error("schedule reminder push failed:", err.message)
  );
}

export function startScheduleReminderScheduler() {
  sendDueScheduleReminders().catch((err) => console.error("schedule reminder sweep failed:", err.message));
  setInterval(() => {
    sendDueScheduleReminders().catch((err) => console.error("schedule reminder sweep failed:", err.message));
  }, SWEEP_MS);
}
