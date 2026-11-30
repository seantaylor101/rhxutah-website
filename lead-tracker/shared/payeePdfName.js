// What a sub/PM's job PDF is titled and named, shared so the server's
// download name and the phone's share-sheet file name always match. Named
// after the job (customer + job description) and the day it's scheduled —
// never after the payee, which is how files went out as "Dave and Taylor" or
// "unknown" and the sub couldn't tell which job they were for.

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

// "Bell - Siding replacement", falling back to whatever the lead does have
export function jobTitle(lead = {}) {
  const name = String(lead.name || "").trim();
  const job = String(lead.job || "").trim();
  if (name && job) return `${name} - ${job}`;
  return name || job || String(lead.address || "").trim() || "Job";
}

// startDate is a plain "YYYY-MM-DD" (no time zone), so it's read as a
// calendar day rather than through Date parsing, which would shift it
export function scheduledDayLabel(startDate) {
  const m = DATE_RE.exec(String(startDate || ""));
  if (!m) return "";
  const [, y, mo, d] = m.map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  return `${weekday}, ${MONTHS[mo - 1]} ${d}`;
}

// "Bell - Siding replacement - Tue Dec 8.pdf"
export function payeePdfFilename(lead = {}) {
  const day = scheduledDayLabel(lead.startDate);
  const short = day ? day.replace(/^(\w{3})\w*,/, "$1") : "";
  const base = [jobTitle(lead), short].filter(Boolean).join(" - ");
  const safe = base.replace(/[^a-z0-9 .\-&]+/gi, " ").replace(/\s+/g, " ").trim() || "Job";
  return `${safe}.pdf`;
}

// where a payee's PDF stands for the job's current start date: never sent,
// sent for this date, or sent before the job was moved (so it needs resending)
export function payeePdfStatus(payee = {}, startDate) {
  if (!payee.pdfSentAt) return "unsent";
  if ((payee.pdfSentForDate || null) !== (startDate || null)) return "resend";
  return "sent";
}

export function payeePdfStatusLabel(payee = {}, startDate) {
  const status = payeePdfStatus(payee, startDate);
  if (status === "unsent") return "PDF not sent yet";
  const when = new Date(payee.pdfSentAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (status === "resend") return `PDF sent ${when}, but the job has been rescheduled since — resend it`;
  return `PDF sent ${when}`;
}
