import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from "react";
import { api } from "./api.js";
import {
  TRADE_QUESTIONS,
  AUTOMATED_TRADES,
  AUTOMATED_SIDING,
  questionsFor,
  missingTradeAnswers,
  upgradesFor,
  sidingProduct,
  isQuestionRequired,
} from "../../shared/tradeQuestions.js";
import { ESTIMATE_BASICS_QUESTIONS, emptyEstimateBasics, missingEstimateBasics, requiredCount, isRequired } from "../../shared/estimateBasics.js";
import { pushSupported, getPushSubscription, enablePush, disablePush, syncPushSubscriptionRole, ensurePushSubscription } from "./push.js";
import MeasureScreen from "./measure/MeasureScreen.jsx";
import EmployeeApp from "./payroll/EmployeeApp.jsx";
import PayrollScreen from "./payroll/PayrollScreen.jsx";
import { ScheduleView, UpNextTile, relDay } from "./schedule/ScheduleView.jsx";
import {
  jobTypeOf,
  businessDaysBetween,
  resolveWorkDays,
  estimateJobDays,
} from "../../shared/schedule.js";

// Self-contained icons (no external icon library) so nothing outside this file has to load.
function Icon({ children, size = 16, color = "currentColor", strokeWidth = 2, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {children}
    </svg>
  );
}
const Plus = (p) => (
  <Icon {...p}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </Icon>
);
const X = (p) => (
  <Icon {...p}>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </Icon>
);
const Check = (p) => (
  <Icon {...p}>
    <polyline points="20 6 9 17 4 12" />
  </Icon>
);
const Pencil = (p) => (
  <Icon {...p}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </Icon>
);
const Trash2 = (p) => (
  <Icon {...p}>
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </Icon>
);
const ArrowRight = (p) => (
  <Icon {...p}>
    <line x1="5" y1="12" x2="19" y2="12" />
    <polyline points="12 5 19 12 12 19" />
  </Icon>
);
const ChevronLeft = (p) => (
  <Icon {...p}>
    <polyline points="15 18 9 12 15 6" />
  </Icon>
);
const ChevronRight = (p) => (
  <Icon {...p}>
    <polyline points="9 18 15 12 9 6" />
  </Icon>
);
const ChevronDown = (p) => (
  <Icon {...p}>
    <polyline points="6 9 12 15 18 9" />
  </Icon>
);
const ChevronUp = (p) => (
  <Icon {...p}>
    <polyline points="18 15 12 9 6 15" />
  </Icon>
);
const Eye = (p) => (
  <Icon {...p}>
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);
const Calendar = (p) => (
  <Icon {...p}>
    <rect x="3" y="4" width="18" height="18" rx="2" />
    <line x1="16" y1="2" x2="16" y2="6" />
    <line x1="8" y1="2" x2="8" y2="6" />
    <line x1="3" y1="10" x2="21" y2="10" />
  </Icon>
);
const TrendingUp = (p) => (
  <Icon {...p}>
    <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
    <polyline points="17 6 23 6 23 12" />
  </Icon>
);
const Gear = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </Icon>
);
const History = (p) => (
  <Icon {...p}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <path d="M12 7v5l4 2" />
  </Icon>
);
const User = (p) => (
  <Icon {...p}>
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </Icon>
);
const Grid = (p) => (
  <Icon {...p}>
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
  </Icon>
);
const Home = (p) => (
  <Icon {...p}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5.5 9.5V21h13V9.5" />
  </Icon>
);
const Menu = (p) => (
  <Icon {...p}>
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="12" x2="21" y2="12" />
    <line x1="3" y1="18" x2="21" y2="18" />
  </Icon>
);
const Wrench = (p) => (
  <Icon {...p}>
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
  </Icon>
);
const MoreVertical = ({ size = 16, color = "currentColor" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24">
    <circle cx="12" cy="5" r="1.7" fill={color} />
    <circle cx="12" cy="12" r="1.7" fill={color} />
    <circle cx="12" cy="19" r="1.7" fill={color} />
  </svg>
);
const Bell = (p) => (
  <Icon {...p}>
    <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
    <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
  </Icon>
);
const Camera = (p) => (
  <Icon {...p}>
    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
    <circle cx="12" cy="13" r="4" />
  </Icon>
);
const AlertCircle = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="13" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </Icon>
);
const Info = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="11.5" />
    <circle cx="12" cy="8" r="1.1" fill={p.color || "currentColor"} stroke="none" />
  </Icon>
);
const Ruler = (p) => (
  <Icon {...p}>
    <rect x="2.5" y="7.5" width="19" height="9" rx="1.5" transform="rotate(-45 12 12)" />
    <path d="m9 15 1.5-1.5M11.5 17.5 13 16M13.5 12.5 15 11M16 9.5l1.5-1.5" />
  </Icon>
);
const ShareIcon = (p) => (
  <Icon {...p}>
    <path d="M12 16V4" />
    <path d="M7 8.5 12 4l5 4.5" />
    <path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
  </Icon>
);
const Target = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.2" fill={p.color || "currentColor"} stroke="none" />
  </Icon>
);
const Phone = (p) => (
  <Icon {...p}>
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.362 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.338 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
  </Icon>
);
const MessageCircle = (p) => (
  <Icon {...p}>
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
  </Icon>
);
const MapPin = (p) => (
  <Icon {...p}>
    <path d="M21 10c0 6.5-9 13-9 13s-9-6.5-9-13a9 9 0 0 1 18 0z" />
    <circle cx="12" cy="10" r="3" />
  </Icon>
);
const ListChecks = (p) => (
  <Icon {...p}>
    <path d="M3.5 6.5 5 8l2.5-2.5" />
    <path d="M3.5 12.5 5 14l2.5-2.5" />
    <path d="M3.5 18.5 5 20l2.5-2.5" />
    <line x1="11" y1="6" x2="21" y2="6" />
    <line x1="11" y1="12" x2="21" y2="12" />
    <line x1="11" y1="18" x2="21" y2="18" />
  </Icon>
);
const Activity = (p) => (
  <Icon {...p}>
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </Icon>
);
const Search = (p) => (
  <Icon {...p}>
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </Icon>
);
// ---- design tokens ----
// Matches the main RHX site: light content area, dark green header band,
// brand green for primary actions — same palette and font (Open Sans) as rhxutah.com.
const COLORS = {
  bg: "#F7F7F5",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF1EC",
  // near-black maroon (solid fallback — the header itself uses a gradient
  // built from this plus headerGlow, sampled from the reference mockup)
  header: "#1E1010",
  headerGlow: "rgba(200,60,40,0.35)",
  headerLine: "rgba(255,232,222,0.1)",
  accent: "#47936B",
  ink: "#242926",
  muted: "#6E7A6F",
  mutedOnDark: "rgba(255,255,255,0.75)",
  border: "#E1E5DD",
  rust: "#C0483B",
  amber: "#C79A3D",
  lost: "#9B9686",
  progress: "#BD7238",
  scheduled: "#4A7C8C",
  info: "#6E8CA0",
  // vivid red/orange used for the header's icon tiles and hero CTA —
  // sampled from the reference mockup, distinct from the app-wide rust/
  // accent colors used everywhere else
  insurance: "#7D6BA6",
  heroRed: "#EC4139",
  heroRedDeep: "#D1352A",
};

const STAGES = [
  { key: "new", label: "New Lead", short: "New", color: COLORS.info },
  { key: "insurance", label: "Insurance Jobs", short: "Insurance", color: COLORS.insurance },
  { key: "bid", label: "Bid Complete / Waiting", short: "Bid Sent", color: COLORS.amber },
  { key: "lost", label: "Lost", short: "Lost", color: COLORS.lost },
  { key: "won", label: "Job Won — Not Started", short: "Won", color: COLORS.accent },
  { key: "scheduled", label: "Scheduled — Ready to Start", short: "Scheduled", color: COLORS.scheduled },
  { key: "progress", label: "Jobs In Progress", short: "In Progress", color: COLORS.progress },
  { key: "completed", label: "Completed This Month", short: "Completed", color: COLORS.info },
  { key: "paid", label: "Paid", short: "Paid", color: COLORS.accent },
];

// the stage a lead normally arrived from, for the "move back" option — a branch
// (lost/won both come from bid), not a straight walk through the STAGES array
const PREVIOUS_STAGE = {
  bid: "new",
  lost: "bid",
  won: "bid",
  scheduled: "won",
  progress: "scheduled",
  completed: "progress",
  paid: "completed",
};

// an insurance job came out of the insurance bucket, not "bid" — so moving
// it back from won, or reopening it once lost, returns it there
function previousStageFor(lead) {
  if (lead.insurance && lead.stage === "won") return "insurance";
  return PREVIOUS_STAGE[lead.stage];
}

// the insurance bucket's per-lead checklist, in order — keys match
// INSURANCE_STEPS in server/src/routes/leads.js. Checking "jobWon" moves the
// lead on to "won".
const INSURANCE_STEPS = [
  { key: "initialInspection", label: "Initial inspection" },
  { key: "claimLetterSent", label: "Insurance claim letter sent" },
  { key: "itelSent", label: "ITEL sent", hint: "check if not applicable" },
  { key: "supplementSent", label: "Supplement sent" },
  { key: "costingComplete", label: "Costing complete" },
  { key: "finalEstimateSent", label: "Final estimate sent to customer" },
  { key: "jobWon", label: "Job won", hint: "moves it to Won" },
];

const SOURCES = [
  { key: "referral", label: "Referral" },
  { key: "referral_bni", label: "Referral (BNI)" },
  { key: "google", label: "Google Lead" },
  { key: "facebook", label: "Facebook Lead" },
  { key: "website", label: "Website Form" },
  { key: "other", label: "Other" },
];

// source groupings for the performance-metrics breakdown — referral and BNI
// referral are lumped together since they're both word-of-mouth
const METRIC_SOURCE_GROUPS = [
  { key: "all", label: "All sources", match: () => true },
  { key: "referral", label: "Referral", match: (l) => l.source === "referral" || l.source === "referral_bni" },
  { key: "google", label: "Google Lead", match: (l) => l.source === "google" },
  { key: "facebook", label: "Facebook Lead", match: (l) => l.source === "facebook" },
  { key: "website", label: "Website Form", match: (l) => l.source === "website" },
  { key: "other", label: "Other", match: (l) => l.source === "other" },
];

// businessDaysBetween / resolveWorkDays / jobTypeOf / estimateJobDays live
// in shared/schedule.js, so the server's auto-scheduler and these screens
// agree on how long a job takes

// inverse of businessDaysBetween: the calendar date `totalDays` business
// days after (and including) startIso — e.g. a 3-day job starting Friday
// ends Tuesday, skipping the weekend in between
function addBusinessDays(startIso, totalDays) {
  const d = new Date(startIso);
  d.setUTCHours(0, 0, 0, 0);
  let count = 1;
  while (count < totalDays) {
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return d.toISOString().slice(0, 10);
}

// a scheduled job on the calendar shows its known actual span once
// completed, or — before then — a projected one. Prefers the same
// workdays-per-$1,000 build-pace figure the Final Report modal uses to
// compare a job against average (see FinalReportModal's expectedWorkDays),
// but computed per job TYPE rather than blended across every type of job
// this business does — a siding job and a gutter job don't take the same
// number of days per dollar, so blending them skews estimates for both.
// Falls back to the flat per-type default above until that type has
// enough of its own completed-job history (>=2) to trust its own pace.
function projectedJobSpan(lead, allMetrics) {
  if (!lead.startDate) return null;
  const start = lead.startDate.slice(0, 10);
  if (lead.completedAt) {
    return { start, end: lead.completedAt.slice(0, 10), projected: false };
  }
  const estDays = estimateJobDays(lead, allMetrics.avgDaysPerThousandByType || {});
  return { start, end: addBusinessDays(start, estDays), projected: true };
}

// the dataviz skill's validated default categorical palette — its fixed
// order is specifically chosen so ADJACENT slots clear CVD/contrast
// separation gates, which is exactly what's needed here since lanes stack
// directly next to each other in the same week. Assigned by LANE, not a
// hash of the lead id, so two jobs that happen to land side by side are
// always maximally distinct rather than a coincidence of their ids' hashes
// (bg/text pairs picked per-swatch by fill luminance, per the same skill's
// mark-label rule, rather than assuming white always reads).
const LANE_COLORS = [
  { bg: "#2a78d6", text: COLORS.ink }, // blue
  { bg: "#eb6834", text: COLORS.ink }, // orange
  { bg: "#1baf7a", text: COLORS.ink }, // aqua
  { bg: "#eda100", text: COLORS.ink }, // yellow
  { bg: "#e87ba4", text: COLORS.ink }, // magenta
  { bg: "#008300", text: "#fff" }, // green
  { bg: "#4a3aa7", text: "#fff" }, // violet
  { bg: "#e34948", text: COLORS.ink }, // red
];

function laneColor(lane) {
  return LANE_COLORS[lane % LANE_COLORS.length];
}

// jobs shown on the job calendar: won or further along, with a start date
// set — same "AT_OR_AFTER_WON" scope the server enforces for who can edit
// startDate, so a lead that's since been marked lost (which leaves
// startDate in place but no longer means anything) never shows up
const CALENDAR_STAGES = new Set(["won", "scheduled", "progress", "completed", "paid"]);

function computeMetrics(subset, overheadPercent = 13) {
  const days = (fromIso, toIso) => (new Date(toIso) - new Date(fromIso)) / 86400000;
  const avg = (nums) => (nums.length ? nums.reduce((s, n) => s + n, 0) / nums.length : null);

  const wonLeads = subset.filter((l) => l.wonAt);
  const lostLeads = subset.filter((l) => l.stage === "lost");
  const wonWithRevenue = wonLeads.filter((l) => l.revenue != null);
  const bidLeads = subset.filter((l) => l.bidSentAt);
  const paceLeads = subset.filter(
    (l) => l.completedAt && l.startDate && l.revenue > 0 && resolveWorkDays(l) != null
  );
  // same pace figure as avgDaysPerThousand below, but split out per job
  // type (see jobTypeOf) — feeds the job calendar's per-type duration
  // projections, since a siding job and a gutter job don't take the same
  // number of days per dollar and blending them skews estimates for both
  const paceDaysByType = {};
  for (const l of paceLeads) {
    const type = jobTypeOf(l);
    (paceDaysByType[type] ||= []).push(resolveWorkDays(l) / (l.revenue / 1000));
  }
  const avgDaysPerThousandByType = Object.fromEntries(
    Object.entries(paceDaysByType).map(([type, arr]) => [type, { value: avg(arr), sample: arr.length }])
  );
  const decidedCount = wonLeads.length + lostLeads.length;

  // same job-level profit math as the Final Report modal (revenue minus
  // material/labor/overhead), averaged across won jobs that actually have
  // cost data entered — feeds the income-goal calculator's "my averages"
  const costedLeads = wonWithRevenue.filter((l) => l.materialCost != null && l.laborCost != null && l.revenue > 0);
  const profitMargins = costedLeads.map((l) => {
    const overheadCost = (l.revenue * overheadPercent) / 100;
    const profit = l.revenue - l.materialCost - l.laborCost - overheadCost;
    return (profit / l.revenue) * 100;
  });

  // "estimate win rate" is scoped to leads that actually got a bid sent,
  // separate from lead win rate — a source can look great on one and
  // mediocre on the other, and that gap is itself useful information
  const estimatedLeads = subset.filter((l) => l.bidSentAt);
  const estimatedWon = estimatedLeads.filter((l) => l.wonAt);
  const estimatedLost = estimatedLeads.filter((l) => l.stage === "lost");
  const estimateDecidedCount = estimatedWon.length + estimatedLost.length;

  // follow-up effectiveness — scoped to leads that got a bid sent and
  // reached a decision, since logging only happens while a lead sits in
  // "bid". Bucketed by how many follow-ups were logged before the decision,
  // so the win rate per bucket shows whether following up more actually
  // correlates with winning, and the won-only average answers "how many
  // follow-ups does it typically take to win"
  const followupEligible = subset.filter((l) => l.bidSentAt && (l.wonAt || l.stage === "lost"));
  const followupBucketOrder = ["0", "1", "2", "3+"];
  const followupBucketLabel = (n) => (n >= 3 ? "3+" : String(n));
  const followupBuckets = {};
  followupBucketOrder.forEach((k) => (followupBuckets[k] = { won: 0, lost: 0 }));
  followupEligible.forEach((l) => {
    const key = followupBucketLabel((l.followUps || []).length);
    if (l.wonAt) followupBuckets[key].won++;
    else followupBuckets[key].lost++;
  });
  const followupWinRateByBucket = followupBucketOrder
    .map((key) => {
      const { won, lost } = followupBuckets[key];
      const decided = won + lost;
      return { key, won, lost, decided, winRate: decided ? won / decided : null };
    })
    .filter((b) => b.decided > 0);
  const followupCountsOnWon = wonLeads.filter((l) => l.bidSentAt).map((l) => (l.followUps || []).length);

  return {
    totalLeads: subset.length,
    closeRate: decidedCount ? wonLeads.length / decidedCount : null,
    closeRateWon: wonLeads.length,
    closeRateLost: lostLeads.length,
    closeRateSample: decidedCount,
    estimateWinRate: estimateDecidedCount ? estimatedWon.length / estimateDecidedCount : null,
    estimateWinRateWon: estimatedWon.length,
    estimateWinRateLost: estimatedLost.length,
    estimateWinRateSample: estimateDecidedCount,
    avgWonRevenue: avg(wonWithRevenue.map((l) => l.revenue)),
    avgWonRevenueSample: wonWithRevenue.length,
    avgProfitMargin: avg(profitMargins),
    avgProfitMarginSample: profitMargins.length,
    // raw distributions, kept alongside the averages above so each metric's
    // info modal can chart where the underlying numbers actually land
    // instead of just the single blended figure
    wonRevenues: wonWithRevenue.map((l) => l.revenue),
    avgRevenuePerLead: subset.length ? wonWithRevenue.reduce((s, l) => s + l.revenue, 0) / subset.length : null,
    avgDaysNewToBid: avg(bidLeads.map((l) => days(l.createdAt, l.bidSentAt))),
    avgDaysNewToBidSample: bidLeads.length,
    bidDays: bidLeads.map((l) => days(l.createdAt, l.bidSentAt)),
    avgDaysNewToWon: avg(wonLeads.map((l) => days(l.createdAt, l.wonAt))),
    avgDaysNewToWonSample: wonLeads.length,
    wonDays: wonLeads.map((l) => days(l.createdAt, l.wonAt)),
    avgDaysPerThousand: avg(paceLeads.map((l) => resolveWorkDays(l) / (l.revenue / 1000))),
    avgDaysPerThousandSample: paceLeads.length,
    paceDays: paceLeads.map((l) => resolveWorkDays(l) / (l.revenue / 1000)),
    avgDaysPerThousandByType,
    avgFollowupsOnWon: avg(followupCountsOnWon),
    avgFollowupsOnWonSample: followupCountsOnWon.length,
    followupWinRateByBucket,
  };
}

// reverse-engineers a take-home target into a lead volume: take-home implies
// a required revenue (via profit margin), revenue implies a job count (via
// average job value), and job count implies a lead count (via win rate)
function computeGoalPlan({ annualTakeHome, monthlyOverhead, winRatePercent, avgJobValue, profitMarginPercent }) {
  if (!(annualTakeHome > 0) || !(winRatePercent > 0) || !(avgJobValue > 0) || !(profitMarginPercent > 0)) {
    return null;
  }
  // job profit (the profit-margin cut of revenue) has to cover fixed
  // overhead — rent/bills, salaried staff like a project manager — before
  // anything left over becomes the owner's take-home, so both get divided
  // by the same margin to find the revenue required
  const annualOverhead = (monthlyOverhead > 0 ? monthlyOverhead : 0) * 12;
  const requiredRevenue = (annualTakeHome + annualOverhead) / (profitMarginPercent / 100);
  const jobsPerYear = requiredRevenue / avgJobValue;
  const leadsPerYear = jobsPerYear / (winRatePercent / 100);
  return {
    requiredRevenue,
    requiredRevenuePerMonth: requiredRevenue / 12,
    annualOverhead,
    jobsPerYear,
    jobsPerMonth: jobsPerYear / 12,
    leadsPerYear,
    leadsPerMonth: leadsPerYear / 12,
    leadsPerWeek: leadsPerYear / 52,
  };
}

// same math as computeGoalPlan, but reading straight off the saved settings
// (not in-progress draft inputs) — used anywhere that needs "the current
// goal" without an editing form attached, like the dashboard tile and the
// Goals page's read-only status view
function computeGoalPlanFromSettings(settings, myMetrics) {
  const takeHomeNum = Number(settings.goalMonthlyTakeHome) || 0;
  const overheadNum = Number(settings.goalMonthlyOverhead) || 0;
  const source = settings.goalDataSource;
  const missing = [];
  if (source === "mine") {
    if (!myMetrics.closeRateSample) missing.push("win rate");
    if (!myMetrics.avgWonRevenueSample) missing.push("average job value");
    if (!myMetrics.avgProfitMarginSample) missing.push("profit margin");
  }
  const inputs =
    source === "national"
      ? {
          winRatePercent: settings.goalNationalWinRate,
          avgJobValue: settings.goalNationalAvgJobValue,
          profitMarginPercent: settings.goalNationalProfitMargin,
        }
      : {
          winRatePercent: myMetrics.closeRate != null ? myMetrics.closeRate * 100 : null,
          avgJobValue: myMetrics.avgWonRevenue,
          profitMarginPercent: myMetrics.avgProfitMargin,
        };
  const plan =
    !missing.length && takeHomeNum > 0
      ? computeGoalPlan({ annualTakeHome: takeHomeNum * 12, monthlyOverhead: overheadNum, ...inputs })
      : null;
  return { plan, missing, takeHomeNum };
}

function fmtDays(n) {
  if (n == null) return "—";
  return `${n.toFixed(1)} days`;
}

function fmtPercent(n) {
  if (n == null) return "—";
  return `${Math.round(n * 100)}%`;
}

// ---- histogram bucketing, shared by every distribution chart below ----

// snaps a raw bucket width up to a "nice" 1/2/5-times-a-power-of-ten step,
// the same rounding a hand-drawn axis would use, so bucket edges read as
// round numbers ($5K, 10 days) instead of arbitrary fractions
function niceStep(raw) {
  if (!isFinite(raw) || raw <= 0) return 1;
  const exp = Math.floor(Math.log10(raw));
  const base = raw / Math.pow(10, exp);
  const niceBase = base <= 1 ? 1 : base <= 2 ? 2 : base <= 5 ? 5 : 10;
  return niceBase * Math.pow(10, exp);
}

function percentile(sortedNums, p) {
  const idx = (sortedNums.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedNums[lo];
  return sortedNums[lo] + (sortedNums[hi] - sortedNums[lo]) * (idx - lo);
}

// buckets purely off whatever range the actual data spans — no fixed
// dollar/day thresholds — so this reads right whether a business's jobs
// run $100–$1,000 or $20,000–$1.8M. Bucket width is sized off the 90th
// percentile rather than the true max: with a right-skewed spread (a
// handful of $30K remodels among a pile of $500 repairs, say), sizing off
// the absolute max would stretch every bucket wide enough to swallow the
// whole cluster into one bar. Anything past the 90th-percentile range
// lands in a final open-ended "+" bucket instead of distorting the rest.
function histogramBuckets(values, targetCount = 6) {
  const nums = (values || []).filter((n) => n != null && isFinite(n)).sort((a, b) => a - b);
  if (!nums.length) return [];

  const min = nums[0];
  const max = nums[nums.length - 1];
  if (max === min) return [{ min, max, count: nums.length, overflow: false }];

  const p90 = percentile(nums, 0.9);
  const coreMax = p90 > min ? p90 : max;
  const step = niceStep((coreMax - min) / targetCount);
  const startBucket = Math.floor(min / step) * step;
  const coreBucketCount = Math.max(1, Math.ceil((coreMax - startBucket) / step));

  const buckets = Array.from({ length: coreBucketCount }, (_, i) => ({
    min: startBucket + i * step,
    max: startBucket + (i + 1) * step,
    count: 0,
    overflow: false,
  }));

  const lastCoreBound = startBucket + coreBucketCount * step;
  const hasOverflow = max > lastCoreBound;
  if (hasOverflow) buckets.push({ min: lastCoreBound, max, count: 0, overflow: true });

  nums.forEach((n) => {
    if (hasOverflow && n > lastCoreBound) {
      buckets[buckets.length - 1].count++;
      return;
    }
    const idx = Math.min(coreBucketCount - 1, Math.floor((n - startBucket) / step));
    buckets[idx].count++;
  });

  return buckets;
}

function fmtMoneyShort(n) {
  if (n >= 1000) {
    const k = n / 1000;
    return `$${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return `$${Math.round(n)}`;
}

function fmtDaysBound(n) {
  return Number.isInteger(n) ? `${n}` : n.toFixed(1);
}

// drives both the metricsGrid render and each tile's info pop-up, so the
// number shown and the explanation of it can't drift apart
const METRIC_INFO = [
  {
    key: "closeRate",
    label: "Lead Win Rate",
    value: (m) => fmtPercent(m.closeRate),
    sub: (m) => (m.closeRateSample ? `${m.closeRateWon} won / ${m.closeRateSample} decided` : "no decided leads yet"),
    description:
      "Of every lead that reached a final outcome — won or lost — the share that ended up won. This includes all decided leads, whether or not an estimate was ever sent.",
    chart: (m) => (
      <ProportionBar
        segments={[
          { label: "Won", count: m.closeRateWon, color: COLORS.accent },
          { label: "Lost", count: m.closeRateLost, color: COLORS.rust },
        ]}
        note={
          m.totalLeads > m.closeRateSample
            ? `${m.totalLeads - m.closeRateSample} more lead${m.totalLeads - m.closeRateSample === 1 ? "" : "s"} still open, not counted yet`
            : null
        }
      />
    ),
  },
  {
    key: "estimateWinRate",
    label: "Estimate Win Rate",
    value: (m) => fmtPercent(m.estimateWinRate),
    sub: (m) =>
      m.estimateWinRateSample ? `${m.estimateWinRateWon} won / ${m.estimateWinRateSample} decided` : "no decided estimates yet",
    description:
      "Same idea as Lead Win Rate, but narrowed to leads that actually got a bid sent. It isolates how well pricing and follow-up close deals once a number is in the customer's hands, separate from how many leads make it to a bid at all.",
    chart: (m) => (
      <ProportionBar
        segments={[
          { label: "Won", count: m.estimateWinRateWon, color: COLORS.accent },
          { label: "Lost", count: m.estimateWinRateLost, color: COLORS.rust },
        ]}
      />
    ),
  },
  {
    key: "avgWonRevenue",
    label: "Average Job Value",
    value: (m) => (m.avgWonRevenue != null ? fmtCurrency(m.avgWonRevenue) : "—"),
    sub: (m) => (m.avgWonRevenueSample ? `across ${m.avgWonRevenueSample} won jobs` : "no won leads with revenue yet"),
    description:
      "The average revenue on jobs that were won and have a revenue amount entered. A single average can be misleading here — a $500 repair, a $2,000 gutter job, and a $30,000 remodel can blend into one number that doesn't look like any real job. The chart below shows how won jobs actually cluster by size.",
    chart: (m) => (
      <Histogram buckets={histogramBuckets(m.wonRevenues)} formatBound={fmtMoneyShort} unitLabel="Won jobs by revenue" />
    ),
  },
  {
    key: "avgRevenuePerLead",
    label: "Revenue per Lead",
    value: (m) => (m.avgRevenuePerLead != null ? fmtCurrency(m.avgRevenuePerLead) : "—"),
    sub: () => "blends win rate + deal size",
    description:
      "Total revenue from won jobs divided by every lead in the group — won, lost, or still open. Unlike Average Job Value, this factors in how many leads actually convert, so it reflects what a typical incoming lead is worth to the business.",
    chart: (m) => (
      <ComparisonBars
        items={[
          { label: "Average Job Value (won jobs only)", value: m.avgWonRevenue || 0, formatted: m.avgWonRevenue != null ? fmtCurrency(m.avgWonRevenue) : "—" },
          { label: "Revenue per Lead (every lead)", value: m.avgRevenuePerLead || 0, formatted: m.avgRevenuePerLead != null ? fmtCurrency(m.avgRevenuePerLead) : "—" },
        ]}
      />
    ),
  },
  {
    key: "avgDaysNewToBid",
    label: "Time to Estimate",
    value: (m) => fmtDays(m.avgDaysNewToBid),
    sub: (m) => (m.avgDaysNewToBidSample ? `across ${m.avgDaysNewToBidSample} estimates` : "no bids sent yet"),
    description:
      "The average number of days between a lead coming in and an estimate being sent. Shorter is better — it measures how quickly leads get a bid in hand.",
    chart: (m) => (
      <Histogram buckets={histogramBuckets(m.bidDays)} formatBound={fmtDaysBound} unitLabel="Days from lead to bid sent" />
    ),
  },
  {
    key: "avgDaysNewToWon",
    label: "Sales Cycle",
    value: (m) => fmtDays(m.avgDaysNewToWon),
    sub: (m) => (m.avgDaysNewToWonSample ? `across ${m.avgDaysNewToWonSample} won jobs` : "no won leads yet"),
    description:
      "The average number of days between a lead coming in and the job being won. Covers the whole sales process end to end, not just the estimate step.",
    chart: (m) => (
      <Histogram buckets={histogramBuckets(m.wonDays)} formatBound={fmtDaysBound} unitLabel="Days from lead to won" />
    ),
  },
  {
    key: "avgDaysPerThousand",
    label: "Workdays per $1K",
    value: (m) => (m.avgDaysPerThousand != null ? `${m.avgDaysPerThousand.toFixed(2)} days` : "—"),
    sub: (m) =>
      m.avgDaysPerThousandSample
        ? `per $1,000 completed revenue, ${m.avgDaysPerThousandSample} jobs`
        : "no completed jobs with start date + revenue yet",
    description:
      "A build-pace measure: how many workdays it takes on average to complete $1,000 of job revenue, based on completed jobs with a start date, completion date (or a manual work-days entry), and revenue. Lower means more revenue completed per day worked.",
    chart: (m) => (
      <Histogram buckets={histogramBuckets(m.paceDays, 5)} formatBound={fmtDaysBound} unitLabel="Workdays per $1,000, by completed job" />
    ),
  },
  {
    key: "avgFollowupsOnWon",
    label: "Follow-up Effectiveness",
    value: (m) => (m.avgFollowupsOnWon != null ? m.avgFollowupsOnWon.toFixed(1) : "—"),
    sub: (m) =>
      m.avgFollowupsOnWonSample
        ? `avg follow-ups on ${m.avgFollowupsOnWonSample} won job${m.avgFollowupsOnWonSample === 1 ? "" : "s"}`
        : "no won jobs with a bid sent yet",
    description:
      "How many times a lead typically gets followed up with (logged from the Bid Sent stage) before the job is won, and — below — how the win rate changes by follow-up count. Scoped to leads that got a bid sent and reached a decision (won or lost), since that's the only window follow-ups get logged in.",
    chart: (m) =>
      m.followupWinRateByBucket.length ? (
        <ComparisonBars
          items={m.followupWinRateByBucket.map((b) => ({
            label: `${b.key} follow-up${b.key === "1" ? "" : "s"}`,
            value: b.winRate != null ? b.winRate * 100 : 0,
            formatted: b.winRate != null ? `${fmtPercent(b.winRate)} (${b.won}/${b.decided})` : "—",
          }))}
        />
      ) : (
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>Not enough data yet.</div>
      ),
  },
];

// bucketed distribution chart — used for every metric where the average
// alone hides how spread out the underlying jobs/leads actually are
function Histogram({ buckets, formatBound, unitLabel }) {
  if (!buckets.length) {
    return <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>Not enough data yet.</div>;
  }
  const maxCount = Math.max(...buckets.map((b) => b.count), 1);
  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 110, borderBottom: `1px solid ${COLORS.border}` }}>
        {buckets.map((b, i) => (
          <div
            key={i}
            style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}
          >
            <div style={{ fontFamily: FONT_UTIL, fontSize: 10.5, color: COLORS.muted, marginBottom: 2, minHeight: 13 }}>
              {b.count > 0 ? b.count : ""}
            </div>
            <div
              style={{
                width: "100%",
                maxWidth: 24,
                height: b.count > 0 ? `${Math.max((b.count / maxCount) * 100, 4)}%` : 2,
                background: b.count > 0 ? COLORS.accent : COLORS.border,
                borderRadius: "4px 4px 0 0",
              }}
            />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
        {buckets.map((b, i) => (
          <div key={i} style={{ flex: 1, textAlign: "center", fontFamily: FONT_UTIL, fontSize: 9.5, color: COLORS.muted }}>
            {b.overflow ? `${formatBound(b.min)}+` : `${formatBound(b.min)}–${formatBound(b.max)}`}
          </div>
        ))}
      </div>
      {unitLabel && (
        <div style={{ marginTop: 10, fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted }}>{unitLabel}</div>
      )}
    </div>
  );
}

// two-segment won/lost bar — used for the win-rate metrics
function ProportionBar({ segments, note }) {
  const total = segments.reduce((s, seg) => s + seg.count, 0);
  if (!total) {
    return <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>Not enough data yet.</div>;
  }
  return (
    <div>
      <div style={{ display: "flex", height: 28, borderRadius: 6, overflow: "hidden", gap: 2 }}>
        {segments
          .filter((seg) => seg.count > 0)
          .map((seg) => (
            <div key={seg.label} style={{ width: `${(seg.count / total) * 100}%`, background: seg.color }} />
          ))}
      </div>
      <div style={{ display: "flex", gap: 14, marginTop: 10, flexWrap: "wrap" }}>
        {segments.map((seg) => (
          <div key={seg.label} style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 9, height: 9, borderRadius: 2, background: seg.color, flexShrink: 0 }} />
            <span style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.ink }}>
              {seg.label}: {seg.count} ({Math.round((seg.count / total) * 100)}%)
            </span>
          </div>
        ))}
      </div>
      {note && <div style={{ marginTop: 8, fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted }}>{note}</div>}
    </div>
  );
}

// side-by-side magnitude bars — used to show how two related dollar
// figures compare (e.g. per-won-job vs per-lead)
function ComparisonBars({ items }) {
  const max = Math.max(...items.map((it) => it.value || 0), 1);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {items.map((it) => (
        <div key={it.label}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 8,
              fontFamily: FONT_UTIL,
              fontSize: 12,
              color: COLORS.muted,
              marginBottom: 3,
            }}
          >
            <span>{it.label}</span>
            <span style={{ color: COLORS.ink, fontWeight: 600 }}>{it.formatted}</span>
          </div>
          <div style={{ height: 10, borderRadius: 5, background: COLORS.surfaceMuted, overflow: "hidden" }}>
            <div
              style={{
                width: `${Math.max(4, ((it.value || 0) / max) * 100)}%`,
                height: "100%",
                background: COLORS.accent,
                borderRadius: 5,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// best-effort last name for alphabetical sorting — takes the final word of
// a multi-word name, falling back to the whole name for a single-word one
// (a company name, a first name only, etc.)
function lastNameOf(name) {
  const parts = String(name || "").trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0] || "";
}

// turn-by-turn directions link for a customer address, in whichever app
// this device is set to prefer (see the once-ever MapsPreferenceModal
// prompt and the toggle in Account) — defaults to Apple Maps, matching
// this app's original hardcoded behavior, until a device answers otherwise
function mapsHref(address, preference) {
  const encoded = encodeURIComponent(address);
  return preference === "google"
    ? `https://www.google.com/maps/dir/?api=1&destination=${encoded}`
    : `https://maps.apple.com/?daddr=${encoded}`;
}

function sourceLabel(lead) {
  if (!lead.source) return null;
  if (lead.source === "other") return lead.sourceOther ? `Other — ${lead.sourceOther}` : "Other";
  if (lead.source === "website") return lead.sourceOther ? `Website Form — ${lead.sourceOther}` : "Website Form";
  const s = SOURCES.find((s) => s.key === lead.source);
  return s ? s.label : lead.source;
}

function fmtDateOnly(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

// for timestamps that are really just a calendar date stored as UTC
// midnight (completedAt) — formatting in the viewer's local timezone would
// show the day before for anyone west of UTC
function fmtDateOnlyUTC(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function fmtDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// <input type="datetime-local"> wants "YYYY-MM-DDTHH:MM" in local time, with
// no timezone suffix — build it from the local field values, not toISOString
// (which would shift to UTC and drift the displayed time)
function isoToDateTimeLocal(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
}

function startOfWeek(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - x.getDay()); // back to Sunday
  return x;
}

// buckets a timestamp into the week/month/year it falls in, for the History
// view's per-period breakdown — shared so every event type (new lead, bid
// sent, lost, won, completed, paid) lands in the period it actually
// happened in, not whatever period the lead as a whole gets filed under
function periodInfo(dateStr, granularity) {
  const d = new Date(dateStr);
  if (granularity === "week") {
    const ws = startOfWeek(d);
    const we = new Date(ws);
    we.setDate(we.getDate() + 6);
    return {
      key: ws.toISOString().slice(0, 10),
      label: `${ws.toLocaleDateString(undefined, { month: "short", day: "numeric" })} – ${we.toLocaleDateString(
        undefined,
        { month: "short", day: "numeric", year: "numeric" }
      )}`,
      sortDate: ws,
    };
  }
  if (granularity === "year") {
    return { key: `${d.getFullYear()}`, label: `${d.getFullYear()}`, sortDate: new Date(d.getFullYear(), 0, 1) };
  }
  return {
    key: `${d.getFullYear()}-${d.getMonth()}`,
    label: d.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
    sortDate: new Date(d.getFullYear(), d.getMonth(), 1),
  };
}

function startOfMonth(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(1);
  return x;
}

// "YYYY-MM" in the device's local calendar — deliberately not
// toISOString().slice(0, 7), which is UTC and so flips to the next month
// hours before local midnight on the last day of the month (the business
// runs on Mountain time, well behind UTC)
function localMonthKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function endOfWeek(d) {
  const x = startOfWeek(d);
  x.setDate(x.getDate() + 6);
  x.setHours(23, 59, 59, 999);
  return x;
}

function endOfMonth(d) {
  const x = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  x.setHours(23, 59, 59, 999);
  return x;
}

function addYears(d, n) {
  const x = new Date(d);
  x.setFullYear(x.getFullYear() + n);
  return x;
}

// local YYYY-MM-DD for <input type="date">, avoiding UTC-shift bugs from toISOString()
function toDateInputValue(d) {
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 10);
}

function fmtRangeDate(d) {
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function fmtRelativeTime(iso) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return fmtRangeDate(new Date(iso));
}

const BACKUP_TIERS = [
  { key: "active", label: "While app is in use (every 2 min)" },
  { key: "fixed", label: "Morning & evening (6:55am / 11pm)" },
  { key: "hourly", label: "Hourly" },
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
];

function fmtBackupDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtCurrency(n) {
  if (!n && n !== 0) return "—";
  return n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

// which leads contributed to a period's received/won/earned numbers — shared
// by the This week/This month cards and the "Look back" panel
// end is optional — omit it (pass null) for an open-ended "start through
// right now" range. An explicit upper bound of `new Date()` looks
// equivalent, but isn't: it pins the range to whatever the *device's own
// clock* reads at the moment the drilldown is opened, and a lead's wonAt
// (or createdAt/paidAt) is stamped from the *server's* clock at the moment
// the action happened. Any drift between the two — a phone's clock running
// a few minutes slow is common — makes an entry that's genuinely inside
// "this week" look like it's from slightly after "now" and silently drops
// it from the list, while the dashboard tile's own total (which has never
// bounded above) still counts it. Matching that same "no upper bound"
// behavior here is what keeps the drilldown's total in sync with the tile
// that opened it.
function breakdownForRange(allLeads, start, end) {
  const inRange = (iso) => {
    if (!iso) return false;
    const d = new Date(iso);
    return d >= start && (end == null || d <= end);
  };
  const all = allLeads || [];
  return {
    received: all.filter((l) => inRange(l.createdAt)),
    won: all.filter((l) => inRange(l.wonAt)),
    earned: all.filter((l) => inRange(l.paidAt)),
  };
}

export default function AppWithBoundary() {
  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ ...shell, alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 18, marginBottom: 8 }}>
            The board hit a snag
          </div>
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13, marginBottom: 16, maxWidth: 320 }}>
            Something went wrong while loading. Reloading usually fixes it — if it keeps happening, let me know what
            this says:
          </div>
          <div
            style={{
              fontFamily: FONT_UTIL,
              fontSize: 11,
              color: COLORS.rust,
              background: "#FBEAE7",
              border: "1px solid #F0C9C2",
              borderRadius: 8,
              padding: 12,
              maxWidth: 340,
              wordBreak: "break-word",
            }}
          >
            {String(this.state.error && this.state.error.message)}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// header hamburger menu — houses Settings (owner-only) and Account, so the
// primary header actions (Home/History/notifications) can stay prominent
// without crowding in two more icon buttons
function HeaderMenu({ editable, onOpenSettings, onOpenContacts, onOpenPayroll, onOpenAccount, btnStyle = headerIconBtn, iconSize = 20, iconColor = COLORS.surface, label }) {
  const [open, setOpen] = useState(false);

  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen((v) => !v)} style={btnStyle} aria-label="Menu">
        <Menu size={iconSize} color={iconColor} strokeWidth={2} />
        {label && <span style={headerTileLabel}>{label}</span>}
      </button>
      {open && (
        <>
          <div style={moreMenuScrim} onClick={() => setOpen(false)} />
          <div style={moreMenuPopover}>
            {editable && (
              <button
                onClick={() => {
                  setOpen(false);
                  onOpenContacts();
                }}
                style={moreMenuItem}
              >
                Contacts
              </button>
            )}
            {editable && onOpenPayroll && (
              <button
                onClick={() => {
                  setOpen(false);
                  onOpenPayroll();
                }}
                style={moreMenuItem}
              >
                Employees & Payroll
              </button>
            )}
            {editable && (
              <button
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                style={moreMenuItem}
              >
                Settings
              </button>
            )}
            <button
              onClick={() => {
                setOpen(false);
                onOpenAccount();
              }}
              style={moreMenuItem}
            >
              Account
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [role, setRole] = useState(null); // null = not signed in on this device
  // an employee login ({ id, name }) — kept apart from `role` on purpose so
  // none of the board's role-gated loading ever runs for an employee
  const [employeeMe, setEmployeeMe] = useState(null);
  const [showPayroll, setShowPayroll] = useState(false);
  // per-device, not part of the shared settings — "google" | "apple", read
  // from localStorage once at mount and updated in state alongside it so an
  // address link re-renders with the new href the instant it changes
  const [mapsPreference, setMapsPreferenceState] = useState(
    () => localStorage.getItem("rhxMapsPreference") || "apple"
  );
  const setMapsPreference = (value) => {
    localStorage.setItem("rhxMapsPreference", value);
    setMapsPreferenceState(value);
  };
  const [leads, setLeads] = useState(null); // null = loading
  const [activeStage, setActiveStage] = useState("new");
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState("");
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showLeadSearch, setShowLeadSearch] = useState(false);
  const [view, setView] = useState("dashboard"); // 'dashboard' | 'goals' | 'metrics' | 'board' | 'archive' | 'warranty' | 'contacts' | 'calendar' | 'appointments' | 'schedule'
  const [warrantyRequests, setWarrantyRequests] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [showLookback, setShowLookback] = useState(false);
  const [lookbackStart, setLookbackStart] = useState("");
  const [lookbackEnd, setLookbackEnd] = useState("");
  const [highlightedLeadId, setHighlightedLeadId] = useState(null);
  const [profileLeadId, setProfileLeadId] = useState(null);
  const [drilldown, setDrilldown] = useState(null); // { title, range: [start, end] } | null
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  // result of the Google Drive sign-in round trip (?drive=connected|failed|…)
  const [driveResult, setDriveResult] = useState("");
  const [settings, setSettings] = useState({
    overheadPercent: 13,
    goalMonthlyTakeHome: 0,
    goalMonthlyOverhead: 0,
    goalDataSource: "national",
    goalNationalWinRate: 25,
    goalNationalAvgJobValue: 9500,
    goalNationalProfitMargin: 24,
    goalMonthConfirmed: "",
    popupPushEnabled: true,
    popupGoalEnabled: true,
    popupWarrantyEnabled: true,
    popupMissingInfoEnabled: true,
    popupMapsEnabled: true,
    materialSuppliers: [],
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [reportLead, setReportLead] = useState(null);
  const [showBackupsModal, setShowBackupsModal] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [showPushPrompt, setShowPushPrompt] = useState(false);
  const [showGoalPrompt, setShowGoalPrompt] = useState(false);
  const [showMapsPrompt, setShowMapsPrompt] = useState(false);
  const [showWarrantyAlert, setShowWarrantyAlert] = useState(false);
  const [warrantyLoaded, setWarrantyLoaded] = useState(false);
  const [warrantyAlertDelayElapsed, setWarrantyAlertDelayElapsed] = useState(false);
  const [managerPromptLead, setManagerPromptLead] = useState(null);
  // "Anderson is #3 in line for My Crew, starts Tue": shown right after a
  // win so it's obvious the job's already on the schedule, no step to do
  const [placedToast, setPlacedToast] = useState(null);
  const announcePlacement = (id) => {
    api
      .getSchedule()
      .then((d) => {
        const visits = d.jobs.filter((j) => j.leadId === id).sort((a, b) => a.start.localeCompare(b.start));
        if (!visits.length) return;
        const crewName = (cid) => d.crews.find((c) => c.id === cid)?.name || "";
        setPlacedToast({
          id,
          name: visits[0].name,
          today: d.today,
          visits: visits.map((v) => ({ label: v.label, crew: crewName(v.crewId), position: v.position, start: v.start })),
        });
      })
      .catch(() => {});
  };
  useEffect(() => {
    if (!placedToast) return;
    const t = setTimeout(() => setPlacedToast(null), 9000);
    return () => clearTimeout(t);
  }, [placedToast]);
  const [payeesPromptLead, setPayeesPromptLead] = useState(null);
  const [showMissingInfoAlert, setShowMissingInfoAlert] = useState(false);
  const bootHtmlRef = useRef(null);
  // bumped by every leads/warranty mutation so a slower-resolving fetch
  // issued before that mutation can tell it's now stale and skip applying
  // — otherwise a periodic auto-refresh (or one triggered by the tab
  // regaining focus) that happens to be in flight when an edit commits can
  // land after the edit's own confirmed update and silently overwrite it
  // with pre-edit data
  const leadsVersionRef = useRef(0);
  const warrantyVersionRef = useRef(0);
  const lastLeadsJsonRef = useRef("");
  const lastWarrantyJsonRef = useRef("");
  const pushPromptCheckedRef = useRef(false);
  const goalPromptCheckedRef = useRef(false);
  const mapsPromptCheckedRef = useRef(false);
  const mapsPromptShowingRef = useRef(false);
  const warrantyAlertShownRef = useRef(false);
  const missingInfoAlertShownRef = useRef(false);
  const showPushPromptRef = useRef(false);
  const showGoalPromptRef = useRef(false);
  const editable = role === "owner";

  // installed PWAs get suspended in the background instead of reloading, so
  // a device can sit on a build from days ago until it's force-quit — check
  // whether a newer index.html has been deployed both whenever the app
  // comes back to the foreground AND on a standing timer (a device that's
  // simply left open, never backgrounded, would otherwise never see a
  // shipped fix — exactly the scenario that made an already-fixed bug look
  // like it was still broken), and offer a tap-to-refresh rather than
  // leaving stale UI/logic up until a force-quit
  useEffect(() => {
    const fetchIndexHtml = () => fetch("/", { cache: "no-store" }).then((r) => r.text());
    fetchIndexHtml()
      .then((html) => {
        bootHtmlRef.current = html;
      })
      .catch(() => {});

    const checkForUpdate = () => {
      if (!bootHtmlRef.current) return;
      fetchIndexHtml()
        .then((html) => {
          if (html !== bootHtmlRef.current) setUpdateAvailable(true);
        })
        .catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") checkForUpdate();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") checkForUpdate();
    }, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (window.location.pathname.startsWith("/share/")) return;
    (async () => {
      try {
        const me = await api.me();
        if (me.role === "employee") setEmployeeMe(me.employee);
        else setRole(me.role);
      } catch {
        setRole(null);
      } finally {
        setAuthChecked(true);
      }
    })();
  }, []);

  const loadLeads = useCallback(async () => {
    const version = leadsVersionRef.current;
    try {
      const data = await api.listLeads();
      if (leadsVersionRef.current !== version) return; // an edit/move/etc. raced ahead of this fetch — don't clobber it
      // the 30s background poll (below) re-fetches even when nothing
      // changed — skip the state update in that case so it doesn't hand
      // every list/card a fresh array/object identity and force a
      // needless re-render (which is what was making the app visibly
      // "jerk" every 30s while someone was mid-scroll or mid-edit)
      const json = JSON.stringify(data);
      if (json !== lastLeadsJsonRef.current) {
        lastLeadsJsonRef.current = json;
        setLeads(data);
      }
      setError("");
    } catch {
      if (leadsVersionRef.current !== version) return;
      setError("Couldn't load your saved leads.");
      // don't blank out a board that already loaded successfully — a
      // transient failure (deploy restart, brief network blip) shouldn't
      // make leads appear to vanish; only fall back to empty on a first
      // load that never succeeded
      setLeads((prev) => (prev === null ? [] : prev));
    }
  }, []);

  useEffect(() => {
    if (role) loadLeads();
  }, [role, loadLeads]);

  const loadWarrantyRequests = useCallback(async () => {
    const version = warrantyVersionRef.current;
    try {
      const data = await api.listWarrantyRequests();
      if (warrantyVersionRef.current !== version) return;
      const json = JSON.stringify(data);
      if (json !== lastWarrantyJsonRef.current) {
        lastWarrantyJsonRef.current = json;
        setWarrantyRequests(data);
      }
    } catch {
      // keep whatever was already loaded rather than blanking the badge/list
      // on a transient failure
    } finally {
      setWarrantyLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (role) loadWarrantyRequests();
  }, [role, loadWarrantyRequests]);

  // owner-only address book — never fetched for a viewer session, so it
  // never even reaches a device signed in as the project manager
  const loadContacts = useCallback(async () => {
    if (role !== "owner") return;
    try {
      const data = await api.listContacts();
      setContacts(data);
    } catch {
      // keep whatever was already loaded on a transient failure
    }
  }, [role]);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  const loadSettings = useCallback(async () => {
    try {
      const data = await api.getSettings();
      setSettings(data);
    } catch {
      // keep the default already in state
    } finally {
      setSettingsLoaded(true);
    }
  }, []);

  // shared by the Settings modal and the income-goal panel, so both stay in
  // sync with whichever one last saved
  const saveSettings = async (patch) => {
    const updated = await api.updateSettings(patch);
    setSettings(updated);
    return updated;
  };

  // called from the materials-ordered picker when the supplier someone used
  // isn't on the list yet — persists it for every future job, not just this one
  const addMaterialSupplier = async (name) => {
    const { materialSuppliers } = await api.addMaterialSupplier(name);
    setSettings((prev) => ({ ...prev, materialSuppliers }));
    return materialSuppliers;
  };

  const setMonthlyGoalFromPrompt = async (amount) => {
    await saveSettings({ goalMonthlyTakeHome: amount });
    setShowGoalPrompt(false);
    setView("goals");
  };

  useEffect(() => {
    if (role) loadSettings();
  }, [role, loadSettings]);

  // offer to enable push the first time the app is ever opened on a device
  // — runs once (guarded by the ref, not just the effect deps, since `leads`
  // changes on every refresh) and only if push hasn't already been decided
  // one way or the other. Marks itself "seen" the moment the prompt is
  // shown, not on a particular button, so it never nags again regardless of
  // how the prompt gets dismissed (Enable, Not now, tap-outside, back-gesture)
  useEffect(() => {
    if (pushPromptCheckedRef.current) return;
    if (!role || leads === null || !settingsLoaded) return;
    pushPromptCheckedRef.current = true;
    if (!settings.popupPushEnabled) return;
    if (!pushSupported()) return;
    if (localStorage.getItem("rhxPushPromptSeen")) return;
    getPushSubscription()
      .then((sub) => {
        if (sub) return;
        localStorage.setItem("rhxPushPromptSeen", "1");
        setShowPushPrompt(true);
      })
      .catch(() => {});
  }, [role, leads, settingsLoaded, settings.popupPushEnabled]);

  useEffect(() => {
    showPushPromptRef.current = showPushPrompt;
  }, [showPushPrompt]);

  // keeps an already-subscribed device's role current on the server every
  // time the app opens — see syncPushSubscriptionRole for why this matters.
  // ensurePushSubscription covers the other failure mode: a subscription
  // that silently died after permission was already granted, which
  // otherwise had no way to ever get fixed (the enable prompt only offers
  // once per device) — see its own comment for why.
  useEffect(() => {
    if (role) {
      syncPushSubscriptionRole();
      ensurePushSubscription();
    }
  }, [role]);

  // owner-only monthly ritual: every time the app opens (not just once) in
  // a calendar month whose goal hasn't been confirmed yet, prompt for that
  // month's take-home goal. Driven by the server's goalMonthConfirmed
  // (stamped whenever the take-home is saved, from either this prompt or
  // the regular Income Goal panel) rather than a local "seen" flag, so it
  // keeps asking on every open — across devices — until an actual number
  // is set, not just until the prompt has been shown once. Delayed so it
  // doesn't stack on top of the once-ever push prompt on the rare session
  // where both would otherwise fire together — the push flow is fully
  // async (a service-worker subscription lookup) but settles well within
  // this delay in practice
  useEffect(() => {
    if (goalPromptCheckedRef.current) return;
    if (!role || leads === null || !settingsLoaded) return;
    if (role !== "owner") return;
    goalPromptCheckedRef.current = true;
    if (!settings.popupGoalEnabled) return;
    const monthKey = localMonthKey();
    if (settings.goalMonthConfirmed === monthKey) return;
    // deliberately no cleanup here — `leads` (a dependency) can get a new
    // array reference again shortly after mount, which would re-run this
    // effect; a clearTimeout cleanup would cancel the pending timeout right
    // as the ref-guard above silently blocks it from ever being rescheduled
    setTimeout(() => {
      if (showPushPromptRef.current) return;
      setShowGoalPrompt(true);
    }, 1200);
  }, [role, leads, settingsLoaded, settings.goalMonthConfirmed, settings.popupGoalEnabled]);

  useEffect(() => {
    showGoalPromptRef.current = showGoalPrompt;
  }, [showGoalPrompt]);

  // once ever per device (any role), ask which app to open turn-by-turn
  // directions in. Reactive on the push/goal prompts' own live state (not a
  // one-shot delayed snapshot of it) so this actually gets its turn once
  // they close, however long that takes — a fixed-delay check would mean a
  // push prompt still sitting open past that delay (the normal case, since
  // it waits on an actual person to read and tap it) silently skips this for
  // the whole session, deferring it to a reload that a PWA left running for
  // days might never get. Also waits for warrantyAlertDelayElapsed, the
  // same "push/goal have had time to resolve" signal the warranty alert
  // below uses, so this doesn't jump the gun before push's async
  // subscription check has even had a chance to flip showPushPrompt true.
  // mapsPromptShowingRef is set synchronously (unlike the showMapsPrompt
  // state, which lags a render behind) so the warranty effect below —
  // which runs after this one every commit, same as every other hook in
  // this component — can reliably see "maps just claimed this turn" even
  // on the very commit both effects become eligible at once.
  useEffect(() => {
    if (mapsPromptCheckedRef.current) return;
    if (!role || leads === null || !settingsLoaded || !warrantyAlertDelayElapsed) return;
    if (showPushPrompt || showGoalPrompt) return;
    mapsPromptCheckedRef.current = true;
    if (!settings.popupMapsEnabled) return;
    if (localStorage.getItem("rhxMapsPromptSeen")) return;
    mapsPromptShowingRef.current = true;
    localStorage.setItem("rhxMapsPromptSeen", "1");
    setShowMapsPrompt(true);
  }, [role, leads, settingsLoaded, warrantyAlertDelayElapsed, settings.popupMapsEnabled, showPushPrompt, showGoalPrompt]);

  // must clear mapsPromptShowingRef here too, not just the state — otherwise
  // the warranty-alert effect's synchronous ref check above would see it
  // stuck true forever and never show again this session
  const closeMapsPrompt = useCallback(() => {
    mapsPromptShowingRef.current = false;
    setShowMapsPrompt(false);
  }, []);

  // gives the push/goal prompts (which fire on their own 1200ms delay) a
  // head start before the warranty alert gets a turn — set once per mount,
  // deliberately not re-triggered by anything else
  useEffect(() => {
    const t = setTimeout(() => setWarrantyAlertDelayElapsed(true), 1800);
    return () => clearTimeout(t);
  }, []);

  // owner-only: once per app open, after the warranty-request alert (if any)
  // is exited, nudge to fill in phone/email/address on leads that are
  // missing them — a plain "Close" popup, no other action
  const maybeShowMissingInfoAlert = useCallback(() => {
    if (missingInfoAlertShownRef.current) return;
    if (role !== "owner" || leads === null || !settingsLoaded) return;
    missingInfoAlertShownRef.current = true;
    if (!settings.popupMissingInfoEnabled) return;
    const missing = leads.filter(
      (l) => !l.archived && l.stage !== "lost" && (!l.phone || !l.email || !l.address)
    );
    if (missing.length > 0) setShowMissingInfoAlert(true);
  }, [role, leads, settingsLoaded, settings.popupMissingInfoEnabled]);

  // every time the app opens (any role), if there's at least one unresolved
  // warranty request, prompt for it — unlike the monthly goal prompt this
  // has no "confirmed" state to suppress it, since simply having the app
  // open doesn't resolve a warranty request; it keeps showing once per
  // session for as long as anything is still open. Re-checks (rather than a
  // one-shot check) whenever the other auto-popups' state changes, so a
  // goal/push/maps prompt that's still open at the 1800ms mark doesn't
  // permanently suppress this for the rest of the session — it fires as
  // soon as they clear instead
  useEffect(() => {
    if (warrantyAlertShownRef.current) return;
    if (!role || !warrantyLoaded || !warrantyAlertDelayElapsed || !settingsLoaded) return;
    if (showPushPrompt || showGoalPrompt || showMapsPrompt || mapsPromptShowingRef.current) return;
    const stillOpen = settings.popupWarrantyEnabled
      ? warrantyRequests.filter((w) => w.stage !== "resolved").length
      : 0;
    if (stillOpen === 0) {
      // no warranty popup this session (either nothing's open, or the
      // toggle is off) — the missing-customer-info alert would otherwise
      // wait forever for a "warranty popup exited" event that's never
      // coming, so give it its turn right here instead
      maybeShowMissingInfoAlert();
      return;
    }
    warrantyAlertShownRef.current = true;
    setShowWarrantyAlert(true);
  }, [
    role,
    warrantyLoaded,
    warrantyAlertDelayElapsed,
    settingsLoaded,
    settings.popupWarrantyEnabled,
    warrantyRequests,
    showPushPrompt,
    showGoalPrompt,
    showMapsPrompt,
    maybeShowMissingInfoAlert,
  ]);

  // light auto-refresh while the app is actually visible, so a PWA left
  // open in the background doesn't keep showing stale data — pauses when
  // backgrounded and refetches immediately the moment it's foregrounded
  useEffect(() => {
    if (!role) return;
    let interval = null;
    const refresh = () => {
      loadLeads();
      loadWarrantyRequests();
    };
    const start = () => {
      if (interval) return;
      refresh();
      interval = setInterval(refresh, 30000);
    };
    const stop = () => {
      if (interval) clearInterval(interval);
      interval = null;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? start() : stop());
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [role, loadLeads, loadWarrantyRequests]);

  const navigateToLead = useCallback(
    (leadId) => {
      const lead = (leads || []).find((l) => l.id === leadId);
      if (!lead) return;
      setView(lead.archived ? "archive" : "board");
      if (!lead.archived) setActiveStage(lead.stage);
      setHighlightedLeadId(leadId);
    },
    [leads]
  );

  const [warrantyFocus, setWarrantyFocus] = useState(null); // { stage, token } | null

  const openWarrantyFromCalendar = useCallback(() => {
    setWarrantyFocus({ stage: "scheduled", token: Date.now() });
    setView("warranty");
  }, []);

  // coming back from Google's consent screen — reopen Settings on the Drive
  // section's result and tidy the URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("drive");
    if (!result) return;
    setDriveResult(result);
    setShowSettingsModal(true);
    params.delete("drive");
    const rest = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (rest ? `?${rest}` : ""));
  }, []);

  // deep-link from a push notification tap: either this window is opened
  // fresh with ?lead=<id>, or the service worker posts a message to an
  // already-open tab it just focused
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const leadId = params.get("lead");
    if (leadId && leads) {
      navigateToLead(leadId);
      if (leads.some((l) => l.id === leadId)) setProfileLeadId(leadId);
      params.delete("lead");
      const rest = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (rest ? `?${rest}` : ""));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event) => {
      if (event.data && event.data.type === "OPEN_LEAD" && event.data.leadId) {
        navigateToLead(event.data.leadId);
        setProfileLeadId(event.data.leadId);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [navigateToLead]);

  useEffect(() => {
    if (!highlightedLeadId) return;
    const el = document.getElementById(`lead-${highlightedLeadId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = setTimeout(() => setHighlightedLeadId(null), 2500);
    return () => clearTimeout(t);
  }, [highlightedLeadId]);

  const handleLogin = async (passcode) => {
    const res = await api.login(passcode); // throws on a bad passcode
    if (res.role === "employee") {
      setEmployeeMe(res.employee);
      return;
    }
    setRole(res.role);
    setShowAccountModal(false);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // clearing local state below still logs this device out either way
    }
    setRole(null);
    setEmployeeMe(null);
    setShowPayroll(false);
    leadsVersionRef.current++;
    setLeads(null);
    setShowAccountModal(false);
  };

  const enablePushFromPrompt = async () => {
    await enablePush();
    setShowPushPrompt(false);
  };

  const addLead = async (name, job, phone, email, source, sourceOther, insurance) => {
    if (!name.trim() || !source) return;
    try {
      const lead = await api.addLead({ name, job, phone, email, source, sourceOther, insurance: !!insurance });
      leadsVersionRef.current++;
      setLeads((prev) => [lead, ...(prev || [])]);
      setShowAdd(false);
      setActiveStage(lead.stage === "insurance" ? "insurance" : "new");
      setView("board");
      setError("");
      loadContacts();
    } catch {
      setError("Couldn't add that lead — try again.");
    }
  };

  const moveLead = async (id, stage, date, revert, workDays) => {
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        // stamp completedAt optimistically on a forward move to Completed so
        // the job lands in its sorted spot right away instead of jumping
        // once the server responds
        if (!revert && stage === "completed") {
          const completedAt = date ? `${date}T00:00:00.000Z` : new Date().toISOString();
          return { ...l, stage, completedAt };
        }
        return { ...l, stage };
      })
    );
    try {
      const updated = await api.moveLead(id, stage, date, revert, workDays);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
      // just marked won — prompt for who's managing the job (skippable);
      // also what decides whether Dave gets the "Lead won!" push, see
      // saveJobManager below
      if (!revert && stage === "won") {
        setManagerPromptLead(updated);
        announcePlacement(id);
      }
      // just scheduled — prompt to add any subs/PM being paid on this job
      // and what they're owed (skippable); owner-only, same as every other
      // payment action
      if (!revert && stage === "scheduled" && editable) setPayeesPromptLead(updated);
    } catch {
      setError("Couldn't save that move — try again.");
      loadLeads();
    }
  };

  // resolves the job-manager prompt, whether a name was actually picked or
  // it was skipped
  const saveJobManager = async (id, manager) => {
    setManagerPromptLead(null);
    if (!manager) return;
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, manager } : l)));
    try {
      const updated = await api.editLead(id, { manager });
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
    } catch {
      setError("Couldn't save the job manager — try again.");
      loadLeads();
    }
  };

  const deleteContact = async (id) => {
    const prevContacts = contacts;
    setContacts((prev) => prev.filter((c) => c.id !== id));
    try {
      await api.deleteContact(id);
    } catch {
      setContacts(prevContacts);
    }
  };

  // check/uncheck an insurance checklist step — checking "Job won" moves
  // the lead to Won server-side, so follow it there and run the same
  // who's-managing-it prompt a normal win gets
  const toggleInsuranceStep = async (id, step, done) => {
    leadsVersionRef.current++;
    const now = new Date().toISOString();
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const insuranceChecklist = { ...(l.insuranceChecklist || {}) };
        if (done) insuranceChecklist[step] = insuranceChecklist[step] || now;
        else delete insuranceChecklist[step];
        return { ...l, insuranceChecklist };
      })
    );
    try {
      const updated = await api.setInsuranceStep(id, step, done);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
      if (step === "jobWon" && done && updated.stage === "won") {
        setActiveStage("won");
        setManagerPromptLead(updated);
        announcePlacement(id);
      }
    } catch {
      setError("Couldn't save that checklist item — try again.");
      loadLeads();
    }
  };

  const logFollowup = async (id) => {
    leadsVersionRef.current++;
    try {
      const updated = await api.logFollowup(id);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
    } catch {
      setError("Couldn't log that follow-up — try again.");
      loadLeads();
    }
  };

  const removeFollowup = async (id, followupId) => {
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, followUps: l.followUps.filter((f) => f.id !== followupId) } : l))
    );
    try {
      const updated = await api.removeFollowup(id, followupId);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
    } catch {
      loadLeads();
    }
  };

  const editField = async (id, field, value) => {
    const patch = typeof field === "object" ? field : { [field]: value };
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    try {
      const updated = await api.editLead(id, patch);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
    } catch {
      setError("Couldn't save that change — try again.");
      loadLeads();
    }
  };

  // separate from editField/api.editLead — the viewer role is allowed to
  // schedule/reschedule a won job's start date even though every other field
  // on the lead stays owner-only, so this goes through its own endpoint
  const editStartDate = async (id, startDate, actualWorkDays) => {
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, startDate, ...(actualWorkDays !== undefined ? { actualWorkDays } : {}) } : l))
    );
    try {
      const updated = await api.editStartDate(id, startDate, actualWorkDays);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
    } catch {
      setError("Couldn't save that change — try again.");
      loadLeads();
    }
  };

  // job-profile edits (instructions, materials, pick-ups, equipment) — merged
  // optimistically so check-offs feel instant, then replaced by the server's
  // copy, which also enforces what the viewer role is allowed to change
  const saveJobDetails = async (id, patch) => {
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, jobDetails: { ...jobDetailsOf(l), ...patch } } : l))
    );
    try {
      const updated = await api.updateJobDetails(id, patch);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
    } catch {
      setError("Couldn't save that change — try again.");
      loadLeads();
    }
  };

  const saveVisitNotes = async (leadId, pieceId, patch) => {
    const visit = await api.saveVisitNotes(pieceId, patch);
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) =>
        l.id === leadId ? { ...l, pieces: (l.pieces || []).map((p) => (p.id === pieceId ? { ...p, ...visit } : p)) } : l
      )
    );
    setError("");
  };

  // estimate basics (owner-only) — merged optimistically like job details
  const saveEstimateBasics = async (id, patch) => {
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) =>
        l.id === id ? { ...l, estimateBasics: { ...(l.estimateBasics || emptyEstimateBasics()), ...patch } } : l
      )
    );
    try {
      const updated = await api.updateEstimateBasics(id, patch);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
    } catch {
      setError("Couldn't save that change — try again.");
      loadLeads();
    }
  };

  // Start Estimate: links the lead to a JobTread customer + job. Throws so
  // the profile can show JobTread's message inline.
  const startEstimate = async (id) => {
    const updated = await api.startEstimate(id);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
    return updated;
  };

  // trade questionnaire answers (owner-only) — optimistic like the basics
  const saveTradeAnswers = async (id, patch) => {
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) => {
        if (l.id !== id) return l;
        const cur = l.tradeAnswers || {};
        const next = { ...cur };
        for (const [t, v] of Object.entries(patch)) next[t] = { ...(cur[t] || {}), ...v };
        return { ...l, tradeAnswers: next };
      })
    );
    try {
      const updated = await api.updateTradeAnswers(id, patch);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
    } catch {
      setError("Couldn't save that change — try again.");
      loadLeads();
    }
  };

  // drafts the JobTread estimate; throws so the profile shows the message
  const draftLeadEstimate = async (id) => {
    const updated = await api.draftEstimate(id);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
    return updated;
  };

  // throws on failure so the profile can show the server's message inline
  // (e.g. "File is too large") instead of the generic banner
  const uploadLeadMedia = async (id, files, onProgress) => {
    const updated = await api.uploadLeadMedia(id, files, onProgress);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  // throws on failure so the viewer can show its own inline error instead
  // of the global banner — losing a just-placed measurement to a network
  // hiccup with no feedback would be worse than a visible retry
  const updateMediaMeasure = async (id, mediaId, measureData) => {
    const updated = await api.updateMediaMeasure(id, mediaId, measureData);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const deleteLeadMedia = async (id, mediaId) => {
    leadsVersionRef.current++;
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, media: (l.media || []).filter((m) => m.id !== mediaId) } : l))
    );
    try {
      const updated = await api.deleteLeadMedia(id, mediaId);
      setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
      setError("");
    } catch {
      setError("Couldn't delete that file — try again.");
      loadLeads();
    }
  };

  const createShare = async (id) => {
    const updated = await api.createLeadShare(id);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const revokeShare = async (id) => {
    const updated = await api.revokeLeadShare(id);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const addPayeeToLead = async (id, payee) => {
    const updated = await api.addPayee(id, payee);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const editPayeeOnLead = async (id, payeeId, payee) => {
    const updated = await api.editPayee(id, payeeId, payee);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const removePayeeFromLead = async (id, payeeId) => {
    const updated = await api.removePayee(id, payeeId);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const recordPaymentOnLead = async (id, payeeId, payment) => {
    const updated = await api.recordPayment(id, payeeId, payment);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const removePaymentFromLead = async (id, payeeId, paymentId) => {
    const updated = await api.removePayment(id, payeeId, paymentId);
    leadsVersionRef.current++;
    setLeads((prev) => prev.map((l) => (l.id === id ? updated : l)));
  };

  const deleteLead = async (id) => {
    const prevLeads = leads;
    leadsVersionRef.current++;
    setLeads((prev) => prev.filter((l) => l.id !== id));
    try {
      await api.deleteLead(id);
      setError("");
    } catch {
      setError("Couldn't delete that lead — try again.");
      setLeads(prevLeads);
    }
  };

  const openWarrantyCount = useMemo(
    () => warrantyRequests.filter((w) => w.stage !== "resolved").length,
    [warrantyRequests]
  );

  const addWarrantyRequest = async (payload) => {
    try {
      const created = await api.addWarrantyRequest(payload);
      warrantyVersionRef.current++;
      setWarrantyRequests((prev) => [created, ...prev]);
      setError("");
    } catch {
      setError("Couldn't add that warranty request — try again.");
    }
  };

  const moveWarrantyRequest = async (id, stage, revert, date) => {
    warrantyVersionRef.current++;
    setWarrantyRequests((prev) => prev.map((w) => (w.id === id ? { ...w, stage } : w)));
    try {
      const updated = await api.moveWarrantyRequest(id, stage, revert, date);
      setWarrantyRequests((prev) => prev.map((w) => (w.id === id ? updated : w)));
      setError("");
    } catch {
      setError("Couldn't save that move — try again.");
      loadWarrantyRequests();
    }
  };

  const editWarrantyField = async (id, field, value) => {
    const patch = typeof field === "object" ? field : { [field]: value };
    warrantyVersionRef.current++;
    setWarrantyRequests((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    try {
      const updated = await api.editWarrantyRequest(id, patch);
      setWarrantyRequests((prev) => prev.map((w) => (w.id === id ? updated : w)));
      setError("");
    } catch {
      setError("Couldn't save that change — try again.");
      loadWarrantyRequests();
    }
  };

  const deleteWarrantyRequest = async (id) => {
    const prev = warrantyRequests;
    warrantyVersionRef.current++;
    setWarrantyRequests((p) => p.filter((w) => w.id !== id));
    try {
      await api.deleteWarrantyRequest(id);
      setError("");
    } catch {
      setError("Couldn't delete that warranty request — try again.");
      setWarrantyRequests(prev);
    }
  };

  // left to throw on failure — the photo picker shows the error inline
  // next to the upload button instead of the global banner
  const uploadWarrantyPhotos = async (id, files, type, onProgress) => {
    const updated = await api.uploadWarrantyPhotos(id, files, type, onProgress);
    warrantyVersionRef.current++;
    setWarrantyRequests((prev) => prev.map((w) => (w.id === id ? updated : w)));
  };

  const deleteWarrantyPhoto = async (id, photoId) => {
    try {
      const updated = await api.deleteWarrantyPhoto(id, photoId);
      warrantyVersionRef.current++;
      setWarrantyRequests((prev) => prev.map((w) => (w.id === id ? updated : w)));
    } catch {
      setError("Couldn't delete that photo — try again.");
    }
  };

  const counts = useMemo(() => {
    const c = {};
    STAGES.forEach((s) => (c[s.key] = 0));
    (leads || []).forEach((l) => {
      if (l.archived) return;
      c[l.stage] = (c[l.stage] || 0) + 1;
    });
    return c;
  }, [leads]);

  // soonest not-yet-passed sales appointment, for the dashboard's
  // Appointments tile
  const upcomingAppointment = useMemo(() => {
    const now = Date.now();
    return (leads || [])
      .filter((l) => !l.archived && l.appointmentAt && new Date(l.appointmentAt).getTime() >= now)
      .sort((a, b) => new Date(a.appointmentAt) - new Date(b.appointmentAt))[0] || null;
  }, [leads]);

  const visible = useMemo(
    () =>
      (leads || [])
        .filter((l) => !l.archived && l.stage === activeStage)
        .sort((a, b) => {
          // Completed: most recently finished job on top, oldest at the
          // bottom (ties, e.g. two jobs finished the same day, fall back to
          // newest lead first like every other column)
          if (activeStage === "completed") {
            const byDone = new Date(b.completedAt || 0) - new Date(a.completedAt || 0);
            if (byDone) return byDone;
          }
          return new Date(b.createdAt) - new Date(a.createdAt);
        }),
    [leads, activeStage]
  );

  // FLIP animation: when a lead leaves this stage's list (moved to another
  // bucket) or reorders within it (a date edit changed its sort position),
  // the cards that shift as a result visibly slide into their new spot
  // instead of snapping there — otherwise the next lead lands exactly where
  // the tapped one was, and it's easy to not notice the list changed at all
  // and act on the wrong card next
  const cardNodesRef = useRef(new Map());
  const cardRefCallbacksRef = useRef(new Map());
  const cardAnimsRef = useRef(new Map());
  const prevTopsRef = useRef(new Map());
  const getCardRef = useCallback((id) => {
    if (!cardRefCallbacksRef.current.has(id)) {
      cardRefCallbacksRef.current.set(id, (el) => {
        if (el) cardNodesRef.current.set(id, el);
        else cardNodesRef.current.delete(id);
      });
    }
    return cardRefCallbacksRef.current.get(id);
  }, []);

  useLayoutEffect(() => {
    const nodes = cardNodesRef.current;
    const anims = cardAnimsRef.current;
    const prevTops = prevTopsRef.current;

    // a move/edit lands in two state updates (an optimistic one, then a
    // server-confirmed one a beat later), so this effect can fire again
    // while the previous run's animation is still playing. Cancel any
    // in-flight animation before measuring — getBoundingClientRect reflects
    // a mid-animation visual position, not the card's true resting layout
    // position, and reading that would throw off the delta. Using the Web
    // Animations API (rather than a manual transform + CSS transition)
    // means a fresh animate() call takes effect immediately, with no
    // deferred-frame handoff that a fast-arriving second update could race
    nodes.forEach((_, id) => anims.get(id)?.cancel());

    const nextTops = new Map();
    nodes.forEach((node, id) => {
      nextTops.set(id, node.getBoundingClientRect().top);
    });
    nextTops.forEach((top, id) => {
      const prevTop = prevTops.get(id);
      if (prevTop == null || prevTop === top) return;
      const node = nodes.get(id);
      if (!node) return;
      const anim = node.animate(
        [{ transform: `translateY(${prevTop - top}px)` }, { transform: "translateY(0)" }],
        { duration: 420, easing: "ease-out" }
      );
      anims.set(id, anim);
    });
    prevTopsRef.current = nextTops;
  }, [visible]);

  const stats = useMemo(() => {
    const now = new Date();
    const wStart = startOfWeek(now);
    const mStart = startOfMonth(now);
    const lastWStart = new Date(wStart);
    lastWStart.setDate(lastWStart.getDate() - 7);
    const lastWEnd = new Date(wStart.getTime() - 1);
    const prevWStart = new Date(lastWStart);
    prevWStart.setDate(prevWStart.getDate() - 7);
    const prevWEnd = new Date(lastWStart.getTime() - 1);
    const all = leads || [];
    const inRange = (iso, start) => iso && new Date(iso) >= start;
    const inWindow = (iso, start, end) => iso && new Date(iso) >= start && new Date(iso) <= end;
    return {
      leadsWeek: all.filter((l) => inRange(l.createdAt, wStart)).length,
      leadsMonth: all.filter((l) => inRange(l.createdAt, mStart)).length,
      wonWeek: all.filter((l) => inRange(l.wonAt, wStart)).reduce((s, l) => s + (l.revenue || 0), 0),
      wonMonth: all.filter((l) => inRange(l.wonAt, mStart)).reduce((s, l) => s + (l.revenue || 0), 0),
      earnedWeek: all.filter((l) => inRange(l.paidAt, wStart)).reduce((s, l) => s + (l.revenue || 0), 0),
      earnedMonth: all.filter((l) => inRange(l.paidAt, mStart)).reduce((s, l) => s + (l.revenue || 0), 0),
      lastWeekStart: lastWStart,
      lastWeekEnd: lastWEnd,
      leadsLastWeek: all.filter((l) => inWindow(l.createdAt, lastWStart, lastWEnd)).length,
      wonLastWeek: all.filter((l) => inWindow(l.wonAt, lastWStart, lastWEnd)).reduce((s, l) => s + (l.revenue || 0), 0),
      earnedLastWeek: all.filter((l) => inWindow(l.paidAt, lastWStart, lastWEnd)).reduce((s, l) => s + (l.revenue || 0), 0),
      previousWeekStart: prevWStart,
      previousWeekEnd: prevWEnd,
      leadsPreviousWeek: all.filter((l) => inWindow(l.createdAt, prevWStart, prevWEnd)).length,
      wonPreviousWeek: all.filter((l) => inWindow(l.wonAt, prevWStart, prevWEnd)).reduce((s, l) => s + (l.revenue || 0), 0),
      earnedPreviousWeek: all.filter((l) => inWindow(l.paidAt, prevWStart, prevWEnd)).reduce((s, l) => s + (l.revenue || 0), 0),
    };
  }, [leads]);

  // unfiltered baseline used by the final-report "vs average pace" comparison
  // and the income-goal calculator's "my averages" mode, independent of
  // whatever source filter is selected in the metrics panel
  const allSourcesMetrics = useMemo(
    () => computeMetrics(leads || [], settings.overheadPercent),
    [leads, settings.overheadPercent]
  );

  const lookbackResult = useMemo(() => {
    if (!lookbackStart || !lookbackEnd) return null;
    const start = new Date(lookbackStart + "T00:00:00");
    const end = new Date(lookbackEnd + "T23:59:59");
    if (end < start) return null;
    const breakdown = breakdownForRange(leads, start, end);
    return {
      start,
      end,
      breakdown,
      leadsCount: breakdown.received.length,
      won: breakdown.won.reduce((s, l) => s + (l.revenue || 0), 0),
      earned: breakdown.earned.reduce((s, l) => s + (l.revenue || 0), 0),
    };
  }, [leads, lookbackStart, lookbackEnd]);

  const applyLookbackPreset = (kind) => {
    const now = new Date();
    let start, end;
    if (kind === "week") {
      start = startOfWeek(now);
      end = endOfWeek(now);
    } else if (kind === "month") {
      start = startOfMonth(now);
      end = endOfMonth(now);
    } else if (kind === "weekLastYear") {
      const ly = addYears(now, -1);
      start = startOfWeek(ly);
      end = endOfWeek(ly);
    } else {
      const ly = addYears(now, -1);
      start = startOfMonth(ly);
      end = endOfMonth(ly);
    }
    setLookbackStart(toDateInputValue(start));
    setLookbackEnd(toDateInputValue(end));
    setShowLookback(true);
  };

  const stageIdx = STAGES.findIndex((s) => s.key === activeStage);

  // subcontractor-facing share link (see LeadProfileModal's Share section) —
  // a standalone unauthenticated view, never the login/board flow, so this
  // has to short-circuit before the auth-gated returns below
  const shareMatch = window.location.pathname.match(/^\/share\/([a-f0-9]+)$/);
  if (shareMatch) {
    return <SharePage token={shareMatch[1]} />;
  }

  if (!authChecked) {
    return (
      <div style={{ ...shell, alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: COLORS.muted, fontFamily: FONT_UTIL, fontSize: 14 }}>Checking session…</div>
      </div>
    );
  }

  if (employeeMe) {
    return <EmployeeApp employee={employeeMe} onLogout={handleLogout} />;
  }

  if (!role) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  if (leads === null) {
    return (
      <div style={{ ...shell, alignItems: "center", justifyContent: "center" }}>
        <div style={{ color: COLORS.muted, fontFamily: FONT_UTIL, fontSize: 14 }}>Loading board…</div>
      </div>
    );
  }

  return (
    <div style={shell}>
      <style>{`
        * { box-sizing: border-box; }
        input, textarea, button { font-family: inherit; }
        input:focus, textarea:focus, button:focus-visible {
          outline: 2px solid ${COLORS.accent}; outline-offset: 2px;
        }
        ::placeholder { color: #9AA6AD; }
        @media (prefers-reduced-motion: reduce) {
          * { transition: none !important; animation: none !important; }
        }
      `}</style>

      {updateAvailable && (
        <button
          onClick={() => window.location.reload()}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            width: "100%",
            padding: "10px 16px",
            background: COLORS.amber,
            border: "none",
            cursor: "pointer",
            fontFamily: FONT_BODY,
            fontWeight: 600,
            fontSize: 13,
            color: "#fff",
          }}
        >
          A newer version is available — tap to refresh
        </button>
      )}

      <header style={header}>
        {/* hamburger pinned to the top-right corner, out of the tile row —
            keeps Dashboard/Activity/Alerts to 3 tiles that fit one row
            instead of wrapping, and matches the usual top-right menu spot.
            Styled the same dark-card/red-icon way as the tiles so it still
            reads as part of the same button family. */}
        <div style={{ position: "absolute", top: 18, right: 20 }}>
          <HeaderMenu
            editable={editable}
            onOpenSettings={() => setShowSettingsModal(true)}
            onOpenContacts={() => setView("contacts")}
            onOpenPayroll={() => setShowPayroll(true)}
            onOpenAccount={() => setShowAccountModal(true)}
            btnStyle={headerCornerBtn}
            iconColor={COLORS.heroRed}
          />
        </div>
        {/* logo as its own left column, spanning the full height of
            everything else stacked to its right — matches the reference
            design's layout instead of stacking the logo in its own row */}
        <div style={{ display: "flex", gap: 12, alignItems: "stretch" }}>
          <img
            src="/logo-badge.png"
            alt="Lead Hammer"
            style={{ width: 118, height: "auto", flexShrink: 0, alignSelf: "flex-start" }}
          />
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            {/* paddingRight keeps this clear of the absolutely-positioned
                corner hamburger, which floats over this top area */}
            <div style={{ paddingRight: 56 }}>
              <div
                style={{
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 800,
                  fontStyle: "italic",
                  fontSize: 21,
                  lineHeight: 1.05,
                  color: "#fff",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Lead Hammer
              </div>
              <div
                style={{
                  fontFamily: FONT_UTIL,
                  fontWeight: 700,
                  fontSize: 10.5,
                  letterSpacing: 1,
                  color: "rgba(255,255,255,0.55)",
                  textTransform: "uppercase",
                  marginTop: 4,
                }}
              >
                Build<span style={{ color: COLORS.heroRed }}>.</span> Track
                <span style={{ color: COLORS.heroRed }}>.</span> Close
                <span style={{ color: COLORS.heroRed }}>.</span>
              </div>
            </div>

            {/* primary nav — always visible, icon-over-label tiles; wraps to
                a 2nd row on narrow phones rather than shrinking illegibly */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              <button onClick={() => setView("dashboard")} style={headerTile} aria-label="Dashboard">
                <Home size={20} color={COLORS.heroRed} strokeWidth={2} />
                <span style={headerTileLabel}>Dashboard</span>
              </button>
              <button onClick={() => setView("schedule")} style={headerTile} aria-label="Schedule">
                <Calendar size={20} color={COLORS.heroRed} strokeWidth={2} />
                <span style={headerTileLabel}>Schedule</span>
              </button>
              <button onClick={() => setView("archive")} style={headerTile} aria-label="Activity">
                <History size={20} color={COLORS.heroRed} strokeWidth={2} />
                <span style={headerTileLabel}>Activity</span>
              </button>
              <button onClick={() => setShowLeadSearch(true)} style={headerTile} aria-label="Search leads">
                <Search size={20} color={COLORS.heroRed} strokeWidth={2} />
                <span style={headerTileLabel}>Search</span>
              </button>
              <NotificationBell
                onOpenLead={navigateToLead}
                btnStyle={headerTile}
                iconSize={20}
                iconColor={COLORS.heroRed}
                label="Alerts"
              />
            </div>

            {/* New Lead is always available (not just on the board view) —
                it's the header's main CTA now, not a board-only control */}
            <div style={{ display: "flex", alignItems: "center" }}>
              {view === "warranty" ? (
                // WarrantyView renders its own in-content title + back control
                <div />
              ) : editable ? (
                <button onClick={() => setShowAdd(true)} style={heroNewLeadBtn} aria-label="Add new lead">
                  <Plus size={18} strokeWidth={2.5} />
                  New Lead
                </button>
              ) : view === "board" ? (
                <div style={viewBadge}>
                  <Eye size={13} color={COLORS.mutedOnDark} />
                  <span>View only</span>
                </div>
              ) : (
                <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.surface }}>
                  {view === "dashboard"
                    ? "Dashboard"
                    : view === "goals"
                    ? "Your Goals"
                    : view === "metrics"
                    ? "Performance Metrics"
                    : view === "calendar"
                    ? "Job Calendar"
                    : view === "schedule"
                    ? "Schedule"
                    : view === "appointments"
                    ? "Appointments"
                    : view === "archive"
                    ? "Archive"
                    : ""}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {view === "dashboard" ? (
        <DashboardView
          editable={editable}
          role={role}
          settings={settings}
          stats={stats}
          counts={counts}
          openWarrantyCount={openWarrantyCount}
          upcomingAppointment={upcomingAppointment}
          myMetrics={allSourcesMetrics}
          leads={leads}
          onOpenGoals={() => setView("goals")}
          onOpenMetrics={() => setView("metrics")}
          onOpenBoard={() => setView("board")}
          onOpenWarranty={() => setView("warranty")}
          onOpenCalendar={() => setView("calendar")}
          onOpenSchedule={() => setView("schedule")}
          onOpenAppointments={() => setView("appointments")}
          onOpenLead={navigateToLead}
          onOpenLeadProfile={(id) => {
            navigateToLead(id);
            setProfileLeadId(id);
          }}
        />
      ) : view === "schedule" ? (
        <ScheduleView
          editable={editable}
          onOpenLead={(id) => {
            navigateToLead(id);
            setProfileLeadId(id);
          }}
        />
      ) : view === "calendar" ? (
        <CalendarView
          leads={leads}
          allMetrics={allSourcesMetrics}
          role={role}
          warrantyRequests={warrantyRequests}
          onOpenLead={navigateToLead}
          onOpenWarranty={openWarrantyFromCalendar}
        />
      ) : view === "appointments" ? (
        <AppointmentsView
          leads={leads}
          onOpenLead={(id) => {
            navigateToLead(id);
            setProfileLeadId(id);
          }}
        />
      ) : view === "goals" ? (
        <GoalsView
          settings={settings}
          onSaveSettings={saveSettings}
          myMetrics={allSourcesMetrics}
          wonThisMonth={stats.wonMonth}
        />
      ) : view === "metrics" ? (
        <MetricsView leads={leads} overheadPercent={settings.overheadPercent} />
      ) : view === "contacts" && editable ? (
        <ContactsView contacts={contacts} onDelete={deleteContact} />
      ) : view === "warranty" ? (
        <WarrantyView
          requests={warrantyRequests}
          editable={editable}
          canMove={!!role}
          onMove={moveWarrantyRequest}
          onEditField={editWarrantyField}
          onDelete={deleteWarrantyRequest}
          onAdd={addWarrantyRequest}
          onUploadPhotos={uploadWarrantyPhotos}
          onDeletePhoto={deleteWarrantyPhoto}
          onBack={() => setView("dashboard")}
          focus={warrantyFocus}
          contacts={contacts}
          mapsPreference={mapsPreference}
        />
      ) : (
        <>
      {/* weekly / monthly counters — 2x2: this month, 2 weeks ago / last week, this week */}
      <div style={statsGrid}>
        <button
          onClick={() =>
            setDrilldown({
              title: "This month",
              rangeLabel: `${fmtRangeDate(startOfMonth(new Date()))} – ${fmtRangeDate(new Date())}`,
              breakdown: breakdownForRange(leads, startOfMonth(new Date()), null),
            })
          }
          style={{ ...statCard, ...statCardBtn }}
        >
          <div style={statLabel}>This month</div>
          <div style={statMain}>{stats.leadsMonth} <span style={statUnit}>leads</span></div>
          <div style={statSub}>{fmtCurrency(stats.wonMonth)} won</div>
          <div style={statSub}>{fmtCurrency(stats.earnedMonth)} finalized</div>
        </button>
        <button
          onClick={() =>
            setDrilldown({
              title: "2 weeks ago",
              rangeLabel: `${fmtRangeDate(stats.previousWeekStart)} – ${fmtRangeDate(stats.previousWeekEnd)}`,
              breakdown: breakdownForRange(leads, stats.previousWeekStart, stats.previousWeekEnd),
            })
          }
          style={{ ...statCard, ...statCardBtn }}
        >
          <div style={statLabel}>2 weeks ago</div>
          <div style={statMain}>{stats.leadsPreviousWeek} <span style={statUnit}>leads</span></div>
          <div style={statSub}>{fmtCurrency(stats.wonPreviousWeek)} won</div>
          <div style={statSub}>{fmtCurrency(stats.earnedPreviousWeek)} finalized</div>
        </button>
        <button
          onClick={() =>
            setDrilldown({
              title: "Last week",
              rangeLabel: `${fmtRangeDate(stats.lastWeekStart)} – ${fmtRangeDate(stats.lastWeekEnd)}`,
              breakdown: breakdownForRange(leads, stats.lastWeekStart, stats.lastWeekEnd),
            })
          }
          style={{ ...statCard, ...statCardBtn }}
        >
          <div style={statLabel}>Last week</div>
          <div style={statMain}>{stats.leadsLastWeek} <span style={statUnit}>leads</span></div>
          <div style={statSub}>{fmtCurrency(stats.wonLastWeek)} won</div>
          <div style={statSub}>{fmtCurrency(stats.earnedLastWeek)} finalized</div>
        </button>
        <button
          onClick={() =>
            setDrilldown({
              title: "This week",
              rangeLabel: `${fmtRangeDate(startOfWeek(new Date()))} – ${fmtRangeDate(new Date())}`,
              breakdown: breakdownForRange(leads, startOfWeek(new Date()), null),
            })
          }
          style={{ ...statCard, ...statCardBtn }}
        >
          <div style={statLabel}>This week</div>
          <div style={statMain}>{stats.leadsWeek} <span style={statUnit}>leads</span></div>
          <div style={statSub}>{fmtCurrency(stats.wonWeek)} won</div>
          <div style={statSub}>{fmtCurrency(stats.earnedWeek)} finalized</div>
        </button>
      </div>

      <div style={{ padding: "0 16px" }}>
        <button onClick={() => setShowLookback((v) => !v)} style={lookbackToggle}>
          <Calendar size={14} color={COLORS.accent} />
          <span>Look back at a past period</span>
          {showLookback ? <ChevronUp size={14} color={COLORS.accent} /> : <ChevronDown size={14} color={COLORS.accent} />}
        </button>
      </div>

      {showLookback && (
        <div style={lookbackPanel}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <button onClick={() => applyLookbackPreset("weekLastYear")} style={lookbackPresetBtn}>
              This week last year
            </button>
            <button onClick={() => applyLookbackPreset("monthLastYear")} style={lookbackPresetBtn}>
              This month last year
            </button>
            <button onClick={() => applyLookbackPreset("week")} style={lookbackPresetBtn}>
              This week
            </button>
            <button onClick={() => applyLookbackPreset("month")} style={lookbackPresetBtn}>
              This month
            </button>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ ...modalLabel, marginTop: 0 }}>From</label>
              <input
                type="date"
                value={lookbackStart}
                onChange={(e) => setLookbackStart(e.target.value)}
                style={modalInput}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ ...modalLabel, marginTop: 0 }}>To</label>
              <input
                type="date"
                value={lookbackEnd}
                onChange={(e) => setLookbackEnd(e.target.value)}
                style={modalInput}
              />
            </div>
          </div>
          {lookbackResult ? (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>
                {fmtRangeDate(lookbackResult.start)} – {fmtRangeDate(lookbackResult.end)}
              </div>
              <div style={statMain}>
                {lookbackResult.leadsCount} <span style={statUnit}>leads</span>
              </div>
              <div style={statSub}>{fmtCurrency(lookbackResult.won)} won</div>
              <div style={statSub}>{fmtCurrency(lookbackResult.earned)} finalized</div>
              <button
                onClick={() =>
                  setDrilldown({
                    title: "Look back",
                    rangeLabel: `${fmtRangeDate(lookbackResult.start)} – ${fmtRangeDate(lookbackResult.end)}`,
                    breakdown: lookbackResult.breakdown,
                  })
                }
                style={{ ...notifMarkAllBtn, marginTop: 10, fontSize: 13 }}
              >
                View leads
              </button>
            </div>
          ) : (
            <div style={{ marginTop: 14, fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>
              Pick a range above, or use one of the shortcuts.
            </div>
          )}
        </div>
      )}

      {error && (
        <div style={{ background: "#FBEAE7", color: "#8C2F24", fontSize: 13, padding: "8px 16px", fontFamily: FONT_BODY }}>
          {error}
        </div>
      )}

      {view === "board" ? (
        <>
          {/* stage tabs */}
          <div style={tabsRow}>
            {STAGES.map((s) => {
              const active = s.key === activeStage;
              return (
                <button
                  key={s.key}
                  onClick={() => setActiveStage(s.key)}
                  style={{
                    ...tabBtn,
                    background: active ? s.color : "transparent",
                    color: COLORS.ink,
                    borderColor: s.color,
                  }}
                >
                  {s.short}
                  <span style={{ ...countPill, background: active ? "rgba(0,0,0,0.12)" : "rgba(0,0,0,0.06)" }}>
                    {counts[s.key] || 0}
                  </span>
                </button>
              );
            })}
            <button
              onClick={() => setView("warranty")}
              style={{ ...tabBtn, background: COLORS.rust, borderColor: COLORS.rust, color: "#fff", position: "relative" }}
            >
              <Wrench size={13} color="#fff" strokeWidth={2.2} />
              Requests
              {openWarrantyCount > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: -7,
                    right: -7,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    background: "#fff",
                    color: COLORS.rust,
                    fontFamily: FONT_UTIL,
                    fontWeight: 700,
                    fontSize: 11,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "0 4px",
                    border: `2px solid ${COLORS.bg}`,
                  }}
                >
                  {openWarrantyCount}
                </span>
              )}
            </button>
          </div>

          {/* stage nav arrows + heading */}
          <div style={stageHeadRow}>
            <button
              onClick={() => stageIdx > 0 && setActiveStage(STAGES[stageIdx - 1].key)}
              style={{ ...navArrow, opacity: stageIdx > 0 ? 1 : 0.25 }}
              disabled={stageIdx === 0}
              aria-label="Previous stage"
            >
              <ChevronLeft size={18} color={COLORS.ink} />
            </button>
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontWeight: 700,
                color: COLORS.ink,
                fontSize: 16,
                textAlign: "center",
                flex: 1,
              }}
            >
              {STAGES[stageIdx].label}
            </div>
            <button
              onClick={() => stageIdx < STAGES.length - 1 && setActiveStage(STAGES[stageIdx + 1].key)}
              style={{ ...navArrow, opacity: stageIdx < STAGES.length - 1 ? 1 : 0.25 }}
              disabled={stageIdx === STAGES.length - 1}
              aria-label="Next stage"
            >
              <ChevronRight size={18} color={COLORS.ink} />
            </button>
          </div>

          {/* cards */}
          <main style={cardsWrap}>
            {visible.length === 0 && (
              <div style={emptyState}>
                <div
                  style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 15, marginBottom: 4 }}
                >
                  Nothing here yet
                </div>
                <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>
                  {activeStage === "new"
                    ? "Tap “New Lead” to log one."
                    : activeStage === "insurance"
                    ? "Check “Insurance job” when logging a new lead to put it here."
                    : "Leads land here once they move through the board."}
                </div>
              </div>
            )}
            {visible.map((lead) => (
              <div key={lead.id} ref={getCardRef(lead.id)}>
                <LeadTicket
                  lead={lead}
                  onMove={moveLead}
                  onEditField={editField}
                  onEditStartDate={editStartDate}
                  onDelete={deleteLead}
                  editable={editable}
                  role={role}
                  highlighted={lead.id === highlightedLeadId}
                  onOpenReport={setReportLead}
                  onLogFollowup={logFollowup}
                  onToggleInsuranceStep={toggleInsuranceStep}
                  onRemoveFollowup={removeFollowup}
                  settings={settings}
                  mapsPreference={mapsPreference}
                  onOpenProfile={setProfileLeadId}
                />
              </div>
            ))}
          </main>
        </>
      ) : (
        <ArchiveView leads={leads} editable={editable} onOpenReport={setReportLead} />
      )}
        </>
      )}

      {view === "board" && (activeStage === "won" || activeStage === "scheduled") && (
        <CalendarSlideOver
          leads={leads}
          allMetrics={allSourcesMetrics}
          role={role}
          warrantyRequests={warrantyRequests}
          onOpenLead={navigateToLead}
          onOpenWarranty={openWarrantyFromCalendar}
        />
      )}

      {placedToast && (
        <div style={placedToastStyle} role="status">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 15 }}>
              ✓ {placedToast.name} is on the schedule
            </div>
            {placedToast.visits.map((v, i) => (
              <div key={i} style={{ fontFamily: FONT_UTIL, fontSize: 13, opacity: 0.9, marginTop: 2 }}>
                {placedToast.visits.length > 1 ? `${v.label}: ` : ""}#{v.position} for {v.crew} · {relDay(v.start, placedToast.today)}
              </div>
            ))}
          </div>
          <button
            onClick={() => {
              setPlacedToast(null);
              setManagerPromptLead(null);
              setView("schedule");
            }}
            style={{ background: "#fff", color: COLORS.ink, border: "none", borderRadius: 8, padding: "8px 12px", fontFamily: FONT_BODY, fontWeight: 700, fontSize: 13, cursor: "pointer", flexShrink: 0 }}
          >
            See it
          </button>
          <button onClick={() => setPlacedToast(null)} style={{ ...iconBtnGhost, color: "#fff" }} aria-label="Dismiss">
            <X size={16} color="#fff" />
          </button>
        </div>
      )}

      {showAdd && <AddLeadModal onAdd={addLead} onClose={() => setShowAdd(false)} contacts={contacts} />}
      {showPushPrompt && (
        <PushPromptModal onEnable={enablePushFromPrompt} onDismiss={() => setShowPushPrompt(false)} />
      )}
      {showGoalPrompt && (
        <MonthlyGoalPromptModal
          monthLabel={new Date().toLocaleDateString(undefined, { month: "long" })}
          defaultTakeHome={settings.goalMonthlyTakeHome}
          onSetGoal={setMonthlyGoalFromPrompt}
          onDismiss={() => setShowGoalPrompt(false)}
        />
      )}
      {showMapsPrompt && (
        <MapsPreferenceModal
          onPick={(choice) => {
            setMapsPreference(choice);
            closeMapsPrompt();
          }}
          onDismiss={closeMapsPrompt}
        />
      )}
      {showWarrantyAlert && (
        <WarrantyAlertModal
          count={openWarrantyCount}
          onView={() => {
            setShowWarrantyAlert(false);
            maybeShowMissingInfoAlert();
            setView("warranty");
          }}
          onDismiss={() => {
            setShowWarrantyAlert(false);
            maybeShowMissingInfoAlert();
          }}
        />
      )}
      {showMissingInfoAlert && (
        <MissingInfoAlertModal
          leads={leads}
          onClose={() => setShowMissingInfoAlert(false)}
        />
      )}
      {managerPromptLead && (
        <JobManagerModal
          lead={managerPromptLead}
          onPick={(manager) => saveJobManager(managerPromptLead.id, manager)}
          onSkip={() => saveJobManager(managerPromptLead.id, null)}
        />
      )}
      {payeesPromptLead && (
        <PayeesPromptModal
          leadName={payeesPromptLead.name}
          onAdd={(payee) => addPayeeToLead(payeesPromptLead.id, payee)}
          onDone={() => setPayeesPromptLead(null)}
        />
      )}
      {showAccountModal && (
        <AccountModal
          role={role}
          onSwitch={handleLogin}
          onLogout={handleLogout}
          onClose={() => setShowAccountModal(false)}
          mapsPreference={mapsPreference}
          onSetMapsPreference={setMapsPreference}
        />
      )}
      {showLeadSearch && (
        <LeadSearchModal
          leads={leads || []}
          onSelect={(id) => {
            setShowLeadSearch(false);
            navigateToLead(id);
          }}
          onClose={() => setShowLeadSearch(false)}
        />
      )}
      {showPayroll && editable && <PayrollScreen onClose={() => setShowPayroll(false)} />}

      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          onSave={saveSettings}
          driveResult={driveResult}
          onClose={() => {
            setShowSettingsModal(false);
            setDriveResult("");
          }}
          onOpenBackups={() => {
            setShowSettingsModal(false);
            setShowBackupsModal(true);
          }}
        />
      )}
      {showBackupsModal && (
        <BackupsModal
          onClose={() => setShowBackupsModal(false)}
          onRestored={() => {
            setShowBackupsModal(false);
            loadLeads();
          }}
        />
      )}
      {profileLeadId && leads && leads.some((l) => l.id === profileLeadId) && (
        <LeadProfileModal
          lead={leads.find((l) => l.id === profileLeadId)}
          role={role}
          editable={editable}
          mapsPreference={mapsPreference}
          onClose={() => setProfileLeadId(null)}
          onEditField={editField}
          onEditStartDate={editStartDate}
          onSaveJobDetails={saveJobDetails}
          onSaveVisitNotes={saveVisitNotes}
          onSaveEstimateBasics={saveEstimateBasics}
          onStartEstimate={startEstimate}
          onSaveTradeAnswers={saveTradeAnswers}
          onDraftEstimate={draftLeadEstimate}
          onUploadMedia={uploadLeadMedia}
          onDeleteMedia={deleteLeadMedia}
          onUpdateMediaMeasure={updateMediaMeasure}
          onCreateShare={createShare}
          onRevokeShare={revokeShare}
          onAddPayee={addPayeeToLead}
          onEditPayee={editPayeeOnLead}
          onRemovePayee={removePayeeFromLead}
          onRecordPayment={recordPaymentOnLead}
          onRemovePayment={removePaymentFromLead}
          materialSuppliers={settings.materialSuppliers}
          onAddMaterialSupplier={addMaterialSupplier}
        />
      )}
      {reportLead && (
        <FinalReportModal
          lead={leads.find((l) => l.id === reportLead.id) || reportLead}
          settings={settings}
          allMetrics={allSourcesMetrics}
          editable={editable}
          onSaveReport={async (patch) => {
            const updated = await api.updateReport(reportLead.id, patch);
            leadsVersionRef.current++;
            setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
          }}
          onClose={() => setReportLead(null)}
        />
      )}
      {drilldown && (
        <StatDrilldownModal
          title={drilldown.title}
          rangeLabel={drilldown.rangeLabel}
          breakdown={drilldown.breakdown}
          onOpenLead={(id) => {
            setDrilldown(null);
            navigateToLead(id);
          }}
          onClose={() => setDrilldown(null)}
        />
      )}
    </div>
  );
}

// Standalone public page for a subcontractor share link — no login, no
// board chrome, just this one job's instructions and photo/video
// references. Reached via the /share/:token path short-circuit in App().
function SharePage({ token }) {
  const [data, setData] = useState(null); // undefined once loaded-and-missing, object once loaded
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getShare(token)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message || "This link isn't valid");
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const wrap = {
    ...shell,
    alignItems: "center",
    padding: "28px 16px 60px",
  };

  if (error) {
    return (
      <div style={{ ...wrap, justifyContent: "center", textAlign: "center" }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink, marginBottom: 6 }}>
          Link not available
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: COLORS.muted, maxWidth: 320 }}>{error}</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div style={{ ...wrap, justifyContent: "center" }}>
        <div style={{ color: COLORS.muted, fontFamily: FONT_UTIL, fontSize: 14 }}>Loading…</div>
      </div>
    );
  }

  const thumb = { width: 100, height: 100, objectFit: "cover", borderRadius: 8, border: `1px solid ${COLORS.border}`, display: "block" };

  return (
    <div style={wrap}>
      <div style={{ width: "100%", maxWidth: 480 }}>
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: COLORS.muted, marginBottom: 4 }}>
          Job details
        </div>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, color: COLORS.ink, marginBottom: 4 }}>
          {data.job || "Job"}
        </div>
        {data.address && (
          <div style={{ fontFamily: FONT_UTIL, fontSize: 14, color: COLORS.muted, marginBottom: 20 }}>{data.address}</div>
        )}

        <ProfileSection title="Instructions">
          <div
            style={{
              fontFamily: FONT_BODY,
              fontSize: 15,
              color: data.instructions ? COLORS.ink : "#B8B0A0",
              whiteSpace: "pre-wrap",
              lineHeight: 1.5,
            }}
          >
            {data.instructions || "No instructions given."}
          </div>
        </ProfileSection>

        <ProfileSection title="Photos & video">
          {data.media.length === 0 && (
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: "#B8B0A0" }}>None yet.</div>
          )}
          {data.media.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {data.media.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setLightbox(m)}
                  style={{ padding: 0, border: "none", background: "none", cursor: "pointer", position: "relative" }}
                  aria-label={m.kind === "video" ? "Play video" : "View photo"}
                >
                  {m.kind === "video" ? (
                    <>
                      <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" style={{ ...thumb, background: "#000" }} />
                      <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 26, textShadow: "0 1px 4px rgba(0,0,0,0.6)" }}>
                        ▶
                      </span>
                    </>
                  ) : (
                    <img src={m.url} alt="Job reference" style={thumb} />
                  )}
                </button>
              ))}
            </div>
          )}
        </ProfileSection>

        {data.equipment.length > 0 && (
          <ProfileSection title="Special equipment needed">
            {data.equipment.map((key) => {
              const item = JOB_EQUIPMENT.find((e) => e.key === key);
              return item ? (
                <div key={key} style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: COLORS.ink, padding: "4px 0" }}>
                  {item.label}
                </div>
              ) : null;
            })}
          </ProfileSection>
        )}
      </div>

      {lightbox && (
        <div style={{ ...modalOverlay, alignItems: "center", zIndex: 60, background: "rgba(0,0,0,0.85)" }} onClick={() => setLightbox(null)}>
          {lightbox.kind === "video" ? (
            <video
              src={lightbox.url}
              controls
              autoPlay
              playsInline
              style={{ maxWidth: "94vw", maxHeight: "84vh", borderRadius: 8 }}
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <img
              src={lightbox.url}
              alt="Job reference full size"
              style={{ maxWidth: "94vw", maxHeight: "84vh", borderRadius: 8 }}
              onClick={(e) => e.stopPropagation()}
            />
          )}
        </div>
      )}
    </div>
  );
}

function LoginScreen({ onLogin }) {
  const [passcode, setPasscode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!passcode || busy) return;
    setBusy(true);
    setErr("");
    try {
      await onLogin(passcode);
    } catch (e) {
      setErr(e.message || "Incorrect passcode");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ ...shell, alignItems: "center", justifyContent: "center", padding: 24 }}>
      <style>{`
        * { box-sizing: border-box; }
        input, button { font-family: inherit; }
        input:focus, button:focus-visible { outline: 2px solid ${COLORS.accent}; outline-offset: 2px; }
      `}</style>
      <div style={{ width: "100%", maxWidth: 340 }}>
        <img
          src="/logo-hero.jpg"
          alt="Lead Hammer"
          style={{ width: "100%", maxWidth: 260, display: "block", margin: "0 auto 20px", borderRadius: 12 }}
        />
        <label style={modalLabel}>Passcode</label>
        <input
          type="password"
          autoFocus
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          style={modalInput}
          placeholder="Enter your passcode"
        />
        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8 }}>{err}</div>}
        <button
          onClick={submit}
          disabled={busy || !passcode}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 14, opacity: busy || !passcode ? 0.6 : 1 }}
        >
          {busy ? "Checking…" : "Enter"}
        </button>
      </div>
    </div>
  );
}

function NotificationBell({ onOpenLead, btnStyle = headerIconBtn, iconSize = 21, iconColor = COLORS.surface, label }) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await api.listNotifications();
      setNotifications(data.notifications);
      setUnread(data.unread);
    } catch {
      // keep last known state — this is a background refresh, not worth surfacing an error for
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30000);
    return () => clearInterval(interval);
  }, [load]);

  const openNotification = async (n) => {
    setOpen(false);
    if (!n.readAt) {
      api
        .markNotificationRead(n.id)
        .then(load)
        .catch(() => {});
    }
    if (n.leadId) onOpenLead(n.leadId);
  };

  const markAllRead = (e) => {
    e.stopPropagation();
    api
      .markAllNotificationsRead()
      .then(load)
      .catch(() => {});
  };

  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen((v) => !v)} style={{ ...btnStyle, position: "relative" }} aria-label="Notifications">
        <Bell size={iconSize} color={iconColor} strokeWidth={2} />
        {label && <span style={headerTileLabel}>{label}</span>}
        {unread > 0 && <span style={notifBadge}>{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <>
          <div style={moreMenuScrim} onClick={() => setOpen(false)} />
          <div style={notifPanel}>
            <div style={notifPanelHeader}>
              <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink }}>
                Notifications
              </span>
              {unread > 0 && (
                <button onClick={markAllRead} style={notifMarkAllBtn}>
                  Mark all read
                </button>
              )}
            </div>
            <div style={{ maxHeight: 340, overflowY: "auto" }}>
              {notifications.length === 0 ? (
                <div style={{ padding: 16, fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
                  No notifications yet.
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => openNotification(n)}
                    style={{ ...notifItem, background: n.readAt ? "transparent" : COLORS.surfaceMuted }}
                  >
                    <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 13.5, color: COLORS.ink }}>
                      {n.title}
                    </div>
                    <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.muted, marginTop: 2 }}>
                      {n.body}
                    </div>
                    <div style={{ fontFamily: FONT_UTIL, fontSize: 11, color: COLORS.muted, marginTop: 3 }}>
                      {fmtRelativeTime(n.createdAt)}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// Lets the PWA's native back gesture (iOS edge-swipe, Android back
// button/gesture) close an open modal instead of doing nothing and leaving
// the only way out a force-quit. Push a history entry while the modal is
// mounted; a real back gesture fires popstate (still attached) and closes it
// normally; closing via the UI instead (X, tap-outside, Cancel) unmounts the
// modal first, so the cleanup below detects that and pops the entry itself
// — either way, exactly one history entry per modal.
function useModalBackClose(onClose) {
  useEffect(() => {
    window.history.pushState({ rhxModal: true }, "");
    const handlePopState = () => onClose();
    window.addEventListener("popstate", handlePopState);
    // deliberately not popping this entry back off when the modal closes via
    // the UI instead of a back gesture (X, tap-outside, Cancel) — doing that
    // with history.back() is async, and races with a *different* modal that
    // opens (pushing its own entry synchronously) in that same tick, e.g.
    // Settings closing itself while opening Backups, which would otherwise
    // immediately pop the new modal's entry and self-close it. Leaving a
    // harmless "ghost" entry behind is a fine trade: at most it costs an
    // extra swipe-back later that does nothing visible, never a stuck modal
    // or one that closes itself.
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);
}

// Edge-swipe navigation through the real History API, standing in for the
// native OS gesture that useModalBackClose's own comment assumes exists —
// it doesn't, inside a PWA added to the home screen (display: standalone
// gets no edge-swipe back/forward from iOS or Android at all, unlike a
// normal browser tab). Swiping in from within a thumb's-width of the left
// edge goes back (closes via the same popstate listener useModalBackClose
// already wires up); from the right edge goes forward. Scoped to the very
// edge like the gesture it replaces, so it never competes with ordinary
// horizontal scrolling or swiping inside the screen's own content.
function useEdgeSwipeHistoryNav(enabled = true) {
  useEffect(() => {
    if (!enabled) return undefined;
    const EDGE = 24;
    const THRESHOLD = 60;
    let startX = null;
    let startY = null;
    let edge = null;

    const onTouchStart = (e) => {
      const t = e.touches[0];
      startX = t.clientX;
      startY = t.clientY;
      edge = startX <= EDGE ? "left" : startX >= window.innerWidth - EDGE ? "right" : null;
    };
    const onTouchEnd = (e) => {
      if (!edge || startX == null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (Math.abs(dx) > THRESHOLD && Math.abs(dx) > Math.abs(dy) * 1.5) {
        if (edge === "left" && dx > 0) window.history.back();
        else if (edge === "right" && dx < 0) window.history.forward();
      }
      startX = null;
      edge = null;
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [enabled]);
}

function StatDrilldownModal({ title, rangeLabel, breakdown, onOpenLead, onClose }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [tab, setTab] = useState("received");
  const tabs = [
    { key: "received", label: `Received (${breakdown.received.length})` },
    { key: "won", label: `Won (${breakdown.won.length})` },
    { key: "earned", label: `Finalized (${breakdown.earned.length})` },
  ];
  const list = breakdown[tab];

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>{title}</div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginBottom: 14 }}>{rangeLabel}</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              style={{
                ...lookbackPresetBtn,
                background: tab === t.key ? COLORS.accent : "transparent",
                color: tab === t.key ? COLORS.surface : COLORS.accent,
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div style={{ maxHeight: 320, overflowY: "auto" }}>
          {list.length === 0 ? (
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, padding: "8px 0" }}>
              No leads in this category.
            </div>
          ) : (
            list.map((l) => (
              <button key={l.id} onClick={() => onOpenLead(l.id)} style={statDrilldownRow}>
                <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 13.5, color: COLORS.ink }}>
                  {l.name}
                </div>
                <div style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                  {STAGES.find((s) => s.key === l.stage)?.short || l.stage}
                  {l.revenue != null ? ` · ${fmtCurrency(l.revenue)}` : ""}
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function PushPromptModal({ onEnable, onDismiss }) {
  useModalBackClose(onDismiss);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const handleEnable = async () => {
    setBusy(true);
    setErr("");
    try {
      await onEnable();
    } catch (e) {
      setErr(e.message || "Couldn't enable notifications");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={modalOverlay} onClick={onDismiss}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              background: `${COLORS.accent}1a`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Bell size={24} color={COLORS.accent} />
          </div>
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 700,
            fontSize: 17,
            color: COLORS.ink,
            textAlign: "center",
            marginBottom: 8,
          }}
        >
          Stay on top of new leads
        </div>
        <div
          style={{
            fontFamily: FONT_BODY,
            fontSize: 13.5,
            color: COLORS.muted,
            textAlign: "center",
            marginBottom: 18,
          }}
        >
          Turn on notifications to hear the moment something needs your attention — a new lead, a won job, a
          warranty request. You can change this anytime from Account.
        </div>
        {err && (
          <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginBottom: 10, textAlign: "center" }}>
            {err}
          </div>
        )}
        <button
          onClick={handleEnable}
          disabled={busy}
          style={{ ...addBtn, width: "100%", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
        >
          Enable notifications
        </button>
        <button
          onClick={onDismiss}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Not now</span>
        </button>
      </div>
    </div>
  );
}

function MapsPreferenceModal({ onPick, onDismiss }) {
  useModalBackClose(onDismiss);
  return (
    <div style={modalOverlay} onClick={onDismiss}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              background: `${COLORS.accent}1a`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MapPin size={24} color={COLORS.accent} />
          </div>
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 700,
            fontSize: 17,
            color: COLORS.ink,
            textAlign: "center",
            marginBottom: 8,
          }}
        >
          Which app for directions?
        </div>
        <div
          style={{
            fontFamily: FONT_BODY,
            fontSize: 13.5,
            color: COLORS.muted,
            textAlign: "center",
            marginBottom: 18,
          }}
        >
          Tapping a customer's address opens turn-by-turn directions. Pick which app you want that to open in —
          this is just for this device, and you can change it anytime from Account.
        </div>
        <button
          onClick={() => onPick("google")}
          style={{ ...roleOption, justifyContent: "center", borderColor: COLORS.border, marginBottom: 8 }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Google Maps</span>
        </button>
        <button onClick={() => onPick("apple")} style={{ ...roleOption, justifyContent: "center", borderColor: COLORS.border }}>
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Apple Maps</span>
        </button>
        <button
          onClick={onDismiss}
          style={{
            display: "block",
            width: "100%",
            textAlign: "center",
            background: "transparent",
            border: "none",
            marginTop: 12,
            padding: 0,
            cursor: "pointer",
            fontFamily: FONT_BODY,
            fontWeight: 600,
            color: COLORS.muted,
            fontSize: 13,
          }}
        >
          I'll decide later
        </button>
      </div>
    </div>
  );
}

function MonthlyGoalPromptModal({ monthLabel, defaultTakeHome, onSetGoal, onDismiss }) {
  useModalBackClose(onDismiss);
  const [draft, setDraft] = useState(defaultTakeHome ? String(defaultTakeHome) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async () => {
    const n = parseFloat(draft);
    if (isNaN(n) || n < 0) {
      setErr("Enter a non-negative amount");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await onSetGoal(n);
    } catch (e) {
      setErr(e.message || "Couldn't save that");
      setBusy(false);
    }
  };

  return (
    <div style={modalOverlay} onClick={onDismiss}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              background: `${COLORS.accent}1a`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Target size={24} color={COLORS.accent} />
          </div>
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 700,
            fontSize: 17,
            color: COLORS.ink,
            textAlign: "center",
            marginBottom: 8,
          }}
        >
          It's {monthLabel} — start the month off right
        </div>
        <div
          style={{
            fontFamily: FONT_BODY,
            fontSize: 15.5,
            fontWeight: 600,
            color: COLORS.ink,
            textAlign: "center",
            marginBottom: 16,
          }}
        >
          How much do you want to make this month?!
        </div>
        <input
          type="number"
          inputMode="decimal"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="e.g. 10000"
          style={{ ...modalInput, textAlign: "center", fontSize: 22, fontWeight: 700 }}
        />
        {err && (
          <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8, textAlign: "center" }}>
            {err}
          </div>
        )}
        <button
          onClick={submit}
          disabled={busy}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 14, opacity: busy ? 0.6 : 1 }}
        >
          Set my goal
        </button>
        <button
          onClick={onDismiss}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Not now</span>
        </button>
      </div>
    </div>
  );
}

// deliberately more forceful than the other auto-popups: centered over the
// middle of the screen rather than a bottom sheet, with no tap-outside or
// back-gesture dismissal — the owner/viewer has to actively pick "View
// requests" or "Not now" to get rid of it
function WarrantyAlertModal({ count, onView, onDismiss }) {
  return (
    <div style={{ ...modalOverlay, alignItems: "center", padding: 20, boxSizing: "border-box" }}>
      <div style={{ ...modalCard, borderRadius: 20, border: `1px solid ${COLORS.border}`, maxWidth: 380 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              background: `${COLORS.rust}1a`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Wrench size={26} color={COLORS.rust} />
          </div>
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 700,
            fontSize: 18,
            color: COLORS.ink,
            textAlign: "center",
            marginBottom: 8,
          }}
        >
          {count === 1 ? "You have a warranty request" : `You have ${count} warranty requests`} that{" "}
          {count === 1 ? "has" : "have"} not been resolved
        </div>
        <div
          style={{
            fontFamily: FONT_BODY,
            fontSize: 14,
            color: COLORS.muted,
            textAlign: "center",
            marginBottom: 20,
          }}
        >
          Please take the next steps to resolve the issue.
        </div>
        <button
          onClick={onView}
          style={{ ...addBtn, background: COLORS.rust, width: "100%", justifyContent: "center" }}
        >
          View requests
        </button>
        <button
          onClick={onDismiss}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Not now</span>
        </button>
      </div>
    </div>
  );
}

// owner-only, once per app open (see maybeShowMissingInfoAlert), deliberately
// bare — the ask is just "go fill these in", so a single Close button is all
// this needs
function MissingInfoAlertModal({ leads, onClose }) {
  const missing = (leads || []).filter(
    (l) => !l.archived && l.stage !== "lost" && (!l.phone || !l.email || !l.address)
  );

  return (
    <div style={{ ...modalOverlay, alignItems: "center", padding: 20, boxSizing: "border-box" }}>
      <div style={{ ...modalCard, borderRadius: 20, border: `1px solid ${COLORS.border}`, maxWidth: 380 }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              background: `${COLORS.amber}1a`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <User size={26} color={COLORS.amber} />
          </div>
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 700,
            fontSize: 18,
            color: COLORS.ink,
            textAlign: "center",
            marginBottom: 8,
          }}
        >
          {missing.length === 1 ? "1 lead is" : `${missing.length} leads are`} missing customer info
        </div>
        <div
          style={{
            fontFamily: FONT_BODY,
            fontSize: 14,
            color: COLORS.muted,
            textAlign: "center",
            marginBottom: missing.length ? 12 : 20,
          }}
        >
          Please update these leads with a phone number, email, and address when you get a chance.
        </div>
        {missing.length > 0 && (
          <div
            style={{
              maxHeight: 140,
              overflowY: "auto",
              marginBottom: 20,
              border: `1px solid ${COLORS.border}`,
              borderRadius: 10,
            }}
          >
            {missing.map((l) => (
              <div
                key={l.id}
                style={{
                  padding: "8px 12px",
                  borderBottom: `1px solid ${COLORS.border}`,
                  fontFamily: FONT_BODY,
                  fontSize: 13.5,
                  color: COLORS.ink,
                }}
              >
                {l.name}
                <span style={{ color: COLORS.muted }}>
                  {" — missing "}
                  {[!l.phone && "phone", !l.email && "email", !l.address && "address"].filter(Boolean).join(", ")}
                </span>
              </div>
            ))}
          </div>
        )}
        <button
          onClick={onClose}
          style={{ ...addBtn, background: COLORS.accent, width: "100%", justifyContent: "center" }}
        >
          Close
        </button>
      </div>
    </div>
  );
}

function AccountModal({ role, onSwitch, onLogout, onClose, mapsPreference, onSetMapsPreference }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [passcode, setPasscode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState("checking"); // checking | unsupported | enabled | disabled
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState("");

  useEffect(() => {
    if (!pushSupported()) {
      setPushStatus("unsupported");
      return;
    }
    getPushSubscription()
      .then((sub) => setPushStatus(sub ? "enabled" : "disabled"))
      .catch(() => setPushStatus("disabled"));
  }, []);

  const togglePush = async () => {
    setPushBusy(true);
    setPushError("");
    try {
      if (pushStatus === "enabled") {
        await disablePush();
        setPushStatus("disabled");
      } else {
        await enablePush();
        setPushStatus("enabled");
      }
    } catch (e) {
      setPushError(e.message || "Couldn't update notifications");
    } finally {
      setPushBusy(false);
    }
  };

  const submit = async () => {
    if (!passcode || busy) return;
    setBusy(true);
    setErr("");
    try {
      await onSwitch(passcode);
    } catch (e) {
      setErr(e.message || "Incorrect passcode");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>Account</div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
          Signed in as <strong style={{ color: COLORS.ink }}>{role === "owner" ? "Editor" : "Viewer"}</strong> on
          this device.
        </div>

        {pushStatus !== "unsupported" && (
          <>
            <button
              onClick={togglePush}
              disabled={pushBusy || pushStatus === "checking"}
              style={{
                ...roleOption,
                borderColor: pushStatus === "enabled" ? COLORS.accent : COLORS.border,
                cursor: "pointer",
                opacity: pushBusy || pushStatus === "checking" ? 0.6 : 1,
              }}
            >
              <Bell size={16} color={pushStatus === "enabled" ? COLORS.accent : COLORS.ink} />
              <div>
                <div style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>
                  {pushStatus === "enabled" ? "Notifications on for this device" : "Get notified of new leads"}
                </div>
                <div style={{ fontFamily: FONT_BODY, fontSize: 12, color: COLORS.muted }}>
                  {pushStatus === "checking"
                    ? "Checking…"
                    : pushStatus === "enabled"
                    ? "Tap to turn off on this device"
                    : "Tap to enable push notifications here"}
                </div>
              </div>
            </button>
            {pushError && (
              <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 6 }}>{pushError}</div>
            )}
          </>
        )}

        <label style={modalLabel}>Directions app on this device</label>
        <div style={{ display: "flex", gap: 8 }}>
          {[
            { key: "apple", label: "Apple Maps" },
            { key: "google", label: "Google Maps" },
          ].map((opt) => (
            <button
              key={opt.key}
              onClick={() => onSetMapsPreference(opt.key)}
              style={{
                ...roleOption,
                flex: 1,
                justifyContent: "center",
                borderColor: mapsPreference === opt.key ? COLORS.accent : COLORS.border,
                background: mapsPreference === opt.key ? `${COLORS.accent}1a` : COLORS.surfaceMuted,
              }}
            >
              <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 13.5 }}>
                {opt.label}
              </span>
            </button>
          ))}
        </div>

        <label style={modalLabel}>Switch access with a different passcode</label>
        <input
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          style={modalInput}
          placeholder="Enter passcode"
        />
        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8 }}>{err}</div>}
        <button
          onClick={submit}
          disabled={busy || !passcode}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 12, opacity: busy || !passcode ? 0.6 : 1 }}
        >
          Switch
        </button>
        <button
          onClick={onLogout}
          style={{ ...roleOption, marginTop: 16, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>
            Log out on this device
          </span>
        </button>
      </div>
    </div>
  );
}

function stageLabel(type, stage) {
  const list = type === "warranty" ? WARRANTY_STAGES : STAGES;
  return list.find((s) => s.key === stage)?.short || stage;
}

// running activity feed embedded directly on the dashboard, below the
// tiles — lead/warranty moves for everyone, plus (owner-only, since the
// server only includes it for that role) every time the project manager
// opens the app. Fetches fresh each time the dashboard mounts (switching
// views unmounts it, so no separate polling is needed).
function ActivityFeed({ role }) {
  const [entries, setEntries] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api
      .listActivityFeed()
      .then(setEntries)
      .catch(() => setErr("Couldn't load recent activity"));
  }, []);

  const actorLabel = (entryRole) => {
    if (entryRole === role) return "You";
    return entryRole === "owner" ? "The owner" : "Project manager";
  };

  return (
    <div style={{ ...statCard, marginTop: 4 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
        <Activity size={15} color={COLORS.muted} />
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 13.5, color: COLORS.ink }}>
          Recent activity
        </div>
      </div>

      {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8 }}>{err}</div>}

      {entries === null ? (
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginTop: 8 }}>Loading…</div>
      ) : entries.length === 0 ? (
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginTop: 8 }}>
          Lead and warranty moves will show up here as they happen.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column" }}>
          {entries.map((e) =>
            e.kind === "access" ? (
              <div key={e.id} style={{ padding: "9px 0", borderTop: `1px solid ${COLORS.border}` }}>
                <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: COLORS.ink }}>
                  Project manager opened the app
                </div>
                <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: "#8A8478" }}>
                  {fmtRelativeTime(e.createdAt)}
                </div>
              </div>
            ) : (
              <div key={e.id} style={{ padding: "9px 0", borderTop: `1px solid ${COLORS.border}` }}>
                <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: COLORS.ink }}>
                  <strong>{e.entityName}</strong> {e.type === "warranty" ? "(warranty) " : ""}moved
                  {e.fromStage ? ` ${stageLabel(e.type, e.fromStage)} →` : ""} {stageLabel(e.type, e.toStage)}
                </div>
                <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: "#8A8478" }}>
                  {actorLabel(e.role)} · {fmtRelativeTime(e.createdAt)}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

// live progress bar comparing this month's actual won revenue against the
// monthly revenue needed to hit the take-home goal — "actual" is whatever's
// already won this calendar month (stats.wonMonth), so this updates on its
// own as the board changes, no separate tracking needed
function GoalProgressMeter({ goal, actual }) {
  const pct = goal > 0 ? (actual / goal) * 100 : 0;
  const hit = pct >= 100;
  const barColor = hit ? COLORS.accent : COLORS.progress;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
        <span style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>This month so far</span>
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 13.5, color: hit ? COLORS.accent : COLORS.ink }}>
          {fmtCurrency(actual)} <span style={{ fontWeight: 400, color: COLORS.muted }}>of {fmtCurrency(goal)}</span>
        </span>
      </div>
      <div style={{ height: 10, borderRadius: 5, background: COLORS.surfaceMuted, border: `1px solid ${COLORS.border}`, overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            width: `${Math.max(0, Math.min(100, pct))}%`,
            background: barColor,
            borderRadius: 5,
            transition: "width 400ms ease-out",
          }}
        />
      </div>
      <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 5 }}>
        {hit
          ? `Goal hit — ${Math.round(pct)}% of this month's target${pct > 100 ? `, ${fmtCurrency(actual - goal)} over` : ""}`
          : `${Math.round(pct)}% of the way there — ${fmtCurrency(Math.max(0, goal - actual))} to go`}
      </div>
    </div>
  );
}

// the meter + breakdown tiles, shared by the editing form's live preview and
// the Goals page's read-only status view
function GoalPlanSummary({ plan, wonThisMonth, takeHomeNum }) {
  return (
    <div style={{ marginTop: 18 }}>
      <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginBottom: 10 }}>
        To take home {fmtCurrency(takeHomeNum)}/month ({fmtCurrency(takeHomeNum * 12)}/year) at these rates:
      </div>

      <GoalProgressMeter goal={plan.requiredRevenuePerMonth} actual={wonThisMonth} />

      <div style={{ ...metricsGrid, marginTop: 14 }}>
        <div style={metricTile}>
          <div style={metricLabel}>Won revenue needed</div>
          <div style={metricValue}>{fmtCurrency(plan.requiredRevenuePerMonth)}</div>
          <div style={metricSub}>per month{plan.annualOverhead > 0 ? ` (incl. overhead)` : ""}</div>
        </div>
        <div style={metricTile}>
          <div style={metricLabel}>Jobs needed</div>
          <div style={metricValue}>{Math.ceil(plan.jobsPerYear)}</div>
          <div style={metricSub}>per year (~{Math.ceil(plan.jobsPerMonth)}/month)</div>
        </div>
        <div style={metricTile}>
          <div style={metricLabel}>Leads / month</div>
          <div style={metricValue}>{Math.ceil(plan.leadsPerMonth)}</div>
          <div style={metricSub}>{Math.ceil(plan.leadsPerYear)}/year</div>
        </div>
        <div style={metricTile}>
          <div style={metricLabel}>Leads / week</div>
          <div style={metricValue}>{plan.leadsPerWeek.toFixed(1)}</div>
          <div style={metricSub}>plan for {Math.ceil(plan.leadsPerWeek)}</div>
        </div>
      </div>
    </div>
  );
}

// wraps the editable inputs; used both for first-time setup (no onCancel)
// and for revising an existing goal from the Goals page (onCancel provided)
function IncomeGoalEditor({ settings, onSaveSettings, myMetrics, wonThisMonth, onSaved, onCancel }) {
  const [takeHomeDraft, setTakeHomeDraft] = useState(settings.goalMonthlyTakeHome ? String(settings.goalMonthlyTakeHome) : "");
  const [overheadDraft, setOverheadDraft] = useState(settings.goalMonthlyOverhead ? String(settings.goalMonthlyOverhead) : "");
  const [winRateDraft, setWinRateDraft] = useState(String(settings.goalNationalWinRate));
  const [avgJobDraft, setAvgJobDraft] = useState(String(settings.goalNationalAvgJobValue));
  const [marginDraft, setMarginDraft] = useState(String(settings.goalNationalProfitMargin));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);

  const source = settings.goalDataSource;

  const switchSource = async (next) => {
    if (next === source) return;
    try {
      await onSaveSettings({ goalDataSource: next });
    } catch {
      // best-effort — a failed preference switch just doesn't stick, not
      // worth an error banner over
    }
  };

  const takeHomeNum = parseFloat(takeHomeDraft);
  const canSubmit = takeHomeDraft.trim() !== "" && !isNaN(takeHomeNum) && takeHomeNum >= 0;
  const overheadNum = overheadDraft.trim() === "" ? 0 : parseFloat(overheadDraft);

  const submit = async () => {
    if (isNaN(takeHomeNum) || takeHomeNum < 0) {
      setErr("Enter a non-negative take-home amount");
      return;
    }
    if (isNaN(overheadNum) || overheadNum < 0) {
      setErr("Enter a non-negative overhead amount");
      return;
    }
    const patch = { goalMonthlyTakeHome: takeHomeNum, goalMonthlyOverhead: overheadNum };
    if (source === "national") {
      const winRate = parseFloat(winRateDraft);
      const avgJob = parseFloat(avgJobDraft);
      const margin = parseFloat(marginDraft);
      if (isNaN(winRate) || winRate <= 0 || winRate > 100) return setErr("Win rate must be between 0 and 100");
      if (isNaN(avgJob) || avgJob <= 0) return setErr("Average job value must be greater than 0");
      if (isNaN(margin) || margin <= 0 || margin > 100) return setErr("Profit margin must be between 0 and 100");
      patch.goalNationalWinRate = winRate;
      patch.goalNationalAvgJobValue = avgJob;
      patch.goalNationalProfitMargin = margin;
    }
    setBusy(true);
    setErr("");
    try {
      await onSaveSettings(patch);
      setSaved(true);
      setTimeout(() => {
        setSaved(false);
        onSaved?.();
      }, 700);
    } catch (e) {
      setErr(e.message || "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  const missing = [];
  if (source === "mine") {
    if (!myMetrics.closeRateSample) missing.push("win rate");
    if (!myMetrics.avgWonRevenueSample) missing.push("average job value");
    if (!myMetrics.avgProfitMarginSample) missing.push("profit margin");
  }

  const inputs =
    source === "national"
      ? { winRatePercent: parseFloat(winRateDraft), avgJobValue: parseFloat(avgJobDraft), profitMarginPercent: parseFloat(marginDraft) }
      : {
          winRatePercent: myMetrics.closeRate != null ? myMetrics.closeRate * 100 : null,
          avgJobValue: myMetrics.avgWonRevenue,
          profitMarginPercent: myMetrics.avgProfitMargin,
        };

  const plan =
    !missing.length && canSubmit && takeHomeNum > 0 && !isNaN(overheadNum) && overheadNum >= 0
      ? computeGoalPlan({ annualTakeHome: takeHomeNum * 12, monthlyOverhead: overheadNum, ...inputs })
      : null;

  return (
    <div style={lookbackPanel}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 14 }}>
        Set the monthly take-home you want, and this works backward to how many leads it takes to get there.
      </div>

      <label style={{ ...modalLabel, marginTop: 0 }}>Desired take-home (per month)</label>
      <input
        type="number"
        inputMode="decimal"
        value={takeHomeDraft}
        onChange={(e) => setTakeHomeDraft(e.target.value)}
        placeholder="e.g. 10000"
        style={modalInput}
      />

      <label style={modalLabel}>Business overhead (per month)</label>
      <input
        type="number"
        inputMode="decimal"
        value={overheadDraft}
        onChange={(e) => setOverheadDraft(e.target.value)}
        placeholder="e.g. 7000"
        style={modalInput}
      />
      <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 4 }}>
        Bills, payroll for staff like a project manager, and other fixed costs — not counting your own take-home.
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14, marginBottom: 12 }}>
        <button
          onClick={() => switchSource("national")}
          style={{ ...lookbackPresetBtn, ...(source === "national" ? lookbackPresetBtnActive : {}), flex: 1, justifyContent: "center" }}
        >
          National averages
        </button>
        <button
          onClick={() => switchSource("mine")}
          style={{ ...lookbackPresetBtn, ...(source === "mine" ? lookbackPresetBtnActive : {}), flex: 1, justifyContent: "center" }}
        >
          My averages
        </button>
      </div>

      {source === "national" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div>
            <label style={{ ...modalLabel, marginTop: 0 }}>Win rate (%)</label>
            <input type="number" inputMode="decimal" value={winRateDraft} onChange={(e) => setWinRateDraft(e.target.value)} style={modalInput} />
          </div>
          <div>
            <label style={{ ...modalLabel, marginTop: 0 }}>Average job value ($)</label>
            <input type="number" inputMode="decimal" value={avgJobDraft} onChange={(e) => setAvgJobDraft(e.target.value)} style={modalInput} />
          </div>
          <div>
            <label style={{ ...modalLabel, marginTop: 0 }}>Profit margin per job (%)</label>
            <input type="number" inputMode="decimal" value={marginDraft} onChange={(e) => setMarginDraft(e.target.value)} style={modalInput} />
            <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 4 }}>
              What's left from a typical job after materials, labor, and day-to-day job costs — not your monthly
              overhead above, that's already handled separately.
            </div>
          </div>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted }}>
            Based on published industry benchmarks — ~25% average close rate for renovation contractors, ~$9,500
            national average roofing job as a stand-in job value, ~24% average gross profit margin for construction
            businesses (remodeling/specialty trades often run higher — 30–40%+). Edit these to fit your trade and
            region.
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.ink }}>
            Win rate:{" "}
            {myMetrics.closeRateSample
              ? `${Math.round(myMetrics.closeRate * 100)}% (${myMetrics.closeRateWon} won / ${myMetrics.closeRateSample} decided)`
              : "not enough data yet"}
          </div>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.ink }}>
            Average job value:{" "}
            {myMetrics.avgWonRevenueSample ? `${fmtCurrency(myMetrics.avgWonRevenue)} (${myMetrics.avgWonRevenueSample} won jobs)` : "not enough data yet"}
          </div>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.ink }}>
            Profit margin per job:{" "}
            {myMetrics.avgProfitMarginSample
              ? `${myMetrics.avgProfitMargin.toFixed(0)}% (${myMetrics.avgProfitMarginSample} jobs with cost data)`
              : "not enough data yet"}
          </div>
        </div>
      )}

      {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 10 }}>{err}</div>}
      {saved && <div style={{ color: COLORS.accent, fontFamily: FONT_BODY, fontSize: 13, marginTop: 10 }}>Saved.</div>}

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button
          onClick={submit}
          disabled={busy || !canSubmit}
          style={{ ...addBtn, flex: 1, justifyContent: "center", opacity: busy || !canSubmit ? 0.6 : 1 }}
        >
          Save
        </button>
        {onCancel && (
          <button
            onClick={onCancel}
            disabled={busy}
            style={{ ...roleOption, flex: 1, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
          >
            <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
          </button>
        )}
      </div>

      {missing.length > 0 && (
        <div style={{ marginTop: 14, fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
          Not enough of your own data yet for {missing.join(", ")} — switch to National averages, or add revenue and cost
          details to more won jobs' final reports.
        </div>
      )}

      {plan && <GoalPlanSummary plan={plan} wonThisMonth={wonThisMonth} takeHomeNum={takeHomeNum} />}
    </div>
  );
}

// wraps the editor: shows a read-only status view (live meter + breakdown)
// by default once a goal exists — the main thing to see at a glance — and
// only reveals the adjustable inputs when "Edit goal" is tapped
function GoalsView({ settings, onSaveSettings, myMetrics, wonThisMonth }) {
  const { plan, missing, takeHomeNum } = computeGoalPlanFromSettings(settings, myMetrics);
  const hasGoal = takeHomeNum > 0;
  const [editing, setEditing] = useState(!hasGoal);

  return (
    <div style={{ padding: 16 }}>
      {hasGoal && !editing ? (
        <div style={lookbackPanel}>
          {plan ? (
            <GoalPlanSummary plan={plan} wonThisMonth={wonThisMonth} takeHomeNum={takeHomeNum} />
          ) : (
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
              Not enough of your own data yet for {missing.join(", ")} — switch to National averages, or add revenue
              and cost details to more won jobs' final reports.
            </div>
          )}
          <button
            onClick={() => setEditing(true)}
            style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 18 }}
          >
            Edit goal
          </button>
        </div>
      ) : (
        <IncomeGoalEditor
          settings={settings}
          onSaveSettings={onSaveSettings}
          myMetrics={myMetrics}
          wonThisMonth={wonThisMonth}
          onSaved={() => setEditing(false)}
          onCancel={hasGoal ? () => setEditing(false) : null}
        />
      )}
    </div>
  );
}

// self-contained: owns its own source filter + drill-down modal state, so it
// only needs the raw leads/overhead inputs to compute from
function MetricsView({ leads, overheadPercent }) {
  const [metricsSource, setMetricsSource] = useState("all");
  const [metricInfo, setMetricInfo] = useState(null); // METRIC_INFO entry | null

  const metrics = useMemo(() => {
    const group = METRIC_SOURCE_GROUPS.find((g) => g.key === metricsSource) || METRIC_SOURCE_GROUPS[0];
    return computeMetrics((leads || []).filter(group.match), overheadPercent);
  }, [leads, metricsSource, overheadPercent]);

  return (
    <div style={{ padding: 16 }}>
      <div style={lookbackPanel}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
          {METRIC_SOURCE_GROUPS.map((g) => (
            <button
              key={g.key}
              onClick={() => setMetricsSource(g.key)}
              style={{
                ...lookbackPresetBtn,
                ...(metricsSource === g.key ? lookbackPresetBtnActive : {}),
              }}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginBottom: 12 }}>
          Based on {metrics.totalLeads} lead{metrics.totalLeads === 1 ? "" : "s"}
        </div>
        <div style={metricsGrid}>
          {METRIC_INFO.map((info) => (
            <button key={info.key} onClick={() => setMetricInfo(info)} style={{ ...metricTile, ...metricTileBtn }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <div style={metricLabel}>{info.label}</div>
                <Info size={13} color={COLORS.muted} />
              </div>
              <div style={metricValue}>{info.value(metrics)}</div>
              <div style={metricSub}>{info.sub(metrics)}</div>
            </button>
          ))}
        </div>
      </div>

      {metricInfo && (
        <div style={modalOverlay} onClick={() => setMetricInfo(null)}>
          <div style={modalCard} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
                {metricInfo.label}
              </div>
              <button onClick={() => setMetricInfo(null)} style={iconBtnGhost} aria-label="Close">
                <X size={18} color={COLORS.muted} />
              </button>
            </div>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 24, color: COLORS.ink }}>
              {metricInfo.value(metrics)}
            </div>
            <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginTop: 2, marginBottom: 14 }}>
              {metricInfo.sub(metrics)}
            </div>
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: COLORS.ink, lineHeight: 1.5, marginBottom: metricInfo.chart ? 18 : 0 }}>
              {metricInfo.description}
            </div>
            {metricInfo.chart && metricInfo.chart(metrics)}
          </div>
        </div>
      )}
    </div>
  );
}

function DashboardTile({ onClick, icon, title, children, accent, big }) {
  return (
    <button
      onClick={onClick}
      style={{
        ...statCard,
        ...statCardBtn,
        display: "block",
        width: "100%",
        borderLeft: `4px solid ${accent || COLORS.accent}`,
        padding: big ? "18px" : "14px 16px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8 }}>
        {icon}
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: big ? 15 : 13.5, color: COLORS.ink }}>
          {title}
        </span>
      </div>
      {children}
    </button>
  );
}

// the home screen — leads with "how am I doing on my goals" as the headline
// tile, with Job Board / Warranty / Appointments as quick-glance tiles below
// that tap through to their full views
function DashboardView({
  editable,
  role,
  settings,
  stats,
  counts,
  openWarrantyCount,
  upcomingAppointment,
  myMetrics,
  onOpenGoals,
  onOpenMetrics,
  onOpenBoard,
  onOpenWarranty,
  onOpenCalendar,
  onOpenSchedule,
  onOpenAppointments,
  onOpenLead,
  leads,
  onOpenLeadProfile,
}) {
  const { plan, takeHomeNum } = computeGoalPlanFromSettings(settings, myMetrics);
  const hasGoal = takeHomeNum > 0;
  const pct = plan && plan.requiredRevenuePerMonth > 0 ? (stats.wonMonth / plan.requiredRevenuePerMonth) * 100 : 0;
  const activeLeadsCount = STAGES.reduce((sum, s) => sum + (counts[s.key] || 0), 0);
  const [showPaymentsDue, setShowPaymentsDue] = useState(false);

  // every payee, across every non-archived, completed-or-later lead, still
  // owed money — "who do I owe" is only worth surfacing once a job is
  // actually done, not while amounts could still change mid-job
  const duePayees = editable
    ? (leads || [])
        .filter((l) => !l.archived && AT_OR_AFTER_COMPLETED_STAGES.has(l.stage))
        .flatMap((l) => (l.payees || []).map((p) => ({ lead: l, payee: p, ...payeeTotals(p) })))
        .filter((d) => d.remaining > 0)
        .sort((a, b) => b.remaining - a.remaining)
    : [];
  const totalOwed = duePayees.reduce((sum, d) => sum + d.remaining, 0);

  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <UpNextTile onOpen={onOpenSchedule} />

      {editable && (
        <DashboardTile onClick={onOpenGoals} icon={<Target size={16} color={COLORS.accent} />} title="Goals" big>
          {hasGoal && plan ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6, flexWrap: "wrap", gap: 4 }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 20, color: COLORS.ink }}>
                  {fmtCurrency(stats.wonMonth)}
                </span>
                <span style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>
                  of {fmtCurrency(plan.requiredRevenuePerMonth)} this month
                </span>
              </div>
              <div
                style={{
                  height: 8,
                  borderRadius: 4,
                  background: COLORS.surfaceMuted,
                  border: `1px solid ${COLORS.border}`,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${Math.max(0, Math.min(100, pct))}%`,
                    background: pct >= 100 ? COLORS.accent : COLORS.progress,
                    borderRadius: 4,
                  }}
                />
              </div>
              <div style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted, marginTop: 6 }}>
                {pct >= 100 ? "Goal hit for this month — tap to see the full breakdown" : `${Math.round(pct)}% of the way there — tap for details`}
              </div>
            </>
          ) : (
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
              Set a monthly take-home target to see your progress here.
            </div>
          )}
        </DashboardTile>
      )}

      {editable && duePayees.length > 0 && (
        <DashboardTile
          onClick={() => setShowPaymentsDue(true)}
          icon={<AlertCircle size={15} color={COLORS.rust} />}
          title="Payments Due"
          accent={COLORS.rust}
          big
        >
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, color: COLORS.rust }}>
            {fmtCurrency(totalOwed)}
          </div>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 3 }}>
            owed to {duePayees.length} payee{duePayees.length === 1 ? "" : "s"} — tap to see who
          </div>
        </DashboardTile>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <DashboardTile onClick={onOpenBoard} icon={<Grid size={15} color={COLORS.info} />} title="Job Board" accent={COLORS.info}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, color: COLORS.ink }}>
            {activeLeadsCount}
            <span style={{ fontFamily: FONT_BODY, fontWeight: 400, fontSize: 13, color: COLORS.muted }}> active</span>
          </div>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 3 }}>
            {counts.new || 0} new · {counts.insurance ? `${counts.insurance} insurance · ` : ""}{counts.won || 0} won · {counts.scheduled || 0} scheduled · {counts.progress || 0} in progress
          </div>
        </DashboardTile>

        <DashboardTile onClick={onOpenMetrics} icon={<TrendingUp size={15} color={COLORS.accent} />} title="Metrics" accent={COLORS.accent}>
          {myMetrics.closeRateSample ? (
            <>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, color: COLORS.ink }}>
                {Math.round(myMetrics.closeRate * 100)}%
              </div>
              <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 3 }}>
                close rate — tap for full breakdown
              </div>
            </>
          ) : (
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>Not enough data yet</div>
          )}
        </DashboardTile>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <DashboardTile onClick={onOpenWarranty} icon={<Wrench size={15} color={COLORS.rust} />} title="Warranty" accent={COLORS.rust}>
          <div
            style={{
              fontFamily: FONT_DISPLAY,
              fontWeight: 700,
              fontSize: 22,
              color: openWarrantyCount > 0 ? COLORS.rust : COLORS.ink,
            }}
          >
            {openWarrantyCount}
          </div>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 3 }}>
            {openWarrantyCount === 0
              ? "All clear"
              : `unresolved request${openWarrantyCount === 1 ? "" : "s"}`}
          </div>
        </DashboardTile>

        <DashboardTile
          onClick={onOpenAppointments}
          icon={<Calendar size={15} color={COLORS.amber} />}
          title="Next Appointment"
          accent={COLORS.amber}
        >
          {upcomingAppointment ? (
            <>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink }}>
                {upcomingAppointment.name}
              </div>
              <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 3 }}>
                {fmtDateTime(upcomingAppointment.appointmentAt)}
              </div>
            </>
          ) : (
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>None scheduled</div>
          )}
        </DashboardTile>
      </div>

      <DashboardTile
        onClick={onOpenCalendar}
        icon={<Calendar size={16} color={COLORS.progress} />}
        title="Job Calendar"
        accent={COLORS.progress}
        big
      >
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted }}>
          {(counts.won || 0) + (counts.progress || 0) > 0
            ? `${counts.won || 0} won, ${counts.progress || 0} in progress — tap to see the schedule`
            : "See every won job laid out on a calendar, sized by projected build time"}
        </div>
      </DashboardTile>

      <ActivityFeed role={role} />

      {showPaymentsDue && (
        <PaymentsDueModal
          duePayees={duePayees}
          onOpenLead={(id) => {
            setShowPaymentsDue(false);
            onOpenLeadProfile(id);
          }}
          onClose={() => setShowPaymentsDue(false)}
        />
      )}
    </div>
  );
}

// lists every payee across every job who's still owed money, most owed
// first — the answer to "who do I owe and how much", without having to
// remember which job it was on and open it
function PaymentsDueModal({ duePayees, onOpenLead, onClose }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>Payments due</div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {duePayees.map(({ lead, payee, remaining, status }) => (
            <button
              key={payee.id}
              onClick={() => onOpenLead(lead.id)}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                width: "100%",
                textAlign: "left",
                background: "none",
                border: "none",
                borderBottom: `1px solid ${COLORS.border}`,
                padding: "12px 0",
                cursor: "pointer",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 14.5, color: COLORS.ink }}>
                  {payee.name} <span style={{ fontWeight: 500, color: COLORS.muted }}>({PAYEE_ROLE_LABEL[payee.role] || payee.role})</span>
                </div>
                <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginTop: 2 }}>
                  {lead.name}
                  {lead.job ? ` — ${lead.job}` : ""}
                </div>
              </div>
              <div style={{ textAlign: "right", flexShrink: 0 }}>
                <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.rust }}>{fmtCurrency(remaining)}</div>
                <div style={{ fontFamily: FONT_UTIL, fontSize: 11, color: PAYEE_STATUS_STYLE[status].color }}>
                  {PAYEE_STATUS_STYLE[status].label}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// job schedule as a month calendar — one horizontal bar per won job,
// spanning startDate through either its actual completion date or (while
// still scheduled/in progress) a build-pace-projected end date. Visible to
// both roles, same as the leads data it's drawn from.
// "mine" maps directly onto this app's two fixed people: the owner role is
// always Sean, the viewer role is always Dave (see VALID_MANAGERS on the
// server). A job with no manager tagged yet defaults into the owner's
// "My Jobs" (someone has to own it until it's explicitly handed off) but
// never into the viewer's — Dave only sees what he's actually been tagged
// on, same principle the "Lead won!" push gating already uses.
function isMyJob(lead, role) {
  if (role === "owner") return lead.manager === "Sean" || !lead.manager;
  return lead.manager === "Dave";
}

function CalendarView({ leads, allMetrics, role, warrantyRequests, onOpenLead, onOpenWarranty }) {
  const [monthStart, setMonthStart] = useState(() => {
    const d = new Date();
    d.setUTCDate(1);
    d.setUTCHours(0, 0, 0, 0);
    return d;
  });
  // "all" | "mine" | "pm" — the owner-only "pm" tab isolates just what's
  // tagged to Dave, distinct from "mine" (which for the owner also folds in
  // anything unassigned). The viewer's own "mine" tab already isolates
  // exactly this, so they don't get a separate "pm" tab.
  const [calFilter, setCalFilter] = useState("all");

  const toKey = (d) => d.toISOString().slice(0, 10);
  // same UTC-based key the whole grid uses (see toKey/gridStart/gridEnd
  // above), so "today" lines up with whichever cell the grid itself
  // considers today rather than introducing a separate local-time notion
  const todayKey = toKey(new Date());
  const monthLabel = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    monthStart
  );

  const monthEnd = useMemo(() => {
    const d = new Date(monthStart);
    d.setUTCMonth(d.getUTCMonth() + 1);
    d.setUTCDate(0);
    return d;
  }, [monthStart]);

  const gridStart = useMemo(() => {
    const d = new Date(monthStart);
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d;
  }, [monthStart]);
  const gridEnd = useMemo(() => {
    const d = new Date(monthEnd);
    d.setUTCDate(d.getUTCDate() + (6 - d.getUTCDay()));
    return d;
  }, [monthEnd]);
  const gridEndKey = toKey(gridEnd);

  const weeks = useMemo(() => {
    const out = [];
    const cur = new Date(gridStart);
    while (toKey(cur) <= gridEndKey) {
      const days = [];
      for (let i = 0; i < 7; i++) {
        days.push(toKey(cur));
        cur.setUTCDate(cur.getUTCDate() + 1);
      }
      out.push(days);
    }
    return out;
  }, [gridStart, gridEndKey]);

  // one lane number per job, assigned greedily across the whole visible grid
  // (not per-week) so a multi-week job sits in the same row the whole way
  // across instead of jumping lanes each time the calendar wraps a line
  const jobList = useMemo(() => {
    const gridStartKey = toKey(gridStart);
    const leadSpans = (leads || [])
      .filter((l) => l.startDate && CALENDAR_STAGES.has(l.stage))
      .filter((l) => {
        if (calFilter === "mine") return isMyJob(l, role);
        if (calFilter === "pm") return l.manager === "Dave";
        return true;
      })
      .flatMap((l) => {
        // a combo job still on the schedule draws one bar per crew visit,
        // labeled with what that visit is ("Adams · Gutters")
        const visits = (l.pieces || []).filter((p) => p.startDate && p.endDate);
        if (visits.length > 1 && ["won", "scheduled", "progress"].includes(l.stage)) {
          return visits.map((p) => ({
            lead: { ...l, name: `${l.name} · ${p.label}` },
            start: p.startDate,
            end: p.endDate,
            projected: !p.started && !p.done,
          }));
        }
        const span = projectedJobSpan(l, allMetrics);
        return span ? [{ lead: l, ...span }] : [];
      });

    // scheduled warranty repairs — shown regardless of the All/My/PM's Jobs
    // filter, since a warranty request has no manager to filter by, and
    // hiding it there would look like the schedule date silently vanished
    const warrantySpans = (warrantyRequests || [])
      .filter((w) => w.stage === "scheduled" && w.scheduledAt)
      .map((w) => {
        const day = w.scheduledAt.slice(0, 10);
        return {
          lead: { id: w.id, name: w.name, job: w.issue || "Warranty repair" },
          start: day,
          end: day,
          projected: false,
          kind: "warranty",
        };
      });

    const spans = [...leadSpans, ...warrantySpans]
      .filter((j) => j.start <= gridEndKey && j.end >= gridStartKey)
      .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));

    const laneEnds = [];
    for (const job of spans) {
      let lane = laneEnds.findIndex((end) => end < job.start);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(job.end);
      } else {
        laneEnds[lane] = job.end;
      }
      job.lane = lane;
      if (job.kind === "warranty") {
        // a fixed color, not lane-based, so a warranty repair reads as
        // "warranty" at a glance regardless of which lane it lands in —
        // same rust used for warranty everywhere else in the app
        job.color = COLORS.rust;
        job.textColor = "#fff";
      } else {
        // colored by lane, not by lead id — guarantees jobs stacked next to
        // each other (the only case that actually needs to be distinct) get
        // maximally separated colors instead of a hash-collision gamble
        const { bg, text } = laneColor(lane);
        job.color = bg;
        job.textColor = text;
      }
    }
    return spans;
  }, [leads, allMetrics, gridStart, gridEndKey, calFilter, role, warrantyRequests]);

  const BAR_H = 20;
  const BAR_GAP = 4;
  const DAY_LABEL_H = 22;
  const ROW_PAD = 6;
  const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div style={cardsWrap}>
      <div style={stageHeadRow}>
        <button
          onClick={() =>
            setMonthStart((d) => {
              const n = new Date(d);
              n.setUTCMonth(n.getUTCMonth() - 1);
              return n;
            })
          }
          style={navArrow}
          aria-label="Previous month"
        >
          <ChevronLeft size={18} color={COLORS.ink} />
        </button>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 16, textAlign: "center", flex: 1 }}>
          {monthLabel}
        </div>
        <button
          onClick={() =>
            setMonthStart((d) => {
              const n = new Date(d);
              n.setUTCMonth(n.getUTCMonth() + 1);
              return n;
            })
          }
          style={navArrow}
          aria-label="Next month"
        >
          <ChevronRight size={18} color={COLORS.ink} />
        </button>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {[
          { key: "all", label: "All Jobs" },
          { key: "mine", label: "My Jobs" },
          ...(role === "owner" ? [{ key: "pm", label: "PM's Jobs" }] : []),
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setCalFilter(tab.key)}
            style={{
              ...tabBtn,
              background: calFilter === tab.key ? COLORS.accent : "transparent",
              color: calFilter === tab.key ? COLORS.surface : COLORS.ink,
              borderColor: COLORS.accent,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted }}>
        {calFilter === "mine"
          ? role === "owner"
            ? "Just what's tagged to you, plus anything unassigned. "
            : "Just the jobs tagged to you. "
          : calFilter === "pm"
            ? "Just what's tagged to your PM. "
            : "One bar per won job, a different color for each — solid once it's actually in progress or done, softer while it's just scheduled and the length is a build-pace estimate. Scheduled warranty repairs show up in rust. "}
        Tap a bar to open it.
      </div>

      {jobList.length === 0 && (
        <div style={emptyState}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 15, marginBottom: 4 }}>
            Nothing scheduled this month
          </div>
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>
            Set a start date on a won job and it'll show up here.
          </div>
        </div>
      )}

      <div style={{ ...ticket, flexDirection: "column", padding: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", borderBottom: `1px solid ${COLORS.border}` }}>
          {WEEKDAY_LABELS.map((d) => (
            <div key={d} style={{ fontFamily: FONT_UTIL, fontSize: 11, color: COLORS.muted, textAlign: "center", padding: "6px 0" }}>
              {d}
            </div>
          ))}
        </div>

        {weeks.map((days, wi) => {
          const weekStart = days[0];
          const weekEnd = days[6];
          const rowJobs = jobList.filter((j) => j.start <= weekEnd && j.end >= weekStart);
          const laneCount = rowJobs.length ? Math.max(...rowJobs.map((j) => j.lane)) + 1 : 0;
          const rowHeight = DAY_LABEL_H + laneCount * (BAR_H + BAR_GAP) + ROW_PAD;

          return (
            <div
              key={weekStart}
              style={{
                position: "relative",
                borderBottom: wi < weeks.length - 1 ? `1px solid ${COLORS.border}` : "none",
                height: rowHeight,
              }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)" }}>
                {days.map((dayKey) => {
                  const dayNum = Number(dayKey.slice(8, 10));
                  const isToday = dayKey === todayKey;
                  const isPast = dayKey < todayKey;
                  return (
                    <div
                      key={dayKey}
                      style={{
                        borderRight: `1px solid ${COLORS.border}`,
                        height: DAY_LABEL_H,
                        padding: "4px 0 0 4px",
                        background: isToday ? "rgba(71,147,107,0.12)" : isPast ? "#F0EEE8" : "transparent",
                        outline: isToday ? `2px solid ${COLORS.accent}` : "none",
                        outlineOffset: -2,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: FONT_UTIL,
                          fontSize: 11,
                          fontWeight: isToday ? 800 : 400,
                          color: isToday ? COLORS.accent : COLORS.muted,
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          ...(isToday
                            ? { width: 16, height: 16, borderRadius: "50%", background: COLORS.accent, color: "#fff" }
                            : {}),
                        }}
                      >
                        {dayNum}
                      </span>
                    </div>
                  );
                })}
              </div>

              {rowJobs.map((job) => {
                const clippedStart = job.start >= weekStart ? job.start : weekStart;
                const clippedEnd = job.end <= weekEnd ? job.end : weekEnd;
                const startCol = days.indexOf(clippedStart);
                const endCol = days.indexOf(clippedEnd);
                const left = (startCol / 7) * 100;
                const width = ((endCol - startCol + 1) / 7) * 100;
                return (
                  <button
                    key={`${job.lead.id}-${job.start}-${weekStart}`}
                    onClick={() => (job.kind === "warranty" ? onOpenWarranty() : onOpenLead(job.lead.id))}
                    title={`${job.lead.name}${job.lead.job ? " — " + job.lead.job : ""} · ${fmtDate(job.start)}–${fmtDate(
                      job.end
                    )}${job.projected ? " (projected)" : ""}`}
                    style={{
                      position: "absolute",
                      left: `calc(${left}% + 3px)`,
                      width: `calc(${width}% - 6px)`,
                      top: DAY_LABEL_H + job.lane * (BAR_H + BAR_GAP),
                      height: BAR_H,
                      background: job.color,
                      opacity: job.projected ? 0.55 : 1,
                      border: job.projected ? `1.5px dashed ${job.color}` : "none",
                      borderRadius: 5,
                      color: job.textColor,
                      fontFamily: FONT_UTIL,
                      fontSize: 11,
                      fontWeight: 600,
                      textAlign: "left",
                      padding: "0 6px",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      cursor: "pointer",
                    }}
                  >
                    {job.lead.name}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function localDayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// a dedicated month-at-a-time calendar of sales appointments — separate from
// the Job Calendar above because appointments are a single moment in the
// day (with a real time-of-day), not a multi-day span, so they're grouped
// by the viewer's local calendar date rather than the UTC-pinned date keys
// the job-span grid uses for plain YYYY-MM-DD start/end dates
function AppointmentsView({ leads, onOpenLead }) {
  const [monthStart, setMonthStart] = useState(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });

  const monthLabel = monthStart.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayKey = localDayKey(today);

  const monthEnd = useMemo(() => {
    const d = new Date(monthStart);
    d.setMonth(d.getMonth() + 1);
    d.setDate(0);
    return d;
  }, [monthStart]);

  const gridStart = useMemo(() => {
    const d = new Date(monthStart);
    d.setDate(d.getDate() - d.getDay());
    return d;
  }, [monthStart]);
  const gridEnd = useMemo(() => {
    const d = new Date(monthEnd);
    d.setDate(d.getDate() + (6 - d.getDay()));
    return d;
  }, [monthEnd]);

  const weeks = useMemo(() => {
    const out = [];
    const cur = new Date(gridStart);
    while (cur <= gridEnd) {
      const days = [];
      for (let i = 0; i < 7; i++) {
        days.push(new Date(cur));
        cur.setDate(cur.getDate() + 1);
      }
      out.push(days);
    }
    return out;
  }, [gridStart, gridEnd]);

  const apptsByDay = useMemo(() => {
    const map = {};
    for (const l of leads || []) {
      if (l.archived || !l.appointmentAt) continue;
      const date = new Date(l.appointmentAt);
      if (isNaN(date.getTime())) continue;
      const key = localDayKey(date);
      (map[key] || (map[key] = [])).push({ lead: l, date });
    }
    for (const key in map) map[key].sort((a, b) => a.date - b.date);
    return map;
  }, [leads]);

  const monthHasAppointments = useMemo(
    () => Object.keys(apptsByDay).some((key) => key >= localDayKey(gridStart) && key <= localDayKey(gridEnd)),
    [apptsByDay, gridStart, gridEnd]
  );

  const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MAX_VISIBLE = 3;

  return (
    <div style={cardsWrap}>
      <div style={stageHeadRow}>
        <button
          onClick={() =>
            setMonthStart((d) => {
              const n = new Date(d);
              n.setMonth(n.getMonth() - 1);
              return n;
            })
          }
          style={navArrow}
          aria-label="Previous month"
        >
          <ChevronLeft size={18} color={COLORS.ink} />
        </button>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 16, textAlign: "center", flex: 1 }}>
          {monthLabel}
        </div>
        <button
          onClick={() =>
            setMonthStart((d) => {
              const n = new Date(d);
              n.setMonth(n.getMonth() + 1);
              return n;
            })
          }
          style={navArrow}
          aria-label="Next month"
        >
          <ChevronRight size={18} color={COLORS.ink} />
        </button>
      </div>

      <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted }}>Tap an appointment to open it.</div>

      {!monthHasAppointments && (
        <div style={emptyState}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 15, marginBottom: 4 }}>
            Nothing scheduled this month
          </div>
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>
            Set an appointment time on a lead and it'll show up here.
          </div>
        </div>
      )}

      <div style={{ ...ticket, flexDirection: "column", padding: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", borderBottom: `1px solid ${COLORS.border}` }}>
          {WEEKDAY_LABELS.map((d) => (
            <div key={d} style={{ fontFamily: FONT_UTIL, fontSize: 11, color: COLORS.muted, textAlign: "center", padding: "6px 0" }}>
              {d}
            </div>
          ))}
        </div>

        {weeks.map((days, wi) => (
          <div
            key={wi}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              borderBottom: wi < weeks.length - 1 ? `1px solid ${COLORS.border}` : "none",
            }}
          >
            {days.map((d) => {
              const key = localDayKey(d);
              const isToday = key === todayKey;
              const isPast = key < todayKey;
              const inMonth = d.getMonth() === monthStart.getMonth();
              const dayAppts = apptsByDay[key] || [];
              return (
                <div
                  key={key}
                  style={{
                    minHeight: 74,
                    minWidth: 0,
                    overflow: "hidden",
                    borderRight: `1px solid ${COLORS.border}`,
                    padding: "4px 3px",
                    boxSizing: "border-box",
                    background: isPast ? "#F0EEE8" : "transparent",
                    opacity: inMonth ? 1 : 0.4,
                    outline: isToday ? `2px solid ${COLORS.accent}` : "none",
                    outlineOffset: -2,
                  }}
                >
                  <div
                    style={{
                      fontFamily: FONT_UTIL,
                      fontSize: 11,
                      fontWeight: isToday ? 800 : 500,
                      color: isPast ? COLORS.muted : isToday ? COLORS.accent : COLORS.ink,
                      marginBottom: 2,
                    }}
                  >
                    {d.getDate()}
                  </div>
                  {dayAppts.slice(0, MAX_VISIBLE).map(({ lead, date }) => (
                    <button
                      key={lead.id}
                      onClick={() => onOpenLead(lead.id)}
                      title={`${lead.name} · ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`}
                      style={{
                        display: "block",
                        width: "100%",
                        textAlign: "left",
                        background: isPast ? "#E3E0D8" : "rgba(214,158,46,0.18)",
                        border: "none",
                        borderRadius: 4,
                        padding: "1px 3px",
                        marginBottom: 2,
                        fontFamily: FONT_UTIL,
                        fontSize: 9.5,
                        color: isPast ? COLORS.muted : "#8A5A00",
                        cursor: "pointer",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} {lead.name}
                    </button>
                  ))}
                  {dayAppts.length > MAX_VISIBLE && (
                    <div style={{ fontFamily: FONT_UTIL, fontSize: 9.5, color: COLORS.muted }}>
                      +{dayAppts.length - MAX_VISIBLE} more
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

const CAL_DRAWER_HANDLE_W = 40;
const CAL_DRAWER_WIDTH_VW = 88;

// quick-access peek at the Job Calendar while working the Won stage: a tab
// pinned to the right edge that drags (or taps) open into a panel covering
// most of the screen, so scheduling a run of won jobs doesn't mean leaving
// the board to check the calendar and coming back. Closed-position math is
// done in CSS (calc(88vw - handle width)) rather than measured off the DOM
// so it holds up across a resize without a layout-effect recompute; drag
// deltas are converted through window.innerWidth instead, which only needs
// to be current at the instant of the gesture.
function CalendarSlideOver({ leads, allMetrics, role, warrantyRequests, onOpenLead, onOpenWarranty }) {
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [liveTranslate, setLiveTranslate] = useState(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);

  // opening/closing on pointerup changes what's rendered under the finger
  // right before the browser's own compatibility "click" event fires for
  // that same touch — without this, that ghost click hits whatever tile or
  // lead card is now sitting where the finger lifted, "randomly" navigating
  // there. Swallowing exactly one click, in the capture phase so it never
  // reaches any element's own handler, kills it before it can do that.
  useEffect(() => {
    const swallow = (e) => {
      if (!suppressClickRef.current) return;
      suppressClickRef.current = false;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener("click", swallow, true);
    return () => document.removeEventListener("click", swallow, true);
  }, []);

  const closedTranslate = () => window.innerWidth * (CAL_DRAWER_WIDTH_VW / 100) - CAL_DRAWER_HANDLE_W;

  const handlePointerDown = (e) => {
    // stops touch browsers generating their own compatibility mousedown/
    // mouseup/click for this gesture at all — the spec-sanctioned way to
    // avoid the ghost-click-lands-on-whatever's-now-there bug (belt and
    // suspenders alongside the document-level swallow above, since not
    // every engine honors this the same way)
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startTranslate: open ? 0 : closedTranslate(), moved: 0 };
    setDragging(true);
  };
  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    const delta = e.clientX - dragRef.current.startX;
    dragRef.current.moved = Math.max(dragRef.current.moved, Math.abs(delta));
    const max = closedTranslate();
    setLiveTranslate(Math.min(max, Math.max(0, dragRef.current.startTranslate + delta)));
  };
  const handlePointerUp = () => {
    if (!dragRef.current) return;
    const { moved, startTranslate } = dragRef.current;
    suppressClickRef.current = true;
    setTimeout(() => {
      suppressClickRef.current = false;
    }, 500);
    if (moved < 6) {
      // treat as a tap rather than a drag
      setOpen((o) => !o);
    } else {
      const current = liveTranslate ?? startTranslate;
      setOpen(current < closedTranslate() / 2);
    }
    dragRef.current = null;
    setDragging(false);
    setLiveTranslate(null);
  };

  const translate =
    dragging && liveTranslate != null ? `translateX(${liveTranslate}px)` : `translateX(${open ? 0 : "calc(" + CAL_DRAWER_WIDTH_VW + "vw - " + CAL_DRAWER_HANDLE_W + "px)"})`;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        bottom: 0,
        right: 0,
        width: `${CAL_DRAWER_WIDTH_VW}vw`,
        display: "flex",
        zIndex: 35,
        transform: translate,
        transition: dragging ? "none" : "transform 280ms cubic-bezier(0.2, 0.8, 0.2, 1)",
        boxShadow: "-6px 0 24px rgba(36,41,38,0.28)",
      }}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="button"
        aria-label={open ? "Close job calendar" : "Open job calendar"}
        style={{
          width: CAL_DRAWER_HANDLE_W,
          flexShrink: 0,
          background: COLORS.accent,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          cursor: dragging ? "grabbing" : "grab",
          touchAction: "none",
          borderRadius: "14px 0 0 14px",
          userSelect: "none",
        }}
      >
        {open ? <ChevronRight size={16} color={COLORS.surface} /> : <ChevronLeft size={16} color={COLORS.surface} />}
        <Calendar size={16} color={COLORS.surface} />
        <span
          style={{
            writingMode: "vertical-rl",
            transform: "rotate(180deg)",
            fontFamily: FONT_UTIL,
            fontWeight: 700,
            fontSize: 12,
            color: COLORS.surface,
            letterSpacing: 0.5,
          }}
        >
          Calendar
        </span>
      </div>
      <div style={{ flex: 1, minWidth: 0, background: COLORS.bg, overflowY: "auto" }}>
        <CalendarView
          leads={leads}
          allMetrics={allMetrics}
          role={role}
          warrantyRequests={warrantyRequests}
          onOpenLead={(id) => {
            setOpen(false);
            onOpenLead(id);
          }}
          onOpenWarranty={() => {
            setOpen(false);
            onOpenWarranty();
          }}
        />
      </div>
    </div>
  );
}

// small pill switch used for the popup on/off toggles below
function ToggleSwitch({ on, onChange, label }) {
  return (
    <button
      onClick={() => onChange(!on)}
      aria-pressed={on}
      aria-label={label}
      style={{
        width: 42,
        height: 24,
        borderRadius: 12,
        border: "none",
        background: on ? COLORS.accent : "#D8D2C2",
        position: "relative",
        cursor: "pointer",
        flexShrink: 0,
        padding: 0,
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 3,
          left: on ? 21 : 3,
          width: 18,
          height: 18,
          borderRadius: 9,
          background: "#fff",
          transition: "left 0.15s ease",
          boxShadow: "0 1px 2px rgba(0,0,0,0.25)",
        }}
      />
    </button>
  );
}

const POPUP_TOGGLES = [
  {
    key: "popupPushEnabled",
    label: "Enable notifications prompt",
    description: "Asks a device to turn on push notifications, once ever per device.",
  },
  {
    key: "popupGoalEnabled",
    label: "Monthly income goal prompt",
    description: "Asks the owner to set a take-home goal at the start of each month.",
  },
  {
    key: "popupWarrantyEnabled",
    label: "Open warranty requests alert",
    description: "Reminds anyone who opens the app about unresolved warranty requests.",
  },
  {
    key: "popupMissingInfoEnabled",
    label: "Missing customer info alert",
    description: "Reminds the owner about leads missing a phone, email, or address.",
  },
  {
    key: "popupMapsEnabled",
    label: "Directions app prompt",
    description: "Asks a device whether to open turn-by-turn directions in Apple or Google Maps, once ever per device.",
  },
];

function formatBytes(n) {
  if (!n) return "0 MB";
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(n / 1024 ** 2))} MB`;
}

// Settings → Google Drive: photos and videos move off the app's small disk
// into the owner's Drive (see server/src/mediaStore.js)
function DriveSection({ driveResult }) {
  const [status, setStatus] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const load = useCallback(() => {
    api
      .driveStatus()
      .then(setStatus)
      .catch((e) => setErr(e.message || "Couldn't load Google Drive status"));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const syncNow = async () => {
    setBusy(true);
    try {
      await api.driveSync();
      setTimeout(load, 4000);
    } finally {
      setTimeout(() => setBusy(false), 4000);
    }
  };

  const doDisconnect = async () => {
    setBusy(true);
    try {
      await api.driveDisconnect();
      setConfirmDisconnect(false);
      load();
    } catch (e) {
      setErr(e.message || "Couldn't disconnect");
    } finally {
      setBusy(false);
    }
  };

  const small = { fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted };
  return (
    <div style={{ marginTop: 20, paddingTop: 20, borderTop: `1px solid ${COLORS.border}` }}>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink, marginBottom: 4 }}>
        Google Drive photo storage
      </div>
      <div style={{ ...small, marginBottom: 10 }}>
        Job photos, videos and warranty photos are moved to a "Lead Hammer Photos" folder in Google Drive a minute or
        so after they're uploaded, so the app's own storage doesn't fill up. They still show in the app like before.
      </div>

      {driveResult === "connected" && (
        <div style={{ ...small, color: COLORS.accent, marginBottom: 8 }}>Google Drive connected.</div>
      )}
      {driveResult && driveResult !== "connected" && (
        <div style={{ ...small, color: COLORS.rust, marginBottom: 8 }}>
          Google Drive didn't connect ({driveResult}). Try again.
        </div>
      )}
      {err && <div style={{ ...small, color: COLORS.rust, marginBottom: 8 }}>{err}</div>}

      {!status ? (
        !err && <div style={small}>Loading…</div>
      ) : !status.configured ? (
        <div style={small}>
          Not set up on the server yet: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Render, with this as the
          authorized redirect URI:
          <input
            readOnly
            value={status.redirectUri}
            style={{ ...modalInput, fontSize: 12, marginTop: 6 }}
            onClick={(e) => e.target.select()}
          />
        </div>
      ) : !status.connected ? (
        <a
          href="/api/drive/connect"
          style={{ ...addBtn, width: "100%", justifyContent: "center", textDecoration: "none", boxSizing: "border-box" }}
        >
          Connect Google Drive
        </a>
      ) : (
        <>
          <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: COLORS.ink, marginBottom: 4 }}>
            Connected{status.account ? ` as ${status.account}` : ""}
          </div>
          <div style={small}>
            {status.onDrive} file{status.onDrive === 1 ? "" : "s"} in Drive ({formatBytes(status.onDriveBytes)})
            {status.waiting ? ` · ${status.waiting} still on the app waiting to move` : " · nothing waiting"}
          </div>
          {status.lastError && (
            <div style={{ ...small, color: COLORS.rust, marginTop: 6 }}>Last problem: {status.lastError}</div>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button
              onClick={syncNow}
              disabled={busy}
              style={{ ...addBtn, flex: 1, justifyContent: "center", opacity: busy ? 0.6 : 1 }}
            >
              {busy ? "Moving…" : "Move now"}
            </button>
            <button
              onClick={() => setConfirmDisconnect(true)}
              disabled={busy}
              style={{ ...roleOption, flex: 1, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
            >
              <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Disconnect</span>
            </button>
          </div>
          {confirmDisconnect && (
            <div style={{ ...small, marginTop: 10 }}>
              Photos already moved to Drive won't show in the app until you reconnect the same Google account (they
              stay safe in Drive).{" "}
              <button
                onClick={doDisconnect}
                style={{ background: "none", border: "none", color: COLORS.rust, fontWeight: 700, cursor: "pointer", padding: 0 }}
              >
                Disconnect anyway
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function SettingsModal({ settings, onSave, onClose, onOpenBackups, driveResult }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [draft, setDraft] = useState(String(settings.overheadPercent));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [popupErr, setPopupErr] = useState("");
  const [togglingKey, setTogglingKey] = useState(null);

  const togglePopup = async (key, value) => {
    setTogglingKey(key);
    setPopupErr("");
    try {
      await onSave({ [key]: value });
    } catch (e) {
      setPopupErr(e.message || "Couldn't save that");
    } finally {
      setTogglingKey(null);
    }
  };

  const feedUrl = settings.calendarFeedToken
    ? `${window.location.protocol}//${window.location.host}/api/calendar/feed/${settings.calendarFeedToken}.ics`
    : "";
  const webcalUrl = feedUrl.replace(/^https?:\/\//, "webcal://");

  const copyFeedLink = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // clipboard API can be unavailable (e.g. non-HTTPS) — the link is
      // still selectable/copyable by hand from the input below
    }
  };

  const submit = async () => {
    const n = parseFloat(draft);
    if (isNaN(n) || n < 0) {
      setErr("Enter a non-negative number");
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await onSave({ overheadPercent: n });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      setErr(e.message || "Couldn't save settings");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>Settings</div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
          Used to calculate overhead cost on a job's final report, as a percentage of that job's revenue.
        </div>

        <label style={modalLabel}>Overhead (% of revenue)</label>
        <input
          type="number"
          inputMode="decimal"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          style={modalInput}
          placeholder="13"
        />
        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8 }}>{err}</div>}
        {saved && (
          <div style={{ color: COLORS.accent, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8 }}>Saved.</div>
        )}
        <button
          onClick={submit}
          disabled={busy}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 12, opacity: busy ? 0.6 : 1 }}
        >
          Save
        </button>

        {feedUrl && (
          <div style={{ marginTop: 20, paddingTop: 20, borderTop: `1px solid ${COLORS.border}` }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink, marginBottom: 4 }}>
              Sales appointments calendar
            </div>
            <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 10 }}>
              Subscribe once from your iPhone or Mac (Settings/Calendar → Add Account → Other → Add Subscribed
              Calendar) and every appointment set in the app shows up automatically with the customer's name and
              address (tap the address for directions). Changing or clearing an appointment updates it there too —
              Apple Calendar picks up changes on its next refresh (on a Mac, set Auto-refresh to every 5 or 15
              minutes in the calendar's Get Info).
            </div>
            <a
              href={webcalUrl}
              style={{
                ...addBtn,
                width: "100%",
                justifyContent: "center",
                textDecoration: "none",
                boxSizing: "border-box",
              }}
            >
              Subscribe in Apple Calendar
            </a>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <input readOnly value={feedUrl} style={{ ...modalInput, flex: 1, fontSize: 12 }} onClick={(e) => e.target.select()} />
              <button
                onClick={copyFeedLink}
                style={{ ...iconBtn, background: COLORS.accent, flexShrink: 0 }}
                aria-label="Copy calendar link"
              >
                <Check size={18} color="#fff" />
              </button>
            </div>
            {linkCopied && (
              <div style={{ color: COLORS.accent, fontFamily: FONT_BODY, fontSize: 12.5, marginTop: 6 }}>
                Link copied.
              </div>
            )}
          </div>
        )}

        <div style={{ marginTop: 20, paddingTop: 20, borderTop: `1px solid ${COLORS.border}` }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink, marginBottom: 2 }}>
            Popups
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 4 }}>
            Turn off any of these auto-popups. Applies to everyone using the app.
          </div>
          {POPUP_TOGGLES.map(({ key, label, description }) => (
            <div
              key={key}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 0",
                borderBottom: `1px solid ${COLORS.border}`,
                opacity: togglingKey === key ? 0.6 : 1,
              }}
            >
              <div>
                <div style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>{label}</div>
                <div style={{ fontFamily: FONT_BODY, fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                  {description}
                </div>
              </div>
              <ToggleSwitch
                on={settings[key] !== false}
                onChange={(next) => togglePopup(key, next)}
                label={label}
              />
            </div>
          ))}
          {popupErr && (
            <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8 }}>{popupErr}</div>
          )}
        </div>

        <DriveSection driveResult={driveResult} />

        <button
          onClick={onOpenBackups}
          style={{
            ...roleOption,
            marginTop: 20,
            justifyContent: "center",
            borderColor: COLORS.border,
            cursor: "pointer",
          }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>
            Manage backups
          </span>
        </button>
      </div>
    </div>
  );
}

function BackupsModal({ onClose, onRestored }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [backups, setBackups] = useState(null);
  const [loadErr, setLoadErr] = useState("");
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api
      .listBackups()
      .then((data) => setBackups(data.backups))
      .catch((e) => setLoadErr(e.message || "Couldn't load backups"));
  }, []);

  const grouped = useMemo(() => {
    const map = {};
    for (const b of backups || []) {
      (map[b.tier] = map[b.tier] || []).push(b);
    }
    return map;
  }, [backups]);

  const doRestore = async () => {
    if (!confirmTarget) return;
    setBusy(true);
    setErr("");
    try {
      await api.restoreBackup(confirmTarget.filename);
      onRestored();
    } catch (e) {
      setErr(e.message || "Restore failed");
      setBusy(false);
    }
  };

  if (confirmTarget) {
    return (
      <div style={modalOverlay} onClick={busy ? undefined : () => setConfirmTarget(null)}>
        <div style={modalCard} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
              Restore this backup?
            </div>
            {!busy && (
              <button onClick={() => setConfirmTarget(null)} style={iconBtnGhost} aria-label="Cancel">
                <X size={18} color={COLORS.muted} />
              </button>
            )}
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: COLORS.ink, marginBottom: 12 }}>
            This replaces <strong>all current leads</strong> — names, stages, revenue, reports, everything — with
            the snapshot from <strong>{fmtBackupDate(confirmTarget.takenAt)}</strong> (
            {fmtRelativeTime(confirmTarget.takenAt)})
            {confirmTarget.leadCount != null ? `, ${confirmTarget.leadCount} leads` : ""}.
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
            Your current data is safety-backed-up first, so this can be undone by restoring again afterward.
          </div>
          {err && (
            <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginBottom: 12 }}>{err}</div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => setConfirmTarget(null)}
              disabled={busy}
              style={{ ...roleOption, flex: 1, justifyContent: "center", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
            >
              <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
            </button>
            <button
              onClick={doRestore}
              disabled={busy}
              style={{ ...addBtn, flex: 1, justifyContent: "center", background: COLORS.rust, opacity: busy ? 0.6 : 1 }}
            >
              {busy ? "Restoring…" : "Yes, restore"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>Backups</div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
          Snapshots of your leads, taken automatically. Restoring replaces all current leads with the chosen
          snapshot.
        </div>

        {loadErr && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13 }}>{loadErr}</div>}
        {!loadErr && backups === null && (
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>Loading…</div>
        )}
        {!loadErr && backups && backups.length === 0 && (
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
            No backups yet — the first one is taken within a few minutes of the app starting.
          </div>
        )}

        {BACKUP_TIERS.map(
          (tier) =>
            grouped[tier.key] &&
            grouped[tier.key].length > 0 && (
              <div key={tier.key} style={{ marginBottom: 16 }}>
                <div style={reportSectionLabel}>{tier.label}</div>
                {grouped[tier.key].map((b) => (
                  <div key={b.filename} style={backupRow}>
                    <div>
                      <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: COLORS.ink, fontWeight: 600 }}>
                        {fmtRelativeTime(b.takenAt)}
                      </div>
                      <div style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted }}>
                        {fmtBackupDate(b.takenAt)}
                        {b.leadCount != null ? ` · ${b.leadCount} leads` : ""}
                      </div>
                    </div>
                    <button onClick={() => setConfirmTarget(b)} style={backupRestoreBtn}>
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )
        )}
      </div>
    </div>
  );
}

const WARRANTY_STAGES = [
  { key: "reported", label: "Reported", actionLabel: "Schedule", color: COLORS.rust },
  { key: "scheduled", label: "Scheduled", actionLabel: "Mark resolved", color: COLORS.amber },
  { key: "resolved", label: "Resolved", actionLabel: null, color: COLORS.accent },
];

function WarrantyView({
  requests,
  editable,
  canMove,
  onMove,
  onEditField,
  onDelete,
  onAdd,
  onUploadPhotos,
  onDeletePhoto,
  onBack,
  focus,
  contacts,
  mapsPreference,
}) {
  const [activeStage, setActiveStage] = useState("reported");
  const [showAdd, setShowAdd] = useState(false);

  // jumping here from a tap on a scheduled repair's calendar bar lands on
  // the Scheduled tab instead of the default Reported one — otherwise the
  // request that was just tapped is nowhere in sight. token changes on every
  // tap so this re-syncs even if the view was already mounted on some other tab.
  useEffect(() => {
    if (focus?.stage) setActiveStage(focus.stage);
  }, [focus?.token]);

  const counts = useMemo(() => {
    const c = { reported: 0, scheduled: 0, resolved: 0 };
    requests.forEach((w) => {
      c[w.stage] = (c[w.stage] || 0) + 1;
    });
    return c;
  }, [requests]);

  const visible = useMemo(() => {
    if (activeStage === "all") {
      return [...requests].sort((a, b) =>
        lastNameOf(a.name).localeCompare(lastNameOf(b.name), undefined, { sensitivity: "base" })
      );
    }
    return requests
      .filter((w) => w.stage === activeStage)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [requests, activeStage]);

  return (
    <>
      <div style={{ padding: "14px 16px 0" }}>
        <div
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 4 }}
        >
          <button
            onClick={onBack}
            style={{ display: "flex", alignItems: "center", gap: 6, background: "transparent", border: "none", padding: 0, cursor: "pointer" }}
            aria-label="Back to dashboard"
          >
            <ChevronLeft size={20} color={COLORS.ink} />
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 18, color: COLORS.ink }}>
              Warranty requests
            </span>
          </button>
          {editable && (
            <button
              onClick={() => setShowAdd(true)}
              style={{ ...addBtn, background: COLORS.rust }}
              aria-label="Add warranty request"
            >
              <Plus size={16} strokeWidth={2.5} />
              New request
            </button>
          )}
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 10 }}>
          Track a warranty issue from reported to resolved.
        </div>
      </div>

      <div style={tabsRow}>
        {WARRANTY_STAGES.map((s) => {
          const active = s.key === activeStage;
          return (
            <button
              key={s.key}
              onClick={() => setActiveStage(s.key)}
              style={{
                ...tabBtn,
                background: active ? s.color : "transparent",
                color: active ? "#fff" : COLORS.ink,
                borderColor: s.color,
              }}
            >
              {s.label}
              <span
                style={{ ...countPill, background: active ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.06)" }}
              >
                {counts[s.key] || 0}
              </span>
            </button>
          );
        })}
        <button
          onClick={() => setActiveStage("all")}
          style={{
            ...tabBtn,
            background: activeStage === "all" ? COLORS.accent : "transparent",
            color: activeStage === "all" ? "#fff" : COLORS.ink,
            borderColor: COLORS.accent,
          }}
        >
          All (A–Z)
          <span style={{ ...countPill, background: activeStage === "all" ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.06)" }}>
            {requests.length}
          </span>
        </button>
      </div>

      <main style={cardsWrap}>
        {visible.length === 0 && (
          <div style={emptyState}>
            <div
              style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 15, marginBottom: 4 }}
            >
              Nothing here
            </div>
            <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>
              {activeStage === "all"
                ? "Requests you log will show up here, alphabetically by last name."
                : activeStage === "reported"
                ? "Tap “New request” to log a warranty issue."
                : "Requests land here as they move through the process."}
            </div>
          </div>
        )}
        {visible.map((w) => (
          <WarrantyTicket
            key={w.id}
            request={w}
            editable={editable}
            canMove={canMove}
            onMove={onMove}
            onEditField={onEditField}
            onDelete={onDelete}
            onUploadPhotos={onUploadPhotos}
            onDeletePhoto={onDeletePhoto}
            mapsPreference={mapsPreference}
          />
        ))}
      </main>

      {showAdd && (
        <AddWarrantyModal
          onAdd={async (payload) => {
            await onAdd(payload);
            setShowAdd(false);
            setActiveStage("reported");
          }}
          onClose={() => setShowAdd(false)}
          contacts={contacts}
        />
      )}
    </>
  );
}

function WarrantyTicket({ request, editable, canMove, onMove, onEditField, onDelete, onUploadPhotos, onDeletePhoto, mapsPreference }) {
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(request.name);
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState(request.phone || "");
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState(request.email || "");
  const [editingAddress, setEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState(request.address || "");
  const [editingIssue, setEditingIssue] = useState(false);
  const [issueDraft, setIssueDraft] = useState(request.issue || "");
  const [confirmDel, setConfirmDel] = useState(false);
  const [showResolveModal, setShowResolveModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);

  const stageIdx = WARRANTY_STAGES.findIndex((s) => s.key === request.stage);
  const stage = WARRANTY_STAGES[stageIdx];
  const nextStage = WARRANTY_STAGES[stageIdx + 1];

  const saveName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed) onEditField(request.id, "name", trimmed);
    else setNameDraft(request.name);
    setEditingName(false);
  };
  const savePhone = () => {
    onEditField(request.id, "phone", phoneDraft.trim());
    setEditingPhone(false);
  };
  const saveEmail = () => {
    onEditField(request.id, "email", emailDraft.trim());
    setEditingEmail(false);
  };
  const saveAddress = () => {
    onEditField(request.id, "address", addressDraft.trim());
    setEditingAddress(false);
  };
  const saveIssue = () => {
    onEditField(request.id, "issue", issueDraft.trim());
    setEditingIssue(false);
  };

  return (
    <div style={ticket}>
      <div style={{ ...ticketStub, background: stage?.color || COLORS.rust }} />
      <div style={{ flex: 1, padding: "16px 18px 16px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          {!editingName ? (
            <div
              onClick={
                editable
                  ? () => {
                      setNameDraft(request.name);
                      setEditingName(true);
                    }
                  : undefined
              }
              style={{
                fontFamily: FONT_DISPLAY,
                fontWeight: 700,
                fontSize: 16,
                color: COLORS.ink,
                cursor: editable ? "pointer" : "default",
                flex: 1,
                minWidth: 0,
              }}
            >
              {request.name}
            </div>
          ) : (
            <div style={{ display: "flex", gap: 6, flex: 1 }}>
              <input
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveName()}
                style={{ ...inlineInput, flex: 1 }}
              />
              <button onClick={saveName} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save name">
                <Check size={18} color="#fff" />
              </button>
              <button
                onClick={() => setEditingName(false)}
                style={{ ...iconBtn, background: "#B8B0A0" }}
                aria-label="Cancel name edit"
              >
                <X size={18} color="#fff" />
              </button>
            </div>
          )}
          {editable && !confirmDel && (
            <button onClick={() => setConfirmDel(true)} style={iconBtnGhost} aria-label="Delete request">
              <Trash2 size={16} color={COLORS.muted} />
            </button>
          )}
        </div>

        {confirmDel && (
          <div style={{ marginTop: 8, display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.rust }}>Delete this request?</span>
            <button
              onClick={() => onDelete(request.id)}
              style={{ ...iconBtn, background: COLORS.rust }}
              aria-label="Confirm delete"
            >
              <Check size={16} color="#fff" />
            </button>
            <button
              onClick={() => setConfirmDel(false)}
              style={{ ...iconBtn, background: "#B8B0A0" }}
              aria-label="Cancel delete"
            >
              <X size={16} color="#fff" />
            </button>
          </div>
        )}

        {/* phone */}
        <div
          onClick={!editingPhone && editable ? () => { setPhoneDraft(request.phone || ""); setEditingPhone(true); } : undefined}
          style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 6, cursor: !editingPhone && editable ? "pointer" : "default" }}
        >
          {!editingPhone ? (
            request.phone ? (
              <a href={`tel:${request.phone}`} onClick={(e) => e.stopPropagation()} style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: COLORS.accent, fontWeight: 600, textDecoration: "none" }}>
                {request.phone}
              </a>
            ) : (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: "#B8B0A0" }}>No phone set</span>
            )
          ) : (
            <>
              <input
                autoFocus
                type="tel"
                value={phoneDraft}
                onChange={(e) => setPhoneDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && savePhone()}
                placeholder="e.g. (801) 555-0100"
                style={{ ...inlineInput, flex: 1 }}
              />
              <button onClick={savePhone} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save phone">
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingPhone(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel phone edit">
                <X size={18} color="#fff" />
              </button>
            </>
          )}
        </div>

        {/* email */}
        <div
          onClick={!editingEmail && editable ? () => { setEmailDraft(request.email || ""); setEditingEmail(true); } : undefined}
          style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6, cursor: !editingEmail && editable ? "pointer" : "default" }}
        >
          {!editingEmail ? (
            request.email ? (
              <a href={`mailto:${request.email}`} onClick={(e) => e.stopPropagation()} style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: COLORS.accent, fontWeight: 600, textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 220 }}>
                {request.email}
              </a>
            ) : (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: "#B8B0A0" }}>No email set</span>
            )
          ) : (
            <>
              <input
                autoFocus
                type="email"
                value={emailDraft}
                onChange={(e) => setEmailDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveEmail()}
                placeholder="e.g. name@example.com"
                style={{ ...inlineInput, flex: 1 }}
              />
              <button onClick={saveEmail} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save email">
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingEmail(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel email edit">
                <X size={18} color="#fff" />
              </button>
            </>
          )}
        </div>

        {/* address */}
        <div
          onClick={!editingAddress && editable ? () => { setAddressDraft(request.address || ""); setEditingAddress(true); } : undefined}
          style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 6, cursor: !editingAddress && editable ? "pointer" : "default" }}
        >
          {!editingAddress ? (
            request.address ? (
              <a
                href={mapsHref(request.address, mapsPreference)}
                onClick={(e) => e.stopPropagation()}
                style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: COLORS.accent, fontWeight: 600, textDecoration: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 260 }}
              >
                {request.address}
              </a>
            ) : (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: "#B8B0A0" }}>No address set</span>
            )
          ) : (
            <>
              <input
                autoFocus
                value={addressDraft}
                onChange={(e) => setAddressDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveAddress()}
                placeholder="e.g. 123 Main St, Provo, UT"
                style={{ ...inlineInput, flex: 1 }}
              />
              <button onClick={saveAddress} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save address">
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingAddress(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel address edit">
                <X size={18} color="#fff" />
              </button>
            </>
          )}
        </div>

        {/* issue */}
        <div
          onClick={!editingIssue && editable ? () => { setIssueDraft(request.issue || ""); setEditingIssue(true); } : undefined}
          style={{ marginTop: 10, cursor: !editingIssue && editable ? "pointer" : "default" }}
        >
          {!editingIssue ? (
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: request.issue ? COLORS.ink : "#B8B0A0" }}>
              {request.issue || "No issue description — tap to add"}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <textarea
                autoFocus
                value={issueDraft}
                onChange={(e) => setIssueDraft(e.target.value)}
                placeholder="What's the issue?"
                style={{ ...modalTextarea, minHeight: 54 }}
              />
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={saveIssue} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save issue">
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingIssue(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel issue edit">
                  <X size={18} color="#fff" />
                </button>
              </div>
            </div>
          )}
        </div>

        <WarrantyPhotos
          request={request}
          editable={editable}
          canMove={canMove}
          onUpload={onUploadPhotos}
          onDeletePhoto={onDeletePhoto}
        />

        <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478", marginTop: 10 }}>
          Reported {fmtDateOnly(request.createdAt)}
        </div>

        {canMove && (
          <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>
            {stageIdx > 0 && (
              <button
                onClick={() => onMove(request.id, WARRANTY_STAGES[stageIdx - 1].key, true)}
                style={{ ...actionBtn, background: "transparent", color: COLORS.muted, border: `1px solid ${COLORS.border}` }}
              >
                <ChevronLeft size={14} color={COLORS.muted} />
                Move back
              </button>
            )}
            {nextStage && (
              <button
                onClick={() =>
                  nextStage.key === "resolved"
                    ? setShowResolveModal(true)
                    : nextStage.key === "scheduled"
                    ? setShowScheduleModal(true)
                    : onMove(request.id, nextStage.key)
                }
                style={{ ...actionBtn, background: "transparent", color: nextStage.color, border: `1px solid ${nextStage.color}` }}
              >
                {stage.actionLabel}
                <ArrowRight size={14} color={nextStage.color} />
              </button>
            )}
          </div>
        )}
      </div>

      {showResolveModal && (
        <ResolvePhotoModal
          request={request}
          onUploadPhotos={onUploadPhotos}
          onConfirm={async () => {
            await onMove(request.id, "resolved");
            setShowResolveModal(false);
          }}
          onCancel={() => setShowResolveModal(false)}
        />
      )}
      {showScheduleModal && (
        <WarrantyScheduleModal
          onConfirm={(date) => {
            onMove(request.id, "scheduled", undefined, date);
            setShowScheduleModal(false);
          }}
          onCancel={() => setShowScheduleModal(false)}
        />
      )}
    </div>
  );
}

// asks which day the repair is actually scheduled for, rather than silently
// stamping "right now" — that date is what puts it on the Job Calendar, so a
// vague "sometime" schedule wouldn't show up anywhere useful there
function WarrantyScheduleModal({ onConfirm, onCancel }) {
  useModalBackClose(onCancel);
  const [date, setDate] = useState(toDateInputValue(new Date()));

  return (
    <div style={modalOverlay} onClick={onCancel}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink, marginBottom: 8 }}>
          When's this scheduled?
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
          This shows up on the Job Calendar so it's easy to see alongside everything else on the schedule.
        </div>
        <label style={modalLabel}>Scheduled date</label>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={modalInput} />
        <button
          onClick={() => onConfirm(date)}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 14 }}
        >
          Confirm
        </button>
        <button
          onClick={onCancel}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
        </button>
      </div>
    </div>
  );
}

function ResolvePhotoModal({ request, onUploadPhotos, onConfirm, onCancel }) {
  useModalBackClose(onCancel);
  useEdgeSwipeHistoryNav();
  const inputRef = useRef(null);
  const { upload, start, onProgress, stop } = useUploadProgress();
  const busy = !!upload;
  const [confirming, setConfirming] = useState(false);
  const [err, setErr] = useState("");

  const afterPhotos = (request.photos || []).filter((p) => p.type === "after");

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setErr("");
    start();
    try {
      await onUploadPhotos(request.id, files, "after", onProgress);
    } catch (uploadErr) {
      setErr(uploadErr.message || "Couldn't upload that photo");
    } finally {
      stop();
    }
  };

  const confirm = async () => {
    setConfirming(true);
    await onConfirm();
  };

  return (
    <div style={modalOverlay} onClick={onCancel}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink, marginBottom: 8 }}>
          Add a photo of the finished repair
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
          At least one after-repair photo is required before this request can be marked resolved.
        </div>

        {afterPhotos.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
            {afterPhotos.map((p) => (
              <img
                key={p.id}
                src={p.url}
                alt="After-repair photo"
                style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 6, border: `1px solid ${COLORS.border}` }}
              />
            ))}
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFiles}
          style={{ display: "none" }}
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          style={{
            ...addBtn,
            background: "transparent",
            color: COLORS.accent,
            border: `1px solid ${COLORS.accent}`,
            width: "100%",
            justifyContent: "center",
            opacity: busy ? 0.6 : 1,
          }}
        >
          <Camera size={16} color={COLORS.accent} />
          {busy ? "Uploading…" : afterPhotos.length > 0 ? "Add another photo" : "Take or choose a photo"}
        </button>
        {busy && <UploadProgressBar upload={upload} />}

        {err && <div style={{ marginTop: 10, fontFamily: FONT_BODY, fontSize: 13, color: COLORS.rust }}>{err}</div>}

        <button
          onClick={confirm}
          disabled={afterPhotos.length === 0 || busy || confirming}
          style={{
            ...addBtn,
            width: "100%",
            justifyContent: "center",
            marginTop: 14,
            opacity: afterPhotos.length === 0 || busy || confirming ? 0.5 : 1,
          }}
        >
          {confirming ? "Marking resolved…" : "Mark resolved"}
        </button>
        <button
          onClick={onCancel}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
        </button>
      </div>
    </div>
  );
}

// read-only preview thumbnails — tapping any of them opens the full gallery
// page (grid + select/trash/share); there's deliberately no delete
// affordance here or in the single-photo viewer, only in the gallery's
// Select Photos mode
function WarrantyPhotoGrid({ photos, onOpenGallery }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {photos.map((p) => (
        <button
          key={p.id}
          onClick={onOpenGallery}
          aria-label="View photos"
          style={{ width: 60, height: 60, flexShrink: 0, padding: 0, border: "none", borderRadius: 6, overflow: "hidden", cursor: "pointer" }}
        >
          <img
            src={p.url}
            alt="Warranty photo"
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", border: `1px solid ${COLORS.border}` }}
          />
        </button>
      ))}
    </div>
  );
}

function WarrantyPhotos({ request, editable, canMove, onUpload, onDeletePhoto }) {
  const inputRef = useRef(null);
  const { upload, start, onProgress, stop } = useUploadProgress();
  const busy = !!upload;
  const [err, setErr] = useState("");
  const [galleryOpen, setGalleryOpen] = useState(false);

  const photos = request.photos || [];
  if (!photos.length && !canMove) return null;

  const afterPhotos = photos.filter((p) => p.type === "after");
  const beforePhotos = photos.filter((p) => p.type !== "after");
  const showSplit = afterPhotos.length > 0 && beforePhotos.length > 0;
  const openGallery = () => setGalleryOpen(true);

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setErr("");
    start();
    try {
      await onUpload(request.id, files, undefined, onProgress);
    } catch (uploadErr) {
      setErr(uploadErr.message || "Couldn't upload those photos");
    } finally {
      stop();
    }
  };

  return (
    <div style={{ marginTop: 10 }}>
      {photos.length > 0 && showSplit && (
        <>
          <div style={photoSectionLabel}>Before</div>
          <WarrantyPhotoGrid photos={beforePhotos} onOpenGallery={openGallery} />
          <div style={{ ...photoSectionLabel, marginTop: 10 }}>After</div>
          <WarrantyPhotoGrid photos={afterPhotos} onOpenGallery={openGallery} />
        </>
      )}
      {photos.length > 0 && !showSplit && <WarrantyPhotoGrid photos={photos} onOpenGallery={openGallery} />}

      {canMove && (
        <div style={{ marginTop: photos.length > 0 ? 8 : 0 }}>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFiles}
            style={{ display: "none" }}
          />
          <button
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            style={{
              ...actionBtn,
              background: "transparent",
              color: COLORS.muted,
              border: `1px solid ${COLORS.border}`,
              opacity: busy ? 0.6 : 1,
            }}
          >
            <Camera size={14} color={COLORS.muted} />
            {busy ? "Uploading…" : "Add photo"}
          </button>
          {busy && <UploadProgressBar upload={upload} />}
          {err && (
            <div style={{ marginTop: 6, fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.rust }}>{err}</div>
          )}
        </div>
      )}

      {galleryOpen && (
        <MediaGalleryPage
          items={photos.map((p) => ({ id: p.id, kind: "image", url: p.url }))}
          editable={editable}
          title="Warranty Photos"
          onClose={() => setGalleryOpen(false)}
          onDeleteMany={async (ids) => {
            for (const id of ids) await onDeletePhoto(request.id, id);
          }}
        />
      )}
    </div>
  );
}

function AddWarrantyModal({ onAdd, onClose, contacts }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [showContactPicker, setShowContactPicker] = useState(false);

  const canSubmit = name.trim().length > 0;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setErr("");
    try {
      await onAdd({ name: name.trim(), phone: phone.trim(), address: address.trim(), issue: issue.trim() });
    } catch (e) {
      setErr(e.message || "Couldn't add that request");
      setBusy(false);
    }
  };

  const pickContact = (c) => {
    setName(c.name);
    if (c.phone) setPhone(c.phone);
    if (c.address) setAddress(c.address);
    setShowContactPicker(false);
  };

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            New warranty request
          </div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, marginBottom: 6 }}>
          <span style={{ ...modalLabel, margin: 0 }}>Customer name</span>
          <button
            type="button"
            onClick={() => setShowContactPicker(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 3,
              background: "transparent",
              border: "none",
              color: COLORS.accent,
              fontFamily: FONT_BODY,
              fontWeight: 600,
              fontSize: 12.5,
              cursor: "pointer",
              padding: 0,
            }}
            aria-label="Add from contacts"
          >
            <Plus size={14} strokeWidth={2.5} />
            Contacts
          </button>
        </div>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Nguyen"
          style={modalInput}
          onKeyDown={(e) => e.key === "Enter" && canSubmit && submit()}
        />
        <label style={modalLabel}>Phone</label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="e.g. (801) 555-0100"
          style={modalInput}
        />
        <label style={modalLabel}>Address</label>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="e.g. 123 Main St, Provo, UT"
          style={modalInput}
        />
        <label style={modalLabel}>What's the issue?</label>
        <textarea
          value={issue}
          onChange={(e) => setIssue(e.target.value)}
          placeholder="e.g. Water stain under the north gutter seam"
          style={modalTextarea}
        />
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginTop: 8, marginBottom: 18 }}>
          Timestamped as reported now.
        </div>
        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginBottom: 10 }}>{err}</div>}
        <button
          onClick={submit}
          disabled={!canSubmit || busy}
          style={{ ...addBtn, background: COLORS.rust, width: "100%", justifyContent: "center", opacity: !canSubmit || busy ? 0.5 : 1 }}
        >
          Add request
        </button>
      </div>
      {showContactPicker && (
        <ContactPickerModal
          contacts={contacts || []}
          onPick={pickContact}
          onClose={() => setShowContactPicker(false)}
        />
      )}
    </div>
  );
}

// owner-only address book — auto-populated as leads come in (see
// contacts.js on the server), so a repeat customer's info is one tap away
// on the next lead instead of retyped from scratch
function ContactsView({ contacts, onDelete }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [contacts, query]);

  return (
    <main style={cardsWrap}>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search contacts…"
        style={modalInput}
      />
      {contacts.length === 0 && (
        <div style={emptyState}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 15, marginBottom: 4 }}>
            No contacts yet
          </div>
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>
            Every lead you add saves its contact info here, so a repeat customer autofills next time.
          </div>
        </div>
      )}
      {contacts.length > 0 && filtered.length === 0 && (
        <div style={emptyState}>
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>No contacts match "{query}".</div>
        </div>
      )}
      {filtered.map((c) => (
        <ContactRow key={c.id} contact={c} onDelete={onDelete} />
      ))}
    </main>
  );
}

function ContactRow({ contact: c, onDelete }) {
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <div style={{ ...ticket, flexDirection: "column", padding: "12px 14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
        <div>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink }}>{c.name}</div>
          {c.leadCount > 0 && (
            <div style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.accent, marginTop: 2 }}>
              {c.leadCount} lead{c.leadCount === 1 ? "" : "s"}
            </div>
          )}
        </div>
        {!confirmDel ? (
          <button onClick={() => setConfirmDel(true)} style={iconBtnGhost} aria-label="Delete contact">
            <Trash2 size={16} color="#9A9184" />
          </button>
        ) : (
          <div style={{ display: "flex", gap: 4 }}>
            <button onClick={() => onDelete(c.id)} style={{ ...iconBtn, background: COLORS.rust }} aria-label="Confirm delete contact">
              <Check size={16} color="#fff" />
            </button>
            <button onClick={() => setConfirmDel(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel delete contact">
              <X size={16} color="#fff" />
            </button>
          </div>
        )}
      </div>
      <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginTop: 4 }}>
        {[c.phone, c.email, c.address].filter(Boolean).join(" · ") || "No contact details on file"}
      </div>
    </div>
  );
}

function ArchiveView({ leads, editable, onOpenReport }) {
  const [granularity, setGranularity] = useState("month"); // 'week' | 'month' | 'year' | 'all'
  const [openKey, setOpenKey] = useState(null);

  const paidLeads = useMemo(() => (leads || []).filter((l) => l.paidAt), [leads]);

  const allSorted = useMemo(
    () =>
      [...paidLeads].sort((a, b) =>
        lastNameOf(a.name).localeCompare(lastNameOf(b.name), undefined, { sensitivity: "base" })
      ),
    [paidLeads]
  );

  // each stage transition is bucketed into whichever period it actually
  // happened in — a lead created in June and won in August shows up as a
  // "new lead" in June's period and a "won" in August's, not lumped into
  // one or the other
  const periods = useMemo(() => {
    const map = new Map();
    const bucket = (dateStr, field, lead) => {
      if (!dateStr) return;
      const info = periodInfo(dateStr, granularity);
      if (!map.has(info.key)) {
        map.set(info.key, {
          ...info,
          newLeads: [],
          bidsSent: [],
          lost: [],
          won: [],
          completed: [],
          paid: [],
        });
      }
      map.get(info.key)[field].push(lead);
    };
    (leads || []).forEach((l) => {
      bucket(l.createdAt, "newLeads", l);
      bucket(l.bidSentAt, "bidsSent", l);
      bucket(l.lostAt, "lost", l);
      bucket(l.wonAt, "won", l);
      bucket(l.completedAt, "completed", l);
      bucket(l.paidAt, "paid", l);
    });
    return Array.from(map.values()).sort((a, b) => b.sortDate - a.sortDate);
  }, [leads, granularity]);

  return (
    <main style={cardsWrap}>
      <div style={{ display: "flex", gap: 8, marginBottom: 4, flexWrap: "wrap" }}>
        {["week", "month", "year", "all"].map((g) => (
          <button
            key={g}
            onClick={() => setGranularity(g)}
            style={{
              ...tabBtn,
              background: granularity === g ? COLORS.accent : "transparent",
              color: granularity === g ? COLORS.surface : COLORS.ink,
              borderColor: COLORS.accent,
            }}
          >
            {g === "all" ? "All (A–Z)" : g[0].toUpperCase() + g.slice(1)}
          </button>
        ))}
      </div>

      {granularity === "all" ? (
        <>
          {allSorted.length === 0 && (
            <div style={emptyState}>
              <div
                style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 15, marginBottom: 4 }}
              >
                Nothing archived yet
              </div>
              <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>
                Paid jobs land here — this view lists every one of them, alphabetically by last name.
              </div>
            </div>
          )}
          {allSorted.length > 0 && (
            <div style={{ ...ticket, flexDirection: "column", padding: 0 }}>
              {allSorted.map((l) => (
                <ArchiveLeadRow key={l.id} lead={l} editable={editable} onOpenReport={onOpenReport} />
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {periods.length === 0 && (
            <div style={emptyState}>
              <div
                style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: COLORS.ink, fontSize: 15, marginBottom: 4 }}
              >
                Nothing here yet
              </div>
              <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13 }}>
                Every new lead, bid, win, loss, completion, and payment lands here so you can look back by week,
                month, or year.
              </div>
            </div>
          )}

          {periods.map((p) => {
            const paidRevenue = p.paid.reduce((s, l) => s + (l.revenue || 0), 0);
            const wonRevenue = p.won.reduce((s, l) => s + (l.revenue || 0), 0);
            const completedRevenue = p.completed.reduce((s, l) => s + (l.revenue || 0), 0);
            const open = openKey === p.key;
            return (
              <div key={p.key} style={{ ...ticket, flexDirection: "column", padding: 0 }}>
                <button
                  onClick={() => setOpenKey(open ? null : p.key)}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    width: "100%",
                    padding: "12px 14px",
                    background: "transparent",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                  }}
                >
                  <div>
                    <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink }}>
                      {p.label}
                    </div>
                    <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: "#8A8478" }}>
                      {p.newLeads.length} new · {p.won.length} won · {p.paid.length} paid · {fmtCurrency(paidRevenue)}
                    </div>
                  </div>
                  {open ? <ChevronUp size={16} color="#9A9184" /> : <ChevronDown size={16} color="#9A9184" />}
                </button>
                {open && (
                  <div style={{ borderTop: "1px solid #E4DFD1", padding: "12px 14px" }}>
                    <div style={metricsGrid}>
                      <div style={metricTile}>
                        <div style={metricLabel}>New leads</div>
                        <div style={metricValue}>{p.newLeads.length}</div>
                      </div>
                      <div style={metricTile}>
                        <div style={metricLabel}>Bids sent</div>
                        <div style={metricValue}>{p.bidsSent.length}</div>
                      </div>
                      <div style={metricTile}>
                        <div style={metricLabel}>Lost</div>
                        <div style={metricValue}>{p.lost.length}</div>
                      </div>
                      <div style={metricTile}>
                        <div style={metricLabel}>Won</div>
                        <div style={metricValue}>{p.won.length}</div>
                        <div style={metricSub}>{fmtCurrency(wonRevenue)}</div>
                      </div>
                      <div style={metricTile}>
                        <div style={metricLabel}>Completed</div>
                        <div style={metricValue}>{p.completed.length}</div>
                        <div style={metricSub}>{fmtCurrency(completedRevenue)}</div>
                      </div>
                      <div style={metricTile}>
                        <div style={metricLabel}>Paid</div>
                        <div style={metricValue}>{p.paid.length}</div>
                        <div style={metricSub}>{fmtCurrency(paidRevenue)}</div>
                      </div>
                    </div>
                  </div>
                )}
                {open && p.paid.length > 0 && (
                  <div style={{ borderTop: "1px solid #E4DFD1" }}>
                    {p.paid
                      .sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt))
                      .map((l) => (
                        <ArchiveLeadRow key={l.id} lead={l} editable={editable} onOpenReport={onOpenReport} />
                      ))}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </main>
  );
}

function ArchiveLeadRow({ lead: l, editable, onOpenReport }) {
  return (
    <div
      style={{
        padding: "10px 14px",
        borderBottom: "1px solid #EDE8DB",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
      }}
    >
      <div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: COLORS.ink, fontWeight: 600 }}>{l.name}</div>
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: "#8A8478" }}>
          {fmtCurrency(l.revenue)} · paid {fmtDate(l.paidAt.slice(0, 10))}
          {sourceLabel(l) ? ` · ${sourceLabel(l)}` : ""}
        </div>
      </div>
      {editable && l.completedAt && (
        <button
          onClick={() => onOpenReport(l)}
          style={{
            ...archiveReportBtn,
            borderColor: l.reportCompletedAt ? COLORS.accent : COLORS.amber,
            color: l.reportCompletedAt ? COLORS.accent : COLORS.amber,
          }}
        >
          Report
        </button>
      )}
    </div>
  );
}

// Keep in sync with REPORT_TAGS in server/src/jobReportTags.js. One-tap,
// no-writing alternative to a "what went well/wrong" essay prompt — still
// builds a pattern over time (which jobs run into weather delays, which get
// underbid) without the friction that was the actual reason reports went
// unfinished.
const REPORT_TAGS = [
  { key: "weather_delay", label: "Weather delay" },
  { key: "material_delay", label: "Material delay" },
  { key: "underbid_labor", label: "Underbid labor" },
  { key: "underbid_materials", label: "Underbid materials" },
  { key: "crew_issue", label: "Crew issue" },
  { key: "customer_issue", label: "Customer issue" },
  { key: "great_crew", label: "Great crew" },
  { key: "ahead_of_schedule", label: "Ahead of schedule" },
  { key: "nothing_notable", label: "Nothing notable" },
];

function FinalReportModal({ lead, settings, allMetrics, editable, onSaveReport, onClose }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [materialDraft, setMaterialDraft] = useState(lead.materialCost != null ? String(lead.materialCost) : "");
  const [laborDraft, setLaborDraft] = useState(lead.laborCost != null ? String(lead.laborCost) : "");
  const [commissionDraft, setCommissionDraft] = useState(lead.commission != null ? String(lead.commission) : "");
  const [tagsDraft, setTagsDraft] = useState(lead.reportTags || []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  const [editingWorkDays, setEditingWorkDays] = useState(false);
  const [workDaysDraft, setWorkDaysDraft] = useState("");

  const toggleTag = (key) =>
    setTagsDraft((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2200);
    return () => clearTimeout(t);
  }, [saved]);

  const revenue = lead.revenue || 0;
  const workDays = resolveWorkDays(lead);
  const expectedWorkDays =
    allMetrics.avgDaysPerThousand != null && revenue > 0 ? allMetrics.avgDaysPerThousand * (revenue / 1000) : null;
  const deltaDays = workDays != null && expectedWorkDays != null ? workDays - expectedWorkDays : null;
  const overheadCost = revenue > 0 ? (revenue * settings.overheadPercent) / 100 : null;

  const materialCostLive = materialDraft === "" ? 0 : parseFloat(materialDraft) || 0;
  const laborCostLive = laborDraft === "" ? 0 : parseFloat(laborDraft) || 0;
  const commissionLive = commissionDraft === "" ? 0 : parseFloat(commissionDraft) || 0;
  const totalCost = materialCostLive + laborCostLive + commissionLive + (overheadCost || 0);
  const profit = revenue - totalCost;
  const profitMargin = revenue > 0 ? (profit / revenue) * 100 : null;

  const draftPatch = () => {
    const material = materialDraft === "" ? null : parseFloat(materialDraft);
    const labor = laborDraft === "" ? null : parseFloat(laborDraft);
    const commission = commissionDraft === "" ? null : parseFloat(commissionDraft);
    return {
      materialCost: material == null || isNaN(material) ? null : material,
      laborCost: labor == null || isNaN(labor) ? null : labor,
      commission: commission == null || isNaN(commission) ? null : commission,
      reportTags: tagsDraft,
    };
  };

  const saveReport = async () => {
    setBusy(true);
    setErr("");
    try {
      await onSaveReport(draftPatch());
      setSaved(true);
    } catch (e) {
      setErr(e.message || "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  const saveWorkDays = async () => {
    const n = parseFloat(workDaysDraft);
    if (isNaN(n) || n <= 0) {
      setEditingWorkDays(false);
      return;
    }
    setBusy(true);
    setErr("");
    try {
      await onSaveReport({ actualWorkDays: n });
      setEditingWorkDays(false);
    } catch (e) {
      setErr(e.message || "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  const toggleComplete = async () => {
    const completing = !lead.reportCompletedAt;
    setBusy(true);
    setErr("");
    try {
      await onSaveReport({ ...draftPatch(), markComplete: completing });
      if (completing) {
        onClose();
      } else {
        setSaved(true);
      }
    } catch (e) {
      setErr(e.message || "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            Final report
          </div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: COLORS.muted, marginBottom: 16 }}>
          {lead.name}
          {lead.job ? ` — ${lead.job}` : ""}
        </div>

        <div style={reportSectionLabel}>Time to complete</div>
        <div style={reportRow}>
          <span style={reportRowLabel}>Started</span>
          <span style={reportRowValue}>{lead.startDate ? fmtDate(lead.startDate) : "not set"}</span>
        </div>
        <div style={reportRow}>
          <span style={reportRowLabel}>Completed</span>
          <span style={reportRowValue}>{fmtDateOnlyUTC(lead.completedAt)}</span>
        </div>
        <div
          onClick={
            !editingWorkDays && editable
              ? () => {
                  setWorkDaysDraft(workDays != null ? String(workDays) : "");
                  setEditingWorkDays(true);
                }
              : undefined
          }
          style={{ ...reportRow, cursor: !editingWorkDays && editable ? "pointer" : "default" }}
        >
          <span style={reportRowLabel}>Working days</span>
          {!editingWorkDays ? (
            <span style={reportRowValue}>{workDays != null ? workDays : "—"}</span>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <input
                type="number"
                step="0.25"
                min="0.25"
                value={workDaysDraft}
                onChange={(e) => setWorkDaysDraft(e.target.value)}
                style={{ ...inlineInput, width: 60 }}
              />
              <button onClick={saveWorkDays} style={{ ...iconBtn, background: COLORS.accent }}>
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingWorkDays(false)} style={{ ...iconBtn, background: "#B8B0A0" }}>
                <X size={18} color="#fff" />
              </button>
            </div>
          )}
        </div>
        {!lead.startDate && (
          <div style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted, marginTop: 4 }}>
            Set a start date on the board to see time-to-complete stats.
          </div>
        )}
        {workDays != null && (
          <div
            style={{
              fontFamily: FONT_UTIL,
              fontSize: 13,
              fontWeight: 600,
              marginTop: 6,
              color:
                deltaDays == null
                  ? COLORS.muted
                  : deltaDays < -0.5
                  ? COLORS.accent
                  : deltaDays > 0.5
                  ? COLORS.rust
                  : COLORS.muted,
            }}
          >
            {deltaDays == null
              ? revenue > 0
                ? "Not enough completed-job history yet to compare"
                : "Add revenue to compare to average"
              : Math.abs(deltaDays) <= 0.5
              ? "Right on the average pace"
              : deltaDays < 0
              ? `${Math.abs(deltaDays).toFixed(1)} days faster than average`
              : `${deltaDays.toFixed(1)} days slower than average`}
          </div>
        )}

        {editable && (
          <>
            <div style={{ ...reportSectionLabel, marginTop: 18 }}>Cost & profit</div>
            <label style={modalLabel}>Material cost</label>
            <input
              type="number"
              inputMode="decimal"
              value={materialDraft}
              onChange={(e) => setMaterialDraft(e.target.value)}
              placeholder="0"
              style={modalInput}
            />
            <label style={modalLabel}>Labor cost</label>
            <input
              type="number"
              inputMode="decimal"
              value={laborDraft}
              onChange={(e) => setLaborDraft(e.target.value)}
              placeholder="0"
              style={modalInput}
            />
            <label style={modalLabel}>Commission</label>
            <input
              type="number"
              inputMode="decimal"
              value={commissionDraft}
              onChange={(e) => setCommissionDraft(e.target.value)}
              placeholder="0"
              style={modalInput}
            />

            <div style={{ ...reportRow, marginTop: 10 }}>
              <span style={reportRowLabel}>Overhead ({settings.overheadPercent}% of {fmtCurrency(revenue)})</span>
              <span style={reportRowValue}>{overheadCost != null ? fmtCurrency(overheadCost) : "—"}</span>
            </div>

            <div style={{ ...reportRow, marginTop: 8, paddingTop: 10, borderTop: `1px solid ${COLORS.border}` }}>
              <span style={{ ...reportRowLabel, fontWeight: 700, color: COLORS.ink }}>Total cost</span>
              <span style={{ ...reportRowValue, fontWeight: 700 }}>{fmtCurrency(totalCost)}</span>
            </div>
            <div style={reportRow}>
              <span style={{ ...reportRowLabel, fontWeight: 700, color: COLORS.ink }}>Profit</span>
              <span style={{ ...reportRowValue, fontWeight: 700, color: profit >= 0 ? COLORS.accent : COLORS.rust }}>
                {fmtCurrency(profit)}
                {profitMargin != null ? ` (${profitMargin.toFixed(0)}%)` : ""}
              </span>
            </div>
          </>
        )}

        <div style={{ ...reportSectionLabel, marginTop: 18 }}>What happened on this job?</div>
        {editable ? (
          <>
            <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.muted, marginBottom: 10 }}>
              Optional — tap anything that applies, no writing required.
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              {REPORT_TAGS.map((tag) => {
                const active = tagsDraft.includes(tag.key);
                return (
                  <button
                    key={tag.key}
                    type="button"
                    onClick={() => toggleTag(tag.key)}
                    style={{
                      padding: "7px 12px",
                      borderRadius: 999,
                      border: `1.5px solid ${active ? COLORS.accent : COLORS.border}`,
                      background: active ? COLORS.accent : COLORS.surface,
                      color: active ? "#fff" : COLORS.ink,
                      fontFamily: FONT_BODY,
                      fontSize: 13,
                      fontWeight: active ? 700 : 500,
                      cursor: "pointer",
                    }}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>
            <button
              onClick={saveReport}
              disabled={busy}
              style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 4, opacity: busy ? 0.6 : 1 }}
            >
              Save
            </button>
          </>
        ) : (
          <div style={{ marginTop: 6, display: "flex", flexWrap: "wrap", gap: 6 }}>
            {(lead.reportTags || []).length === 0 ? (
              <span style={{ ...reportRowValue, textAlign: "left" }}>Nothing noted</span>
            ) : (
              (lead.reportTags || []).map((key) => {
                const tag = REPORT_TAGS.find((t) => t.key === key);
                if (!tag) return null;
                return (
                  <span
                    key={key}
                    style={{
                      fontFamily: FONT_UTIL,
                      fontSize: 12,
                      fontWeight: 600,
                      color: COLORS.ink,
                      background: COLORS.surfaceMuted,
                      border: `1px solid ${COLORS.border}`,
                      borderRadius: 999,
                      padding: "4px 10px",
                    }}
                  >
                    {tag.label}
                  </span>
                );
              })
            )}
          </div>
        )}

        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 8 }}>{err}</div>}
        {saved && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: `${COLORS.accent}1a`,
              border: `1px solid ${COLORS.accent}`,
              borderRadius: 8,
              padding: "8px 12px",
              marginTop: 10,
            }}
          >
            <Check size={14} color={COLORS.accent} />
            <span style={{ fontFamily: FONT_BODY, fontSize: 13, fontWeight: 600, color: COLORS.accent }}>
              Changes saved
            </span>
          </div>
        )}

        {editable && (
          <div style={{ marginTop: 18, paddingTop: 14, borderTop: `1px solid ${COLORS.border}` }}>
            {lead.reportCompletedAt ? (
              <>
                <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.muted, marginBottom: 8 }}>
                  Report completed {fmtDateOnly(lead.reportCompletedAt)}
                </div>
                <button
                  onClick={toggleComplete}
                  disabled={busy}
                  style={{ ...roleOption, justifyContent: "center", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                >
                  <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>
                    Reopen report
                  </span>
                </button>
              </>
            ) : (
              <>
                <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginBottom: 8 }}>
                  Finishes itself once material and labor cost are both filled in — no extra step needed. You'll
                  get a daily reminder until then, or you can mark it done now without the costs.
                </div>
                <button
                  onClick={toggleComplete}
                  disabled={busy}
                  style={{ ...roleOption, justifyContent: "center", cursor: "pointer", opacity: busy ? 0.6 : 1 }}
                >
                  <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>
                    Mark report complete
                  </span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// runs right after a start date is entered/changed on a won job — an
// owner-given (or, if the viewer set the date, PM-given) duration estimate
// beats the automatic per-job-type one, since it comes from someone who
// actually knows this specific job. Saves into the same actualWorkDays
// column the Mark Complete/Final Report flows fill in with the real
// elapsed days once the job finishes, so this is only ever a placeholder
// until then (see resolveWorkDays/projectedJobSpan, which already prefer
// actualWorkDays over any estimate). Skippable — this is an accuracy aid,
// not a required step like the job-manager/scope-of-work prompts.
function WorkDaysPromptModal({ leadName, onSave, onSkip }) {
  useModalBackClose(onSkip);
  const [days, setDays] = useState("");

  const save = () => {
    const n = parseFloat(days);
    if (!isNaN(n) && n > 0) onSave(n);
    else onSkip();
  };

  return (
    <div style={modalOverlay} onClick={onSkip}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            How many days do you expect this to take?
          </div>
          <button onClick={onSkip} style={iconBtnGhost} aria-label="Skip">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
          {leadName} — this becomes the calendar's projected length for this job instead of the automatic
          type-based estimate. You (or the crew) know this specific job better than an average ever will.
        </div>
        <input
          autoFocus
          type="number"
          min="0.5"
          step="0.5"
          inputMode="decimal"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          placeholder="e.g. 7"
          style={{ ...modalInput, marginBottom: 14 }}
        />
        <button
          onClick={save}
          disabled={!days}
          style={{ ...addBtn, width: "100%", justifyContent: "center", opacity: days ? 1 : 0.5 }}
        >
          Save estimate
        </button>
        <button
          onClick={onSkip}
          style={{
            marginTop: 10,
            width: "100%",
            background: "transparent",
            border: "none",
            fontFamily: FONT_BODY,
            fontSize: 13,
            fontWeight: 600,
            color: COLORS.muted,
            cursor: "pointer",
            textAlign: "center",
          }}
        >
          Skip — use the automatic estimate
        </button>
      </div>
    </div>
  );
}

// runs right after a lead is marked won, before the scope-of-work prompt —
// skippable, not required: Sean goes over scope directly with the PM
// anyway, so this is just a quick way to tag it when convenient, not a
// gate on winning the job. Picking Dave here is also what triggers the
// "Lead won!" push to him (see saveJobManager/routes/leads.js PATCH /:id).
function JobManagerModal({ lead, onPick, onSkip }) {
  useModalBackClose(onSkip);
  return (
    <div style={modalOverlay} onClick={onSkip}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            Who is managing this job?
          </div>
          <button onClick={onSkip} style={iconBtnGhost} aria-label="Skip">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
          {lead.name} was just marked won. Tag who's running it day-to-day — Dave gets notified only when he's the
          one tagged.
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {["Sean", "Dave"].map((name) => (
            <button
              key={name}
              onClick={() => onPick(name)}
              style={{ ...addBtn, width: "100%", justifyContent: "center" }}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          onClick={onSkip}
          style={{
            marginTop: 12,
            width: "100%",
            background: "transparent",
            border: "none",
            fontFamily: FONT_BODY,
            fontSize: 13,
            fontWeight: 600,
            color: COLORS.muted,
            cursor: "pointer",
            textAlign: "center",
          }}
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}

function LeadTicket({
  lead,
  onMove,
  onEditField,
  onEditStartDate,
  onDelete,
  editable,
  role,
  highlighted,
  onOpenReport,
  onLogFollowup,
  onRemoveFollowup,
  onToggleInsuranceStep,
  settings,
  mapsPreference,
  onOpenProfile,
}) {
  const [editingJob, setEditingJob] = useState(false);
  const [jobDraft, setJobDraft] = useState(lead.job || "");
  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState(lead.phone || "");
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailDraft, setEmailDraft] = useState(lead.email || "");
  const [editingAddress, setEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState(lead.address || "");
  const [editingStart, setEditingStart] = useState(false);
  const [startDraft, setStartDraft] = useState(lead.startDate || "");
  const [showWorkDaysPrompt, setShowWorkDaysPrompt] = useState(false);
  const [editingCompleted, setEditingCompleted] = useState(false);
  const [completedDraft, setCompletedDraft] = useState("");
  const [editingRevenue, setEditingRevenue] = useState(false);
  const [revenueDraft, setRevenueDraft] = useState(lead.revenue != null ? String(lead.revenue) : "");
  const [editingSource, setEditingSource] = useState(false);
  const [sourceDraft, setSourceDraft] = useState(lead.source || "");
  const [sourceOtherDraft, setSourceOtherDraft] = useState(lead.sourceOther || "");
  const [editingAppointment, setEditingAppointment] = useState(false);
  const [appointmentDraft, setAppointmentDraft] = useState(isoToDateTimeLocal(lead.appointmentAt));
  const [editingManager, setEditingManager] = useState(false);
  const [managerDraft, setManagerDraft] = useState(lead.manager || "");
  const [editingWorkDaysEst, setEditingWorkDaysEst] = useState(false);
  const [workDaysEstDraft, setWorkDaysEstDraft] = useState(lead.actualWorkDays != null ? String(lead.actualWorkDays) : "");
  const [confirmDel, setConfirmDel] = useState(false);

  const stage = STAGES.find((s) => s.key === lead.stage);

  const saveJob = () => {
    onEditField(lead.id, "job", jobDraft.trim());
    setEditingJob(false);
  };

  const savePhone = () => {
    onEditField(lead.id, "phone", phoneDraft.trim());
    setEditingPhone(false);
  };

  const saveEmail = () => {
    onEditField(lead.id, "email", emailDraft.trim());
    setEditingEmail(false);
  };

  const saveAddress = () => {
    onEditField(lead.id, "address", addressDraft.trim());
    setEditingAddress(false);
  };

  // owner keeps going through the general-purpose lead editor; the viewer
  // role only has access to the dedicated start-date endpoint (server-
  // enforced — see routes/leads.js PATCH /:id/start-date)
  const saveStart = () => {
    if (role === "owner") {
      onEditField(lead.id, "startDate", startDraft);
    } else {
      onEditStartDate(lead.id, startDraft);
    }
    setEditingStart(false);
    // only when actually setting a date, not clearing one — nothing to
    // estimate a duration for once there's no start date
    if (startDraft) setShowWorkDaysPrompt(true);
  };

  const saveWorkDaysEstimate = (days) => {
    if (role === "owner") {
      onEditField(lead.id, "actualWorkDays", days);
    } else {
      // viewer's endpoint is start-date-scoped, so resend the (unchanged)
      // date alongside the new estimate rather than needing a second route
      onEditStartDate(lead.id, startDraft, days);
    }
    setShowWorkDaysPrompt(false);
  };

  // completedAt is a plain calendar date at heart (no meaningful time-of-day),
  // stored as UTC midnight — read/write its UTC date directly rather than
  // going through the browser's local timezone, which would drift the date
  // by a day for anyone west of UTC
  const openCompletedEdit = () => {
    setCompletedDraft(new Date(lead.completedAt).toISOString().slice(0, 10));
    setEditingCompleted(true);
  };

  const saveCompleted = () => {
    if (completedDraft) onEditField(lead.id, "completedAt", `${completedDraft}T00:00:00.000Z`);
    setEditingCompleted(false);
  };

  const saveRevenue = () => {
    const n = parseFloat(revenueDraft);
    onEditField(lead.id, "revenue", isNaN(n) ? null : n);
    setEditingRevenue(false);
  };

  const openSourceEdit = () => {
    setSourceDraft(lead.source || "");
    setSourceOtherDraft(lead.sourceOther || "");
    setEditingSource(true);
  };

  const saveSource = () => {
    if (!sourceDraft) {
      setEditingSource(false);
      return;
    }
    const needsOther = sourceDraft === "other" || sourceDraft === "website";
    onEditField(lead.id, {
      source: sourceDraft,
      sourceOther: needsOther ? sourceOtherDraft.trim() : "",
    });
    setEditingSource(false);
  };

  const openManagerEdit = () => {
    setManagerDraft(lead.manager || "");
    setEditingManager(true);
  };

  const saveManager = () => {
    onEditField(lead.id, "manager", managerDraft || null);
    setEditingManager(false);
  };

  const openWorkDaysEstEdit = () => {
    setWorkDaysEstDraft(lead.actualWorkDays != null ? String(lead.actualWorkDays) : "");
    setEditingWorkDaysEst(true);
  };

  // shares the actualWorkDays column with the one-time post-start-date
  // prompt (WorkDaysPromptModal) and the Mark Complete/Final Report actual
  // — same override precedence applies (resolveWorkDays/projectedJobSpan
  // already prefer this over the automatic per-type estimate), this just
  // gives it a persistent, reopenable place to edit rather than a single
  // pop-up moment
  const saveWorkDaysEst = () => {
    const n = parseFloat(workDaysEstDraft);
    const value = !isNaN(n) && n > 0 ? n : null;
    if (role === "owner") {
      onEditField(lead.id, "actualWorkDays", value);
    } else {
      onEditStartDate(lead.id, lead.startDate || "", value);
    }
    setEditingWorkDaysEst(false);
  };

  const openAppointmentEdit = () => {
    setAppointmentDraft(isoToDateTimeLocal(lead.appointmentAt));
    setEditingAppointment(true);
  };

  const saveAppointment = () => {
    // datetime-local has no timezone info — new Date(...) on it is parsed in
    // the browser's local zone, which is what we want since it's what the
    // owner picked on their own device
    onEditField(lead.id, "appointmentAt", appointmentDraft ? new Date(appointmentDraft).toISOString() : null);
    setEditingAppointment(false);
  };

  const clearAppointment = () => {
    onEditField(lead.id, "appointmentAt", null);
    setEditingAppointment(false);
  };

  return (
    <>
    <div
      id={`lead-${lead.id}`}
      style={
        highlighted
          ? { ...ticket, boxShadow: `0 0 0 3px ${COLORS.accent}, 0 4px 16px rgba(36,41,38,0.16)` }
          : ticket
      }
    >
      <div style={{ ...ticketStub, background: stage?.color || COLORS.info }} />
      <div style={{ flex: 1, padding: "16px 18px 16px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div
            onClick={() => onOpenProfile(lead.id)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              minWidth: 0,
              flex: 1,
              cursor: "pointer",
            }}
          >
            <div
              style={{
                fontFamily: FONT_DISPLAY,
                fontWeight: 700,
                fontSize: 16,
                color: COLORS.ink,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {lead.name}
            </div>
            {lead.insurance && lead.stage !== "insurance" && (
              <span
                style={{
                  flexShrink: 0,
                  fontFamily: FONT_UTIL,
                  fontSize: 10.5,
                  fontWeight: 700,
                  color: "#fff",
                  background: COLORS.insurance,
                  borderRadius: 6,
                  padding: "2px 6px",
                }}
              >
                Insurance
              </span>
            )}
            <ChevronRight size={16} color={COLORS.muted} style={{ flexShrink: 0 }} />
          </div>
          {editable && (
            <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <LeadMoreMenu lead={lead} onMove={onMove} />
              <button onClick={() => setConfirmDel(true)} style={iconBtnGhost} aria-label="Delete lead">
                <Trash2 size={18} color="#9A9184" />
              </button>
            </div>
          )}
        </div>

        {/* job — separate from the client's name */}
        <div
          onClick={
            !editingJob && editable
              ? () => {
                  setJobDraft(lead.job || "");
                  setEditingJob(true);
                }
              : undefined
          }
          style={{
            marginTop: 6,
            display: "flex",
            alignItems: "center",
            gap: 6,
            cursor: !editingJob && editable ? "pointer" : "default",
          }}
        >
          {!editingJob ? (
            <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: lead.job ? "#4A463D" : "#B8B0A0" }}>
              {lead.job || "No job set"}
            </span>
          ) : (
            <>
              <input
                autoFocus
                value={jobDraft}
                onChange={(e) => setJobDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveJob()}
                placeholder="e.g. Gutters, Lehi"
                style={{ ...inlineInput, flex: 1 }}
              />
              <button onClick={saveJob} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save job">
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingJob(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel job edit">
                <X size={18} color="#fff" />
              </button>
            </>
          )}
        </div>

        {/* phone — tap the number to call, tap elsewhere in the row to edit */}
        {(lead.phone || editable) && (
          <div
            onClick={
              !editingPhone && editable
                ? () => {
                    setPhoneDraft(lead.phone || "");
                    setEditingPhone(true);
                  }
                : undefined
            }
            style={{
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingPhone && editable ? "pointer" : "default",
            }}
          >
            {!editingPhone ? (
              lead.phone ? (
                <>
                  <a
                    href={`tel:${lead.phone}`}
                    onClick={(e) => e.stopPropagation()}
                    style={{ fontFamily: FONT_UTIL, fontSize: 14, color: COLORS.accent, fontWeight: 600, textDecoration: "none" }}
                  >
                    {lead.phone}
                  </a>
                  {/* visible to both roles — anyone with the lead open can reach the customer directly */}
                  <a
                    href={`tel:${lead.phone}`}
                    onClick={(e) => e.stopPropagation()}
                    aria-label="Call customer"
                    style={{ ...iconBtnGhost, display: "inline-flex" }}
                  >
                    <Phone size={15} color={COLORS.accent} />
                  </a>
                  <a
                    href={`sms:${lead.phone}`}
                    onClick={(e) => e.stopPropagation()}
                    aria-label="Text customer"
                    style={{ ...iconBtnGhost, display: "inline-flex" }}
                  >
                    <MessageCircle size={15} color={COLORS.accent} />
                  </a>
                  {/* the number and call/text icons above all stopPropagation to
                  avoid triggering edit mode, which can leave no empty row space
                  left to tap on a phone screen — so give edit its own explicit target */}
                  {editable && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setPhoneDraft(lead.phone || "");
                        setEditingPhone(true);
                      }}
                      aria-label="Edit phone"
                      style={{ ...iconBtnGhost, display: "inline-flex" }}
                    >
                      <Pencil size={14} color={COLORS.muted} />
                    </button>
                  )}
                </>
              ) : (
                <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: "#B8B0A0" }}>No phone set</span>
              )
            ) : (
              <>
                <input
                  autoFocus
                  type="tel"
                  value={phoneDraft}
                  onChange={(e) => setPhoneDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && savePhone()}
                  placeholder="e.g. (801) 555-0123"
                  style={{ ...inlineInput, flex: 1 }}
                />
                <button onClick={savePhone} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save phone">
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingPhone(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel phone edit">
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
        )}

        {/* email — tap the address to compose, tap elsewhere in the row to edit */}
        {(lead.email || editable) && (
          <div
            onClick={
              !editingEmail && editable
                ? () => {
                    setEmailDraft(lead.email || "");
                    setEditingEmail(true);
                  }
                : undefined
            }
            style={{
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingEmail && editable ? "pointer" : "default",
            }}
          >
            {!editingEmail ? (
              lead.email ? (
                <a
                  href={`mailto:${lead.email}`}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    fontFamily: FONT_UTIL,
                    fontSize: 14,
                    color: COLORS.accent,
                    fontWeight: 600,
                    textDecoration: "none",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: 220,
                  }}
                >
                  {lead.email}
                </a>
              ) : (
                <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: "#B8B0A0" }}>No email set</span>
              )
            ) : (
              <>
                <input
                  autoFocus
                  type="email"
                  value={emailDraft}
                  onChange={(e) => setEmailDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveEmail()}
                  placeholder="e.g. name@example.com"
                  style={{ ...inlineInput, flex: 1 }}
                />
                <button onClick={saveEmail} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save email">
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingEmail(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel email edit">
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
        )}

        {/* address — tap it to open turn-by-turn directions in this device's preferred maps app, tap elsewhere in the row to edit */}
        {(lead.address || editable) && (
          <div
            onClick={
              !editingAddress && editable
                ? () => {
                    setAddressDraft(lead.address || "");
                    setEditingAddress(true);
                  }
                : undefined
            }
            style={{
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingAddress && editable ? "pointer" : "default",
            }}
          >
            {!editingAddress ? (
              lead.address ? (
                <a
                  href={mapsHref(lead.address, mapsPreference)}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    fontFamily: FONT_UTIL,
                    fontSize: 14,
                    color: COLORS.accent,
                    fontWeight: 600,
                    textDecoration: "none",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: 260,
                  }}
                >
                  <MapPin size={14} color={COLORS.accent} />
                  {lead.address}
                </a>
              ) : (
                <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: "#B8B0A0" }}>No address set</span>
              )
            ) : (
              <>
                <input
                  autoFocus
                  value={addressDraft}
                  onChange={(e) => setAddressDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveAddress()}
                  placeholder="e.g. 123 Main St, Lehi, UT"
                  style={{ ...inlineInput, flex: 1 }}
                />
                <button onClick={saveAddress} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save address">
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingAddress(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel address edit">
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
        )}

        {/* sales appointment — editable at any stage in case it needs rescheduling;
            drives the 7am-of push reminder and the Apple Calendar feed */}
        <div style={{ marginTop: 10 }}>
          <div
            onClick={!editingAppointment && editable ? openAppointmentEdit : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingAppointment && editable ? "pointer" : "default",
            }}
          >
            <span style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>Appointment</span>
            {!editingAppointment ? (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: lead.appointmentAt ? "#4A463D" : "#B8B0A0" }}>
                {lead.appointmentAt ? fmtDateTime(lead.appointmentAt) : "not set"}
              </span>
            ) : (
              <>
                <input
                  type="datetime-local"
                  autoFocus
                  value={appointmentDraft}
                  onChange={(e) => setAppointmentDraft(e.target.value)}
                  style={inlineInput}
                />
                <button onClick={saveAppointment} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save appointment">
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingAppointment(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel appointment edit">
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
          {editingAppointment && lead.appointmentAt && (
            <button
              onClick={clearAppointment}
              style={{
                marginTop: 6,
                background: "none",
                border: "none",
                padding: 0,
                fontFamily: FONT_UTIL,
                fontSize: 12.5,
                color: COLORS.rust,
                cursor: "pointer",
                textDecoration: "underline",
              }}
            >
              Clear appointment
            </button>
          )}
          {!editingAppointment && lead.appointmentAt && (
            <a
              href={`/api/calendar/leads/${lead.id}.ics`}
              style={{
                marginTop: 6,
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                fontFamily: FONT_UTIL,
                fontSize: 12.5,
                color: COLORS.accent,
                textDecoration: "none",
              }}
            >
              <Calendar size={13} color={COLORS.accent} />
              Add to calendar
            </a>
          )}
        </div>

        {/* source — can be corrected at any stage, not just at intake */}
        <div style={{ marginTop: 6 }}>
          <div
            onClick={!editingSource && editable ? openSourceEdit : undefined}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingSource && editable ? "pointer" : "default",
            }}
          >
            <span style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>Source</span>
            {!editingSource ? (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: "#4A463D" }}>
                {sourceLabel(lead) || "not set"}
              </span>
            ) : (
              <>
                <select
                  autoFocus
                  value={sourceDraft}
                  onChange={(e) => setSourceDraft(e.target.value)}
                  style={{ ...inlineInput, appearance: "auto" }}
                >
                  <option value="">Select a source…</option>
                  {SOURCES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <button onClick={saveSource} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save source">
                  <Check size={18} color="#fff" />
                </button>
                <button
                  onClick={() => setEditingSource(false)}
                  style={{ ...iconBtn, background: "#B8B0A0" }}
                  aria-label="Cancel source edit"
                >
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
          {editingSource && (sourceDraft === "other" || sourceDraft === "website") && (
            <input
              value={sourceOtherDraft}
              onChange={(e) => setSourceOtherDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveSource()}
              placeholder={sourceDraft === "website" ? "Which page? (optional)" : "Describe the source"}
              style={{ ...inlineInput, width: "100%", marginTop: 6 }}
            />
          )}
        </div>

        {/* revenue — can be attached at any stage */}
        <div
          onClick={
            !editingRevenue && editable
              ? () => {
                  setRevenueDraft(lead.revenue != null ? String(lead.revenue) : "");
                  setEditingRevenue(true);
                }
              : undefined
          }
          style={{
            marginTop: 10,
            display: "flex",
            alignItems: "center",
            gap: 6,
            cursor: !editingRevenue && editable ? "pointer" : "default",
          }}
        >
          <span style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>Revenue</span>
          {!editingRevenue ? (
            <span style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: lead.revenue != null ? "#4A463D" : "#B8B0A0" }}>
              {lead.revenue != null ? fmtCurrency(lead.revenue) : "not set"}
            </span>
          ) : (
            <>
              <input
                type="number"
                inputMode="decimal"
                value={revenueDraft}
                onChange={(e) => setRevenueDraft(e.target.value)}
                placeholder="0"
                style={{ ...inlineInput, width: 90 }}
              />
              <button onClick={saveRevenue} style={{ ...iconBtn, background: COLORS.accent }}>
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingRevenue(false)} style={{ ...iconBtn, background: "#B8B0A0" }}>
                <X size={18} color="#fff" />
              </button>
            </>
          )}
        </div>

        {/* start date, only for won-not-started (and visible afterwards too) —
        editable by the viewer role too (not just editable/owner) since
        scheduling a won job's start date is a project-manager task; the
        server enforces the same "won or later" restriction independently */}
        {(lead.stage === "won" || lead.stage === "scheduled" || lead.stage === "progress" || lead.stage === "completed" || lead.stage === "paid") && (
          <div
            onClick={
              !editingStart && (editable || role === "viewer")
                ? () => {
                    setStartDraft(lead.startDate || "");
                    setEditingStart(true);
                  }
                : undefined
            }
            style={{
              marginTop: 10,
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingStart && (editable || role === "viewer") ? "pointer" : "default",
            }}
          >
            <span style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>Start date</span>
            {!editingStart ? (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: lead.startDate ? "#4A463D" : "#B8482E" }}>
                {lead.startDate ? fmtDate(lead.startDate) : "not set"}
                {lead.startDate && (lead.stage === "won" || lead.stage === "scheduled") && (
                  <span style={{ marginLeft: 6, fontSize: 11.5, fontWeight: 700, color: lead.scheduleLocked ? COLORS.scheduled : COLORS.muted }}>
                    {lead.scheduleLocked ? "· locked" : "· auto, moves with the line"}
                  </span>
                )}
              </span>
            ) : (
              <>
                <input type="date" value={startDraft} onChange={(e) => setStartDraft(e.target.value)} style={inlineInput} />
                <button onClick={saveStart} style={{ ...iconBtn, background: COLORS.accent }}>
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingStart(false)} style={{ ...iconBtn, background: "#B8B0A0" }}>
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
        )}

        {/* a combo job's crew visits, and a visit split across crews by trade */}
        {["won", "scheduled", "progress"].includes(lead.stage) &&
          ((lead.pieces || []).length > 1 || (lead.pieces || []).some((p) => (p.parts || []).length > 0)) && (
          <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 2 }}>
            {(lead.pieces || []).flatMap((p) => {
              const rows = (p.parts || []).length
                ? p.parts.map((part) => ({ key: part.id, label: part.label, crewName: part.crewName }))
                : [{ key: p.id, label: p.label, crewName: p.crewName }];
              return rows.map((row) => (
                <div key={row.key} style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: p.done ? COLORS.muted : "#4A463D" }}>
                  <span style={{ fontWeight: 700 }}>{row.label}</span> · {row.crewName}
                  {" · "}
                  {p.done ? "✓ done" : p.started ? "on site" : p.startDate ? fmtDate(p.startDate) : "—"}
                  {!p.done && !p.started && p.startDate && (
                    <span style={{ color: p.locked ? COLORS.scheduled : COLORS.muted, fontWeight: 700 }}>{p.locked ? " · locked" : " · auto"}</span>
                  )}
                </div>
              ));
            })}
          </div>
        )}

        {/* who's managing the job day-to-day — first picked via the job-manager
            prompt right after the win; visible to both roles, editable by the
            owner only. Changing it to Dave here (not just from that prompt)
            also fires the "Lead won!" push if the job is still at "won" */}
        {(lead.stage === "won" || lead.stage === "scheduled" || lead.stage === "progress" || lead.stage === "completed" || lead.stage === "paid") && (
          <div
            onClick={!editingManager && editable ? openManagerEdit : undefined}
            style={{
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingManager && editable ? "pointer" : "default",
            }}
          >
            <span style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>Managed by</span>
            {!editingManager ? (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: lead.manager ? "#4A463D" : "#B8B0A0" }}>
                {lead.manager || "not set"}
              </span>
            ) : (
              <>
                <select
                  autoFocus
                  value={managerDraft}
                  onChange={(e) => setManagerDraft(e.target.value)}
                  style={{ ...inlineInput, appearance: "auto" }}
                >
                  <option value="">Not set</option>
                  <option value="Sean">Sean</option>
                  <option value="Dave">Dave</option>
                </select>
                <button onClick={saveManager} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save manager">
                  <Check size={18} color="#fff" />
                </button>
                <button
                  onClick={() => setEditingManager(false)}
                  style={{ ...iconBtn, background: "#B8B0A0" }}
                  aria-label="Cancel manager edit"
                >
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
        )}

        {/* expected work days — how long this specific job is projected to
            take, overriding the automatic per-job-type estimate the
            calendar would otherwise use (see projectedJobSpan). Editable by
            either role any time a job is won or in progress, not just the
            one-time prompt right after a start date is set, so it's easy
            to set on jobs that never got a start date yet or revise later.
            Once completed, the real number lives in the Final Report
            instead, so this field steps aside then. */}
        {(lead.stage === "won" || lead.stage === "scheduled" || lead.stage === "progress") && (
          <div
            onClick={!editingWorkDaysEst ? openWorkDaysEstEdit : undefined}
            style={{
              marginTop: 6,
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingWorkDaysEst ? "pointer" : "default",
            }}
          >
            <span style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>Expected days</span>
            {!editingWorkDaysEst ? (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: lead.actualWorkDays ? "#4A463D" : "#B8B0A0" }}>
                {lead.actualWorkDays ? `${lead.actualWorkDays} day${lead.actualWorkDays === 1 ? "" : "s"}` : "not set"}
              </span>
            ) : (
              <>
                <input
                  autoFocus
                  type="number"
                  min="0.5"
                  step="0.5"
                  inputMode="decimal"
                  value={workDaysEstDraft}
                  onChange={(e) => setWorkDaysEstDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveWorkDaysEst()}
                  placeholder="e.g. 7"
                  style={inlineInput}
                />
                <button onClick={saveWorkDaysEst} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save expected days">
                  <Check size={18} color="#fff" />
                </button>
                <button
                  onClick={() => setEditingWorkDaysEst(false)}
                  style={{ ...iconBtn, background: "#B8B0A0" }}
                  aria-label="Cancel expected days edit"
                >
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
        )}

        {/* completed date — the exact day the job finished, used for time-to-complete
            stats on the final report; editable in case a backfilled lead got today's
            date instead of the real completion date */}
        {(lead.stage === "completed" || lead.stage === "paid") && (
          <div
            onClick={
              !editingCompleted && editable
                ? () => {
                    openCompletedEdit();
                  }
                : undefined
            }
            style={{
              marginTop: 10,
              display: "flex",
              alignItems: "center",
              gap: 6,
              cursor: !editingCompleted && editable ? "pointer" : "default",
            }}
          >
            <span style={{ fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>Completed</span>
            {!editingCompleted ? (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: "#4A463D" }}>
                {fmtDateOnlyUTC(lead.completedAt)}
              </span>
            ) : (
              <>
                <input
                  type="date"
                  value={completedDraft}
                  onChange={(e) => setCompletedDraft(e.target.value)}
                  style={inlineInput}
                />
                <button onClick={saveCompleted} style={{ ...iconBtn, background: COLORS.accent }}>
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingCompleted(false)} style={{ ...iconBtn, background: "#B8B0A0" }}>
                  <X size={18} color="#fff" />
                </button>
              </>
            )}
          </div>
        )}

        {lead.stage === "paid" && lead.paidAt && (
          <div style={{ marginTop: 10, fontFamily: FONT_UTIL, fontSize: 13, color: "#8A8478" }}>
            Paid {fmtDateOnly(lead.paidAt)} · clears next month
          </div>
        )}

        {/* actions — owners get the full stage-move row; the project manager
            (viewer) also gets to schedule a won job, start a scheduled job,
            and advance an in-progress job to completed — ActionRow's
            per-stage switch already limits each of those to just the one
            relevant button for that stage */}
        {(editable ||
          (role === "viewer" &&
            (lead.stage === "won" || lead.stage === "scheduled" || lead.stage === "progress"))) && (
          <ActionRow lead={lead} onMove={onMove} onOpenReport={editable ? onOpenReport : undefined} settings={settings} editable={editable} />
        )}

        {lead.stage === "insurance" && (
          <InsuranceChecklist
            lead={lead}
            editable={editable}
            onToggle={(step, done) => onToggleInsuranceStep(lead.id, step, done)}
          />
        )}

        {editable && (lead.stage === "new" || lead.stage === "insurance" || lead.stage === "bid") && (
          <FollowUpSection
            lead={lead}
            onLog={() => onLogFollowup(lead.id)}
            onRemove={(followupId) => onRemoveFollowup(lead.id, followupId)}
          />
        )}

        <JobProfileButton lead={lead} onOpen={() => onOpenProfile(lead.id)} />
      </div>
    </div>
    {showWorkDaysPrompt && (
      <WorkDaysPromptModal
        leadName={lead.name}
        onSave={saveWorkDaysEstimate}
        onSkip={() => setShowWorkDaysPrompt(false)}
      />
    )}
    {confirmDel && (
      <DeleteConfirmModal
        label="lead"
        itemName={lead.name}
        onConfirm={() => {
          setConfirmDel(false);
          onDelete(lead.id);
        }}
        onCancel={() => setConfirmDel(false)}
      />
    )}
    </>
  );
}

// Keep in sync with JOB_EQUIPMENT in server/src/jobDetails.js. The supplier
// list itself now lives in settings (server/src/materialSuppliers.js) since
// it's user-extensible — see the `materialSuppliers` setting.
const EMPTY_PAYEE_MATERIALS = { ordered: false, supplier: "", availability: "", availableDate: "", subProviding: false };

const JOB_EQUIPMENT = [
  { key: "brake", label: "Brake and sawhorses" },
  { key: "ladder32", label: "32' ladder" },
  { key: "scaffoldPlanks", label: "Scaffold planks" },
  { key: "miterSaw", label: "Miter saw and stand" },
  { key: "hammerChisel", label: "Hammer chisel" },
  { key: "shopVac", label: "Shop vac" },
];

const PICKUP_STORES = ["Home Depot", "Lowe's", "Sherwin-Williams"];

// the server always sends a full jobDetails object, but a lead that was just
// optimistically added client-side (or an older cached payload) may not have
// one yet — read through this so the profile never trips over a missing field
function jobDetailsOf(lead) {
  const d = lead.jobDetails || {};
  const rawByPayee = d.materialsByPayee && typeof d.materialsByPayee === "object" ? d.materialsByPayee : {};
  return {
    instructions: d.instructions || "",
    materials: { ordered: false, supplier: "", availability: "", availableDate: "", ...(d.materials || {}) },
    materialsByPayee: Object.fromEntries(
      Object.entries(rawByPayee).map(([id, v]) => [id, { ...EMPTY_PAYEE_MATERIALS, ...(v || {}) }])
    ),
    pickups: Array.isArray(d.pickups) ? d.pickups : [],
    equipment: Array.isArray(d.equipment) ? d.equipment : [],
  };
}

function payeeMaterialsOf(details, payeeId) {
  return details.materialsByPayee[payeeId] || EMPTY_PAYEE_MATERIALS;
}

function materialsSummary(m) {
  if (!m.ordered) return "";
  const when = m.availability === "date" && m.availableDate ? `available ${fmtDate(m.availableDate)}` : "available now";
  return `${m.supplier} · ${when}`;
}

// the insurance bucket's checklist on each card — owner can tick steps off,
// the PM sees progress read-only
function InsuranceChecklist({ lead, editable, onToggle }) {
  const checklist = lead.insuranceChecklist || {};
  const doneCount = INSURANCE_STEPS.filter((s) => checklist[s.key]).length;
  return (
    <div
      style={{
        marginTop: 12,
        padding: "6px 12px 4px",
        borderRadius: 10,
        border: `1px solid ${COLORS.border}`,
        background: COLORS.surfaceMuted,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: FONT_UTIL,
          fontSize: 11.5,
          fontWeight: 700,
          letterSpacing: 0.4,
          textTransform: "uppercase",
          color: COLORS.insurance,
          paddingTop: 4,
        }}
      >
        <span>Insurance checklist</span>
        <span style={{ color: COLORS.muted }}>
          {doneCount}/{INSURANCE_STEPS.length}
        </span>
      </div>
      {INSURANCE_STEPS.map((step) => {
        const checkedAt = checklist[step.key];
        return (
          <CheckRow
            key={step.key}
            checked={!!checkedAt}
            disabled={!editable}
            onToggle={() => onToggle(step.key, !checkedAt)}
          >
            <span style={{ color: checkedAt ? COLORS.muted : COLORS.ink }}>{step.label}</span>
            {step.hint && !checkedAt && (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted }}> · {step.hint}</span>
            )}
            {checkedAt && (
              <span style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted }}> · {fmtDateOnly(checkedAt)}</span>
            )}
          </CheckRow>
        );
      })}
    </div>
  );
}

function CheckRow({ checked, onToggle, disabled, children }) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onToggle}
      aria-pressed={checked}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        width: "100%",
        textAlign: "left",
        background: "transparent",
        border: "none",
        padding: "8px 0",
        cursor: disabled ? "default" : "pointer",
        fontFamily: FONT_BODY,
        fontSize: 14.5,
        color: COLORS.ink,
      }}
    >
      <span
        style={{
          width: 22,
          height: 22,
          flexShrink: 0,
          borderRadius: 6,
          border: `2px solid ${checked ? COLORS.accent : "#C9C3B5"}`,
          background: checked ? COLORS.accent : "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          opacity: disabled ? 0.6 : 1,
        }}
      >
        {checked && <Check size={14} color="#fff" strokeWidth={3} />}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>{children}</span>
    </button>
  );
}

// The basic estimating questions (shared/estimateBasics.js), answered on the
// lead itself so the estimating questionnaire can skip straight to the
// trade-specific questions. Taps save right away; text saves on blur.
// Owner-only — the PM's view never receives these answers.
function EstimateBasicsSection({ lead, onSave, onEditField, onStartEstimate }) {
  const basics = { ...emptyEstimateBasics(), ...(lead.estimateBasics || {}) };
  const missing = missingEstimateBasics(basics, lead.address);
  const total = requiredCount(basics);
  const done = total - missing.length;
  const complete = missing.length === 0;
  const [open, setOpen] = useState(!complete);
  const [textDrafts, setTextDrafts] = useState({});
  const [addressDraft, setAddressDraft] = useState(lead.address || "");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const link = lead.jobtread;

  const start = async () => {
    if (!complete || starting || !onStartEstimate) return;
    setStarting(true);
    setStartError("");
    try {
      await onStartEstimate(lead.id);
    } catch (err) {
      setStartError(err.message || "Couldn't reach JobTread — try again.");
    } finally {
      setStarting(false);
    }
  };

  useEffect(() => {
    setAddressDraft(lead.address || "");
  }, [lead.address]);

  const toggleMulti = (key, option) => {
    const current = basics[key] || [];
    const next = current.includes(option) ? current.filter((v) => v !== option) : [...current, option];
    onSave(lead.id, { [key]: next });
  };

  const pickSingle = (key, option) => onSave(lead.id, { [key]: basics[key] === option ? "" : option });

  const saveText = (key) => {
    if (!(key in textDrafts)) return;
    const value = textDrafts[key].trim();
    if (value !== (basics[key] || "")) onSave(lead.id, { [key]: value });
    setTextDrafts((d) => {
      const { [key]: _drop, ...rest } = d;
      return rest;
    });
  };

  const saveAddress = () => {
    const value = addressDraft.trim();
    if (value !== (lead.address || "")) onEditField(lead.id, "address", value);
  };

  const chip = (selected) => ({
    padding: "7px 11px",
    borderRadius: 999,
    border: `1px solid ${selected ? COLORS.accent : COLORS.border}`,
    background: selected ? COLORS.accent : COLORS.surface,
    color: selected ? "#fff" : COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 13.5,
    fontWeight: 600,
    cursor: "pointer",
  });

  const isMissing = (key) => missing.some((m) => m.key === key);
  const questionLabel = (label, required, key) => (
    <div style={{ ...modalLabel, marginTop: 14 }}>
      {label}
      {required && (
        <span style={{ color: isMissing(key) ? COLORS.rust : COLORS.muted, marginLeft: 4 }}>
          {isMissing(key) ? "• required" : "✓"}
        </span>
      )}
    </div>
  );

  return (
    <ProfileSection
      title="Estimate basics"
      right={
        <button onClick={() => setOpen((o) => !o)} style={profileLinkBtn}>
          {open ? "Hide" : complete ? "Edit" : "Answer"}
        </button>
      }
    >
      <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: complete ? COLORS.accent : COLORS.rust }}>
        {complete
          ? "All basics answered — ready to estimate."
          : `${done} of ${total} answered · still need: ${missing.map((m) => m.label).join(", ")}`}
      </div>
      {link ? (
        <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.ink, marginTop: 10 }}>
          In JobTread as job #{link.jobNumber}
          {link.accountName ? ` for ${link.accountName}` : ""}
          {link.reusedCustomer ? " (existing customer)" : ""} ·{" "}
          <a href={link.jobUrl} target="_blank" rel="noreferrer" style={{ color: COLORS.accent, fontWeight: 600 }}>
            Open in JobTread
          </a>
          <div style={{ color: COLORS.muted, fontSize: 12, marginTop: 4 }}>
            Answer the trade questions below to draft the estimate — nothing is ever sent without your OK.
          </div>
        </div>
      ) : (
        <button
          onClick={start}
          disabled={!complete || starting}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 10, opacity: complete && !starting ? 1 : 0.5 }}
        >
          {starting ? "Adding to JobTread…" : complete ? "Start Estimate" : "Start Estimate (answer the basics first)"}
        </button>
      )}
      {startError && (
        <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.rust, marginTop: 6 }}>{startError}</div>
      )}
      {open && (
        <div>
          {questionLabel("Address", true, "address")}
          <input
            value={addressDraft}
            onChange={(e) => setAddressDraft(e.target.value)}
            onBlur={saveAddress}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            placeholder="Street, city"
            style={modalInput}
          />
          {ESTIMATE_BASICS_QUESTIONS.map((q) => (
            <div key={q.key}>
              {questionLabel(q.label, isRequired(q, basics), q.key)}
              {q.type === "text" ? (
                q.multiline ? (
                  <textarea
                    value={q.key in textDrafts ? textDrafts[q.key] : basics[q.key] || ""}
                    onChange={(e) => setTextDrafts((d) => ({ ...d, [q.key]: e.target.value }))}
                    onBlur={() => saveText(q.key)}
                    placeholder={q.placeholder}
                    style={modalTextarea}
                  />
                ) : (
                  <input
                    value={q.key in textDrafts ? textDrafts[q.key] : basics[q.key] || ""}
                    onChange={(e) => setTextDrafts((d) => ({ ...d, [q.key]: e.target.value }))}
                    onBlur={() => saveText(q.key)}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    placeholder={q.placeholder}
                    style={modalInput}
                  />
                )
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {q.options.map((o) => {
                    const selected =
                      q.type === "multi" ? (basics[q.key] || []).includes(o.key) : basics[q.key] === o.key;
                    return (
                      <button
                        key={o.key}
                        type="button"
                        onClick={() => (q.type === "multi" ? toggleMulti(q.key, o.key) : pickSingle(q.key, o.key))}
                        style={chip(selected)}
                        aria-pressed={selected}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
          <div style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted, marginTop: 10 }}>
            Only you see these — they're kept off the PM's view and crew share links.
          </div>
        </div>
      )}
    </ProfileSection>
  );
}

// Trade questionnaire, shown once the lead is in JobTread: only the
// questions for the work picked in the basics (shared/tradeQuestions.js),
// then "Build draft estimate", which drafts a Proposal on the JobTread job.
// Drafts are never sent from here.
function TradeQuestionsSection({ lead, onSave, onDraft }) {
  const basics = lead.estimateBasics || {};
  const answers = lead.tradeAnswers || {};
  const trades = (basics.trades || []).filter((t) => AUTOMATED_TRADES.includes(t));
  const notAutomated = (basics.trades || []).filter((t) => !AUTOMATED_TRADES.includes(t));
  const [drafts, setDrafts] = useState({}); // "trade.key" -> text being typed
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState("");
  const estimates = (lead.jobtread && lead.jobtread.estimates) || [];

  const missingAll = trades.flatMap((t) => missingTradeAnswers(t, answers[t], basics));
  // something on this lead has to be draftable (siding only when it's LP)
  const stuccoAnswers = answers.stucco || {};
  const draftable = trades.some((t) =>
    t === "siding"
      ? AUTOMATED_SIDING.includes(sidingProduct(answers))
      : t === "stucco"
        ? !!(stuccoAnswers.jobType || stuccoAnswers.gutterWallSpots || stuccoAnswers.foundationLF)
        : t === "soffitFascia"
          ? ["bothLF", "soffitOnlyLF", "fasciaOnlyLF", "porchCapSF"].some((k) => Number((answers.soffitFascia || {})[k]) > 0)
          : t === "painting"
            ? ["wallSF", "eaveLF", "garageDoors", "manDoors"].some((k) => Number((answers.painting || {})[k]) > 0)
            : true
  );
  const ready = draftable && missingAll.length === 0;

  const saveNumber = (trade, key) => {
    const id = `${trade}.${key}`;
    if (!(id in drafts)) return;
    const raw = String(drafts[id]).trim();
    const current = answers[trade] && answers[trade][key];
    if (raw === "" ? current !== undefined : Number(raw) !== current) onSave(lead.id, { [trade]: { [key]: raw === "" ? "" : Number(raw) } });
    setDrafts((d) => {
      const { [id]: _drop, ...rest } = d;
      return rest;
    });
  };

  const build = async () => {
    if (!ready || building) return;
    setBuilding(true);
    setBuildError("");
    try {
      await onDraft(lead.id);
    } catch (err) {
      setBuildError(err.message || "Couldn't build the estimate — try again.");
    } finally {
      setBuilding(false);
    }
  };

  const chip = (selected) => ({
    padding: "7px 11px",
    borderRadius: 999,
    border: `1px solid ${selected ? COLORS.accent : COLORS.border}`,
    background: selected ? COLORS.accent : COLORS.surface,
    color: selected ? "#fff" : COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 13.5,
    fontWeight: 600,
    cursor: "pointer",
  });

  return (
    <ProfileSection title="Estimate questions">
      {trades.length === 0 && (
        <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.muted }}>
          None of the work on this lead is automated yet — build this estimate in JobTread for now.
        </div>
      )}
      {trades.map((trade) => (
        <div key={trade}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, color: COLORS.ink, marginTop: 6 }}>
            {TRADE_QUESTIONS[trade].label}
          </div>
          {questionsFor(trade, basics, answers).map((q) => {
            const value = answers[trade] ? answers[trade][q.key] : undefined;
            const required = isQuestionRequired(q, answers[trade]);
            const missing = required && (value === undefined || value === "");
            return (
              <div key={q.key}>
                <div style={{ ...modalLabel, marginTop: 12 }}>
                  {q.label}
                  {required && (
                    <span style={{ color: missing ? COLORS.rust : COLORS.muted, marginLeft: 4 }}>
                      {missing ? "• required" : "✓"}
                    </span>
                  )}
                </div>
                {q.type === "single" ? (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {q.options.map((o) => (
                      <button
                        key={o.key}
                        type="button"
                        onClick={() => onSave(lead.id, { [trade]: { [q.key]: o.key } })}
                        style={chip(value === o.key)}
                        aria-pressed={value === o.key}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={`${trade}.${q.key}` in drafts ? drafts[`${trade}.${q.key}`] : value === undefined ? "" : String(value)}
                    onChange={(e) => setDrafts((d) => ({ ...d, [`${trade}.${q.key}`]: e.target.value }))}
                    onBlur={() => saveNumber(trade, q.key)}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    placeholder={required ? "" : "Leave blank if none"}
                    style={modalInput}
                  />
                )}
              </div>
            );
          })}
        </div>
      ))}
            {notAutomated.length > 0 && trades.length > 0 && (
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginTop: 10 }}>
          Not automated yet: add the rest of the work in JobTread after the draft is built.
        </div>
      )}
      {trades.length > 0 && (
        <>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginTop: 10 }}>
            {(() => {
              const o = upgradesFor(basics, answers);
              const names = [
                o.guards && "gutter guards",
                o.drains && "in-ground drains",
                o.lighting && "permanent lighting",
                o.insulatedWrap && "insulated reflective house wrap",
                o.emeraldPaint && "Emerald Rain Refresh paint",
              ].filter(Boolean);
              return names.length
                ? `Optional upgrades on this bid: ${names.join(", ")}.`
                : "No upgrade options fit this job.";
            })()}
          </div>
          <button
            onClick={build}
            disabled={!ready || building}
            style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 10, opacity: ready && !building ? 1 : 0.5 }}
          >
            {building
              ? "Building the draft…"
              : !ready
                ? "Build draft estimate (answer the required questions)"
                : estimates.length
                  ? "Build another draft"
                  : "Build draft estimate"}
          </button>
        </>
      )}
      {buildError && <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.rust, marginTop: 6 }}>{buildError}</div>}
      {estimates.map((e) => (
        <div key={e.documentId} style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.ink, marginTop: 10 }}>
          Draft {e.fullName} · ${Number(e.price || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ·{" "}
          <a href={lead.jobtread.jobUrl} target="_blank" rel="noreferrer" style={{ color: COLORS.accent, fontWeight: 600 }}>
            Review in JobTread
          </a>
          {e.reviewedAt ? (
            <div style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>
              {e.deleted
                ? "Deleted in JobTread."
                : e.changes && e.changes.length
                  ? `Sent. You changed: ${e.changes.join("; ")}.`
                  : "Sent as drafted."}
            </div>
          ) : (
            <div style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>Not sent — review it and send it from JobTread when it looks right.</div>
          )}
        </div>
      ))}
    </ProfileSection>
  );
}

function VisitTimeFields({ piece, canEdit, onSave }) {
  const [hours, setHours] = useState(piece.estimatedHours == null ? "" : String(piece.estimatedHours));
  const [pickup, setPickup] = useState(!!piece.materialsPickupEnRoute);
  const [where, setWhere] = useState(piece.materialsPickupLocation || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    setHours(piece.estimatedHours == null ? "" : String(piece.estimatedHours));
    setPickup(!!piece.materialsPickupEnRoute);
    setWhere(piece.materialsPickupLocation || "");
  }, [piece.id, piece.estimatedHours, piece.materialsPickupEnRoute, piece.materialsPickupLocation]);

  const savedHours = piece.estimatedHours == null ? null : Number(piece.estimatedHours);
  const draftHours = hours.trim() === "" ? null : Number(hours);
  const dirty =
    draftHours !== savedHours || pickup !== !!piece.materialsPickupEnRoute || where.trim() !== (piece.materialsPickupLocation || "");
  const hoursOk = draftHours === null || (Number.isFinite(draftHours) && draftHours > 0 && draftHours <= 200);

  const save = async () => {
    if (!hoursOk || busy) return;
    setBusy(true);
    setErr("");
    try {
      await onSave(piece.id, {
        estimatedHours: draftHours,
        materialsPickupEnRoute: pickup,
        materialsPickupLocation: where.trim(),
      });
    } catch (e) {
      setErr(e.message || "Couldn't save that");
    } finally {
      setBusy(false);
    }
  };

  const title = [piece.label || "Visit", piece.crewName].filter(Boolean).join(" · ");
  const field = {
    width: "100%",
    boxSizing: "border-box",
    padding: "12px",
    borderRadius: 8,
    border: `1px solid ${COLORS.border}`,
    fontFamily: FONT_BODY,
    fontSize: 16,
    color: COLORS.ink,
  };

  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 14, color: COLORS.ink }}>{title}</div>
      {canEdit ? (
        <>
          <label style={{ display: "block", marginTop: 8, fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
            How many hours
            <input
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              inputMode="decimal"
              placeholder="1"
              style={{ ...field, marginTop: 4 }}
            />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10, minHeight: 44, fontFamily: FONT_BODY, fontSize: 15, color: COLORS.ink }}>
            <input type="checkbox" checked={pickup} onChange={(e) => setPickup(e.target.checked)} style={{ width: 22, height: 22 }} />
            Materials pickup on the way
          </label>
          {pickup && (
            <input
              value={where}
              onChange={(e) => setWhere(e.target.value)}
              placeholder="Where — e.g. ABC Supply in Syracuse"
              style={{ ...field, marginTop: 6 }}
            />
          )}
          {dirty && (
            <button type="button" onClick={save} disabled={busy || !hoursOk} style={{ ...addBtn, marginTop: 10, opacity: busy || !hoursOk ? 0.6 : 1 }}>
              {busy ? "Saving…" : "Save"}
            </button>
          )}
          {!hoursOk && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 6 }}>Use a number like 1 or 1.5.</div>}
          {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 6 }}>{err}</div>}
        </>
      ) : (
        <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, color: COLORS.ink, marginTop: 4, lineHeight: 1.45 }}>
          {piece.estimatedHours != null ? `${piece.estimatedHours} hr${piece.estimatedHours === 1 ? "" : "s"}` : "Hours not set"}
          {piece.materialsPickupEnRoute
            ? ` · Pickup on the way${piece.materialsPickupLocation ? `: ${piece.materialsPickupLocation}` : ""}`
            : ""}
        </div>
      )}
      <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: piece.customerNotifiedStale ? COLORS.rust : COLORS.muted, marginTop: 6 }}>
        {piece.customerNotifiedAt
          ? `Customer told ${fmtDateTime(piece.customerNotifiedAt)}`
          : piece.customerNotifiedStale
            ? `Dates changed since the customer was told${piece.customerNotifiedFor?.start ? ` (told ${fmtDate(piece.customerNotifiedFor.start)})` : ""}. Tell them again.`
            : "Customer hasn't been told yet"}
      </div>
    </div>
  );
}

function ProfileSection({ title, children, right }) {
  return (
    <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${COLORS.border}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <div style={photoSectionLabel}>{title}</div>
        {right}
      </div>
      {children}
    </div>
  );
}

// pops up over the profile when "Materials ordered" gets checked — deliberately
// not using useModalBackClose, since a back gesture would then close both this
// and the profile underneath it at once (both listen for the same popstate)
function MaterialsOrderedModal({ initial, suppliers, onAddSupplier, onSave, onCancel }) {
  const [supplier, setSupplier] = useState(initial?.supplier || "");
  const [availability, setAvailability] = useState(initial?.availability === "date" ? "date" : "immediate");
  const [availableDate, setAvailableDate] = useState(initial?.availableDate || "");
  const [addingSupplier, setAddingSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [addSupplierError, setAddSupplierError] = useState("");
  const canSave = supplier && (availability === "immediate" || availableDate);

  const saveNewSupplier = async () => {
    const name = newSupplierName.trim();
    if (!name) return;
    try {
      await onAddSupplier(name);
      setSupplier(name);
      setAddingSupplier(false);
      setNewSupplierName("");
      setAddSupplierError("");
    } catch (err) {
      setAddSupplierError(err.message || "Couldn't add that supplier — try again.");
    }
  };

  const choiceBtn = (active) => ({
    width: "100%",
    textAlign: "left",
    padding: "10px 12px",
    borderRadius: 8,
    border: `1.5px solid ${active ? COLORS.accent : COLORS.border}`,
    background: active ? "rgba(71,147,107,0.08)" : COLORS.surface,
    color: COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 14.5,
    fontWeight: active ? 700 : 500,
    cursor: "pointer",
  });

  return (
    <div style={{ ...modalOverlay, zIndex: 60 }} onClick={onCancel}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            Materials ordered
          </div>
          <button onClick={onCancel} style={iconBtnGhost} aria-label="Cancel">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>

        <div style={photoSectionLabel}>Which supplier?</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: addingSupplier ? 8 : 16 }}>
          {(suppliers || []).map((name) => (
            <button key={name} type="button" onClick={() => setSupplier(name)} style={choiceBtn(supplier === name)}>
              {name}
            </button>
          ))}
          {!addingSupplier && (
            <button type="button" onClick={() => setAddingSupplier(true)} style={{ ...choiceBtn(false), color: COLORS.accent, fontWeight: 700 }}>
              + Add a new supplier
            </button>
          )}
        </div>
        {addingSupplier && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 16 }}>
            <input
              autoFocus
              value={newSupplierName}
              onChange={(e) => setNewSupplierName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveNewSupplier()}
              placeholder="Supplier name"
              style={modalInput}
            />
            {addSupplierError && <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.rust }}>{addSupplierError}</div>}
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" onClick={saveNewSupplier} disabled={!newSupplierName.trim()} style={{ ...addBtn, flex: 1, justifyContent: "center", opacity: newSupplierName.trim() ? 1 : 0.5 }}>
                Add supplier
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingSupplier(false);
                  setNewSupplierName("");
                  setAddSupplierError("");
                }}
                style={{ ...addBtn, background: "#B8B0A0", justifyContent: "center" }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div style={photoSectionLabel}>When will it be available?</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <button type="button" onClick={() => setAvailability("immediate")} style={choiceBtn(availability === "immediate")}>
            Immediately
          </button>
          <button type="button" onClick={() => setAvailability("date")} style={choiceBtn(availability === "date")}>
            Specific date
          </button>
        </div>
        {availability === "date" && (
          <input
            type="date"
            value={availableDate}
            onChange={(e) => setAvailableDate(e.target.value)}
            style={{ ...modalInput, marginBottom: 10 }}
          />
        )}

        <button
          onClick={() =>
            canSave &&
            onSave({
              ordered: true,
              supplier,
              availability,
              availableDate: availability === "date" ? availableDate : "",
            })
          }
          disabled={!canSave}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 6, opacity: canSave ? 1 : 0.5 }}
        >
          Save
        </button>
      </div>
    </div>
  );
}

// Full job profile for one lead, opened by tapping a lead's name (or the "Job
// profile" button) on the board. Holds everything the PM works from — the
// instructions, materials, pick-ups on the way and special equipment — so
// none of it has to crowd the lead cards themselves.
function LeadProfileModal({
  lead,
  role,
  editable,
  onClose,
  onEditField,
  onEditStartDate,
  onSaveJobDetails,
  onSaveVisitNotes,
  onSaveEstimateBasics,
  onStartEstimate,
  onSaveTradeAnswers,
  onDraftEstimate,
  onUploadMedia,
  onDeleteMedia,
  onUpdateMediaMeasure,
  onCreateShare,
  onRevokeShare,
  onAddPayee,
  onEditPayee,
  onRemovePayee,
  onRecordPayment,
  onRemovePayment,
  mapsPreference,
  materialSuppliers,
  onAddMaterialSupplier,
}) {
  useModalBackClose(onClose);
  const details = jobDetailsOf(lead);
  const stage = STAGES.find((s) => s.key === lead.stage);
  const isWonOrLater = AT_OR_AFTER_WON_STAGES.has(lead.stage);
  const canEditStart = editable || (role === "viewer" && isWonOrLater);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(lead.name);
  const [editingReceived, setEditingReceived] = useState(false);
  const [receivedDraft, setReceivedDraft] = useState("");
  const [editingStart, setEditingStart] = useState(false);
  const [startDraft, setStartDraft] = useState(lead.startDate || "");
  const [instructionsDraft, setInstructionsDraft] = useState(details.instructions);
  const [materialsModalPayeeId, setMaterialsModalPayeeId] = useState(null);
  const [pickupText, setPickupText] = useState("");
  const [pickupWhere, setPickupWhere] = useState("Home Depot");
  const [addingPayee, setAddingPayee] = useState(false);
  const [editingPayee, setEditingPayee] = useState(null); // payee object | null
  const [payingPayee, setPayingPayee] = useState(null); // payee object | null
  const [subProfilePayeeId, setSubProfilePayeeId] = useState(null);
  const subProfilePayee = (lead.payees || []).find((p) => p.id === subProfilePayeeId) || null;
  // a nested modal (its own tap-outside-to-dismiss screen stacked on top of
  // this one) is already how those get closed — an edge swipe while one's
  // open would otherwise pop this profile's history entry too and close
  // both at once, since they'd share the same popstate event
  const [measuring, setMeasuring] = useState(false);
  const nestedModalOpen = !!(materialsModalPayeeId || addingPayee || editingPayee || payingPayee || subProfilePayeeId || measuring);
  useEdgeSwipeHistoryNav(!nestedModalOpen);

  // pick up a fresh server value (e.g. the owner edited on another device and
  // the board auto-refreshed) as long as there's no unsaved local edit
  const savedInstructionsRef = useRef(details.instructions);
  useEffect(() => {
    if (instructionsDraft === savedInstructionsRef.current) setInstructionsDraft(details.instructions);
    savedInstructionsRef.current = details.instructions;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [details.instructions]);
  const instructionsDirty = instructionsDraft.trim() !== details.instructions;

  const saveName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed) onEditField(lead.id, "name", trimmed);
    else setNameDraft(lead.name);
    setEditingName(false);
  };

  const openReceivedEdit = () => {
    const d = new Date(lead.createdAt);
    const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    setReceivedDraft(local.toISOString().slice(0, 10));
    setEditingReceived(true);
  };

  const saveReceived = () => {
    if (receivedDraft) onEditField(lead.id, "createdAt", new Date(receivedDraft + "T00:00:00").toISOString());
    setEditingReceived(false);
  };

  // same owner/viewer split as the board card's start date (LeadTicket saveStart)
  const saveStart = () => {
    if (role === "owner") onEditField(lead.id, "startDate", startDraft);
    else onEditStartDate(lead.id, startDraft);
    setEditingStart(false);
  };

  const saveInstructions = () => onSaveJobDetails(lead.id, { instructions: instructionsDraft.trim() });

  // per sub/PM, so ordering from one supplier for one person never implies
  // everyone else's materials are covered too
  const saveMaterialsByPayee = (payeeId, entry) =>
    onSaveJobDetails(lead.id, { materialsByPayee: { ...details.materialsByPayee, [payeeId]: entry } });

  const toggleOrderedForPayee = (payeeId) => {
    if (payeeMaterialsOf(details, payeeId).ordered) saveMaterialsByPayee(payeeId, EMPTY_PAYEE_MATERIALS);
    else setMaterialsModalPayeeId(payeeId);
  };

  const toggleSubProvidingForPayee = (payeeId) => {
    const current = payeeMaterialsOf(details, payeeId);
    saveMaterialsByPayee(payeeId, current.subProviding ? EMPTY_PAYEE_MATERIALS : { ...EMPTY_PAYEE_MATERIALS, subProviding: true });
  };

  const toggleEquipment = (key) => {
    const next = details.equipment.includes(key)
      ? details.equipment.filter((k) => k !== key)
      : [...details.equipment, key];
    onSaveJobDetails(lead.id, { equipment: next });
  };

  const togglePickup = (id) =>
    onSaveJobDetails(lead.id, {
      pickups: details.pickups.map((p) => (p.id === id ? { ...p, done: !p.done } : p)),
    });

  const removePickup = (id) => onSaveJobDetails(lead.id, { pickups: details.pickups.filter((p) => p.id !== id) });

  // one-tap device share sheet for a sub/PM's own PDF (customer, address,
  // their agreed amount, their instructions, every job photo) — same
  // fetch-blob-then-navigator.share pattern as the gallery's photo share.
  // navigator.share can refuse for reasons outside our control (platform
  // policy, a webview without share wired up, a previously-denied
  // permission) even when canShare() said yes — rather than surface that as
  // a failure, fall back to just opening the PDF, where the browser/OS's
  // own PDF viewer still has its own share button
  const sharePayeePdf = async (payee) => {
    const blob = await api.fetchPayeePdf(lead.id, payee.id);
    const safeName = payee.name.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "") || "sub";
    const file = new File([blob], `${safeName}-job-info.pdf`, { type: "application/pdf" });
    let shared = false;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        shared = true;
      } catch (e) {
        if (e.name === "AbortError") shared = true; // user backed out of the share sheet — not an error
      }
    }
    if (!shared) {
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  };

  const addPickup = () => {
    const text = pickupText.trim();
    if (!text) return;
    onSaveJobDetails(lead.id, {
      pickups: [...details.pickups, { id: (window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`), text, where: pickupWhere.trim(), done: false }],
    });
    setPickupText("");
  };

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={{ ...modalCard, maxWidth: 560, maxHeight: "94vh" }} onClick={(e) => e.stopPropagation()}>
        {/* header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            {!editingName ? (
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 20, color: COLORS.ink, wordBreak: "break-word" }}>
                  {lead.name}
                </div>
                {editable && (
                  <button
                    onClick={() => {
                      setNameDraft(lead.name);
                      setEditingName(true);
                    }}
                    style={iconBtnGhost}
                    aria-label="Edit name"
                  >
                    <Pencil size={14} color={COLORS.muted} />
                  </button>
                )}
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && saveName()}
                  style={{ ...inlineInput, fontFamily: FONT_DISPLAY, flex: 1, minWidth: 0 }}
                />
                <button onClick={saveName} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save name">
                  <Check size={18} color="#fff" />
                </button>
                <button onClick={() => setEditingName(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel name edit">
                  <X size={18} color="#fff" />
                </button>
              </div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
              {stage && (
                <span
                  style={{
                    fontFamily: FONT_UTIL,
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: "#fff",
                    background: stage.color,
                    borderRadius: 999,
                    padding: "2px 9px",
                  }}
                >
                  {stage.short}
                </span>
              )}
              <span style={{ fontFamily: FONT_UTIL, fontSize: 14, color: lead.job ? "#4A463D" : "#B8B0A0" }}>
                {lead.job || "No job set"}
              </span>
            </div>
          </div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close profile">
            <X size={20} color={COLORS.muted} />
          </button>
        </div>

        {/* quick contact links */}
        {(lead.phone || lead.address) && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 10 }}>
            {lead.phone && (
              <a href={`tel:${lead.phone}`} style={{ ...profileLinkBtn, display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none", fontSize: 14 }}>
                <Phone size={14} color={COLORS.accent} />
                {lead.phone}
              </a>
            )}
            {lead.address && (
              <a
                href={mapsHref(lead.address, mapsPreference)}
                style={{ ...profileLinkBtn, display: "inline-flex", alignItems: "center", gap: 4, textDecoration: "none", fontSize: 14 }}
              >
                <MapPin size={14} color={COLORS.accent} />
                {lead.address}
              </a>
            )}
          </div>
        )}

        {/* dates */}
        <div style={profileFieldRow}>
          <span style={profileFieldLabel}>Received</span>
          {!editingReceived ? (
            <>
              <span style={{ color: "#4A463D" }}>{fmtDateOnly(lead.createdAt)}</span>
              {editable && (
                <button onClick={openReceivedEdit} style={iconBtnGhost} aria-label="Edit received date">
                  <Pencil size={13} color={COLORS.muted} />
                </button>
              )}
            </>
          ) : (
            <>
              <input type="date" value={receivedDraft} onChange={(e) => setReceivedDraft(e.target.value)} style={inlineInput} />
              <button onClick={saveReceived} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save received date">
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingReceived(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel">
                <X size={18} color="#fff" />
              </button>
            </>
          )}
        </div>

        <div style={profileFieldRow}>
          <span style={profileFieldLabel}>Job start</span>
          {!editingStart ? (
            <>
              <span style={{ color: lead.startDate ? "#4A463D" : isWonOrLater ? COLORS.rust : "#B8B0A0" }}>
                {lead.startDate ? fmtDate(lead.startDate) : "not set"}
              </span>
              {canEditStart && (
                <button
                  onClick={() => {
                    setStartDraft(lead.startDate || "");
                    setEditingStart(true);
                  }}
                  style={iconBtnGhost}
                  aria-label="Edit job start date"
                >
                  <Pencil size={13} color={COLORS.muted} />
                </button>
              )}
            </>
          ) : (
            <>
              <input type="date" value={startDraft} onChange={(e) => setStartDraft(e.target.value)} style={inlineInput} />
              <button onClick={saveStart} style={{ ...iconBtn, background: COLORS.accent }} aria-label="Save job start date">
                <Check size={18} color="#fff" />
              </button>
              <button onClick={() => setEditingStart(false)} style={{ ...iconBtn, background: "#B8B0A0" }} aria-label="Cancel">
                <X size={18} color="#fff" />
              </button>
            </>
          )}
        </div>
        {lead.manager && (
          <div style={profileFieldRow}>
            <span style={profileFieldLabel}>Managed by</span>
            <span style={{ color: "#4A463D" }}>{lead.manager}</span>
          </div>
        )}
        <div style={{ fontFamily: FONT_BODY, fontSize: 12, color: COLORS.muted, marginTop: 6 }}>
          The PM gets a push at 8pm the night before a job starts, and at 7am with today's starts and jobs in progress.
        </div>

        {/* owner-only: the basics every estimate needs */}
        {editable && onSaveEstimateBasics && (
          <EstimateBasicsSection
            lead={lead}
            onSave={onSaveEstimateBasics}
            onEditField={onEditField}
            onStartEstimate={onStartEstimate}
          />
        )}
        {editable && lead.jobtread && onSaveTradeAnswers && (
          <TradeQuestionsSection lead={lead} onSave={onSaveTradeAnswers} onDraft={onDraftEstimate} />
        )}

        {/* instructions */}
        <ProfileSection title="Job notes">
          {editable ? (
            <>
              <textarea
                value={instructionsDraft}
                onChange={(e) => setInstructionsDraft(e.target.value)}
                placeholder="What needs to be done on this job — scope, colors, access notes, anything the crew should know…"
                style={{ ...modalTextarea, minHeight: 120, resize: "vertical" }}
              />
              {instructionsDirty && (
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <button onClick={saveInstructions} style={{ ...addBtn, flex: 1, justifyContent: "center" }}>
                    Save notes
                  </button>
                  <button
                    onClick={() => setInstructionsDraft(details.instructions)}
                    style={{ ...addBtn, background: "#B8B0A0", justifyContent: "center" }}
                  >
                    Discard
                  </button>
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                fontFamily: FONT_BODY,
                fontSize: 14.5,
                color: details.instructions ? COLORS.ink : "#B8B0A0",
                whiteSpace: "pre-wrap",
                lineHeight: 1.5,
              }}
            >
              {details.instructions || "No notes yet."}
            </div>
          )}
        </ProfileSection>

        {(["won", "scheduled", "progress", "completed"].includes(lead.stage) || (lead.pieces || []).length > 0) && (
          <ProfileSection title="Hours and pickup">
            {(lead.pieces || []).length === 0 ? (
              <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: "#B8B0A0" }}>
                This shows up once the job has a crew visit.
              </div>
            ) : (
              (lead.pieces || []).map((piece) => (
                <VisitTimeFields
                  key={piece.id}
                  piece={piece}
                  canEdit={editable || role === "viewer"}
                  onSave={(pieceId, patch) => onSaveVisitNotes(lead.id, pieceId, patch)}
                />
              ))
            )}
          </ProfileSection>
        )}

        {editable && (
          <ProfileSection
            title="Subs & PM payments"
            right={
              <button onClick={() => setAddingPayee(true)} style={profileLinkBtn}>
                + Add
              </button>
            }
          >
            {(lead.payees || []).length === 0 && (
              <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: "#B8B0A0" }}>
                Nobody added yet — tap "+ Add" for each sub or the PM being paid on this job.
              </div>
            )}
            {(lead.payees || []).map((payee) => (
              <PayeeRow key={payee.id} payee={payee} onOpenProfile={() => setSubProfilePayeeId(payee.id)} />
            ))}
          </ProfileSection>
        )}

        <ProfileSection title="House measurements">
          <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: COLORS.muted, marginBottom: 8 }}>
            Wall map from satellite plus photos of every side, sorted onto walls automatically.
          </div>
          <button style={addBtn} onClick={() => setMeasuring(true)}>
            Measure house
          </button>
        </ProfileSection>
        {measuring && <MeasureScreen lead={lead} editable={editable} onClose={() => setMeasuring(false)} />}

        <ProfileSection title="Job instruction photo and video references">
          <JobMediaGallery
            lead={lead}
            editable={editable}
            onUpload={(files, onProgress) => onUploadMedia(lead.id, files, onProgress)}
            onDelete={(mediaId) => onDeleteMedia(lead.id, mediaId)}
            onUpdateMeasure={(mediaId, measureData) => onUpdateMediaMeasure(lead.id, mediaId, measureData)}
          />
        </ProfileSection>

        {/* materials — one ordered/providing check-off per sub or PM on the
            job, so ordering for one person never reads as everyone covered */}
        <ProfileSection title="Materials">
          {!AT_OR_AFTER_WON_STAGES.has(lead.stage) ? (
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: "#B8B0A0" }}>
              Materials tracking opens once the job is won.
            </div>
          ) : (lead.payees || []).length === 0 ? (
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: "#B8B0A0" }}>
              {editable
                ? 'Add a sub or PM above (under "Subs & PM payments") to track materials for them.'
                : "No subs or PM added to this job yet."}
            </div>
          ) : (
            (lead.payees || []).map((payee) => (
              <PayeeMaterialsRow
                key={payee.id}
                payee={payee}
                materials={payeeMaterialsOf(details, payee.id)}
                editable
                onToggleOrdered={() => toggleOrderedForPayee(payee.id)}
                onToggleSubProviding={() => toggleSubProvidingForPayee(payee.id)}
              />
            ))
          )}
        </ProfileSection>

        {/* shopping list — items to grab on the way */}
        <ProfileSection title="Shopping list">
          {details.pickups.length === 0 && !editable && (
            <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: "#B8B0A0" }}>Nothing on the list.</div>
          )}
          {details.pickups.map((p) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <CheckRow checked={!!p.done} onToggle={() => togglePickup(p.id)}>
                <span style={{ textDecoration: p.done ? "line-through" : "none", color: p.done ? COLORS.muted : COLORS.ink }}>
                  {p.text}
                </span>
                {p.where && <span style={{ fontSize: 13, color: COLORS.muted }}> · {p.where}</span>}
              </CheckRow>
              {editable && (
                <button onClick={() => removePickup(p.id)} style={iconBtnGhost} aria-label={`Remove ${p.text}`}>
                  <Trash2 size={16} color="#9A9184" />
                </button>
              )}
            </div>
          ))}
          {editable && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
              <input
                value={pickupText}
                onChange={(e) => setPickupText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addPickup()}
                placeholder="What to grab, e.g. 4 tubes of caulk"
                style={modalInput}
              />
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  list="pickup-stores"
                  value={pickupWhere}
                  onChange={(e) => setPickupWhere(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addPickup()}
                  placeholder="Where (Home Depot, …)"
                  style={{ ...modalInput, flex: 1 }}
                />
                <datalist id="pickup-stores">
                  {PICKUP_STORES.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <button
                  onClick={addPickup}
                  disabled={!pickupText.trim()}
                  style={{ ...addBtn, opacity: pickupText.trim() ? 1 : 0.5 }}
                  aria-label="Add to shopping list"
                >
                  <Plus size={16} color="#fff" /> Add
                </button>
              </div>
            </div>
          )}
        </ProfileSection>

        {/* special equipment */}
        <ProfileSection title="Special equipment needed">
          {JOB_EQUIPMENT.map((item) => (
            <CheckRow key={item.key} checked={details.equipment.includes(item.key)} onToggle={() => toggleEquipment(item.key)}>
              {item.label}
            </CheckRow>
          ))}
        </ProfileSection>
      </div>

      {materialsModalPayeeId && (
        <MaterialsOrderedModal
          initial={null}
          suppliers={materialSuppliers}
          onAddSupplier={onAddMaterialSupplier}
          onCancel={() => setMaterialsModalPayeeId(null)}
          onSave={(materials) => {
            saveMaterialsByPayee(materialsModalPayeeId, materials);
            setMaterialsModalPayeeId(null);
          }}
        />
      )}

      {addingPayee && (
        <AddPayeeModal
          onCancel={() => setAddingPayee(false)}
          onSave={async (payee) => {
            await onAddPayee(lead.id, payee);
            setAddingPayee(false);
          }}
        />
      )}
      {editingPayee && (
        <AddPayeeModal
          initial={editingPayee}
          onCancel={() => setEditingPayee(null)}
          onSave={async (payee) => {
            await onEditPayee(lead.id, editingPayee.id, payee);
            setEditingPayee(null);
          }}
        />
      )}
      {payingPayee && (
        <RecordPaymentModal
          payee={payingPayee}
          onCancel={() => setPayingPayee(null)}
          onSave={async (payment) => {
            await onRecordPayment(lead.id, payingPayee.id, payment);
            setPayingPayee(null);
          }}
        />
      )}
      {subProfilePayee && (
        <SubProfileModal
          lead={lead}
          payee={subProfilePayee}
          onClose={() => setSubProfilePayeeId(null)}
          onEdit={() => setEditingPayee(subProfilePayee)}
          onRemove={() => {
            onRemovePayee(lead.id, subProfilePayee.id);
            setSubProfilePayeeId(null);
          }}
          onRecordPayment={() => setPayingPayee(subProfilePayee)}
          onRemovePayment={(paymentId) => onRemovePayment(lead.id, subProfilePayee.id, paymentId)}
          onSharePdf={() => sharePayeePdf(subProfilePayee)}
          onCreateShare={onCreateShare}
          onRevokeShare={onRevokeShare}
        />
      )}
    </div>
  );
}

// thumbnails + "Add photos/video" for the job instruction photo and video
// references. Either role can add
// (the PM may be the one on site); only the owner can delete, same as the
// warranty photos. Opens full-size in a lightbox that plays video inline.
// share-link create/copy/revoke row inside the profile — owner-only. The
// link opens a standalone unauthenticated page (SharePage) built for a
// subcontractor, showing just this job's instructions and photo/video
// references, nothing else on the board.
// Keep in sync with PAYMENT_METHODS in server/src/payeeTracking.js
const PAYMENT_METHODS = ["Cash", "Check", "Zelle", "Venmo", "PayPal", "Bank transfer", "Card", "Other"];
const PAYEE_ROLE_LABEL = { sub: "Sub", pm: "PM" };

function payeeTotals(payee) {
  const paid = (payee.payments || []).reduce((sum, p) => sum + p.amount, 0);
  const remaining = Math.max(0, payee.agreedAmount - paid);
  const status = paid <= 0 ? "unpaid" : paid >= payee.agreedAmount ? "paid" : "partial";
  return { paid, remaining, status };
}

const PAYEE_STATUS_STYLE = {
  unpaid: { label: "Unpaid", color: COLORS.rust },
  partial: { label: "Partially paid", color: COLORS.amber },
  paid: { label: "Paid in full", color: COLORS.accent },
};

function fmtPaymentMethod(payment) {
  return payment.method === "Other" && payment.methodOther ? payment.methodOther : payment.method;
}

// one payee's compact row within the profile's "Subs & PM payments" section
// — just the balance at a glance. Everything else (payment history,
// recording a payment, editing, instructions, sharing) lives one tap away
// in their own Sub Profile, so this list doesn't get crowded as more people
// are added to the job.
function PayeeRow({ payee, onOpenProfile }) {
  const { paid, remaining, status } = payeeTotals(payee);
  const statusStyle = PAYEE_STATUS_STYLE[status];

  return (
    <button
      onClick={onOpenProfile}
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
        width: "100%",
        textAlign: "left",
        background: "none",
        border: "none",
        borderBottom: `1px solid ${COLORS.border}`,
        padding: "10px 0",
        cursor: "pointer",
      }}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 15, color: COLORS.ink }}>{payee.name}</span>
          <span
            style={{
              fontFamily: FONT_UTIL,
              fontSize: 10.5,
              fontWeight: 700,
              color: COLORS.muted,
              border: `1px solid ${COLORS.border}`,
              borderRadius: 999,
              padding: "1px 7px",
            }}
          >
            {PAYEE_ROLE_LABEL[payee.role] || payee.role}
          </span>
        </div>
        <div style={{ fontFamily: FONT_UTIL, fontSize: 13, color: COLORS.muted, marginTop: 2 }}>
          {fmtCurrency(paid)} of {fmtCurrency(payee.agreedAmount)} paid
          {remaining > 0 && ` · ${fmtCurrency(remaining)} left`}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        <span style={{ fontFamily: FONT_UTIL, fontSize: 11.5, fontWeight: 700, color: statusStyle.color, whiteSpace: "nowrap" }}>
          {statusStyle.label}
        </span>
        <span style={{ ...profileLinkBtn, whiteSpace: "nowrap" }}>Sub Profile</span>
        <ChevronRight size={16} color={COLORS.muted} />
      </div>
    </button>
  );
}

// one sub/PM's materials row — mutually exclusive "ordered" (picks a
// supplier) vs. "sub providing" (bringing their own), so marking one person's
// order never reads as the whole job's materials being covered
function PayeeMaterialsRow({ payee, materials, onToggleOrdered, onToggleSubProviding, editable }) {
  return (
    <div style={{ padding: "8px 0", borderBottom: `1px solid ${COLORS.border}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
        <span style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 14.5, color: COLORS.ink }}>{payee.name}</span>
        <span
          style={{
            fontFamily: FONT_UTIL,
            fontSize: 10.5,
            fontWeight: 700,
            color: COLORS.muted,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 999,
            padding: "1px 7px",
          }}
        >
          {PAYEE_ROLE_LABEL[payee.role] || payee.role}
        </span>
      </div>
      <CheckRow checked={materials.ordered} onToggle={onToggleOrdered} disabled={!editable || materials.subProviding}>
        <span>Materials ordered</span>
        {materials.ordered && (
          <div style={{ fontSize: 13, color: COLORS.muted, marginTop: 2 }}>{materialsSummary(materials)}</div>
        )}
      </CheckRow>
      <CheckRow checked={materials.subProviding} onToggle={onToggleSubProviding} disabled={!editable || materials.ordered}>
        Sub providing materials
      </CheckRow>
    </div>
  );
}

// add-or-edit form for one payee — same fields either way, just seeded from
// `initial` when editing
function AddPayeeModal({ initial, onCancel, onSave }) {
  useModalBackClose(onCancel);
  const [name, setName] = useState(initial?.name || "");
  const [role, setRole] = useState(initial?.role || "sub");
  const [amount, setAmount] = useState(initial?.agreedAmount != null ? String(initial.agreedAmount) : "");
  const [instructions, setInstructions] = useState(initial?.instructions || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const canSave = name.trim() && parseFloat(amount) > 0;

  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      await onSave({ name: name.trim(), role, agreedAmount: parseFloat(amount), instructions: instructions.trim() });
    } catch (e) {
      setErr(e.message || "Couldn't save");
      setBusy(false);
    }
  };

  const roleBtn = (active) => ({
    flex: 1,
    textAlign: "center",
    padding: "10px 12px",
    borderRadius: 8,
    border: `1.5px solid ${active ? COLORS.accent : COLORS.border}`,
    background: active ? "rgba(71,147,107,0.08)" : COLORS.surface,
    color: COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 14.5,
    fontWeight: active ? 700 : 500,
    cursor: "pointer",
  });

  return (
    <div style={{ ...modalOverlay, zIndex: 60 }} onClick={onCancel}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            {initial ? "Edit payee" : "Add a sub or PM"}
          </div>
          <button onClick={onCancel} style={iconBtnGhost} aria-label="Cancel">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>

        <label style={modalLabel}>Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mike's Roofing" style={{ ...modalInput, marginBottom: 14 }} />

        <div style={photoSectionLabel}>Role</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <button type="button" onClick={() => setRole("sub")} style={roleBtn(role === "sub")}>
            Subcontractor
          </button>
          <button type="button" onClick={() => setRole("pm")} style={roleBtn(role === "pm")}>
            Project manager
          </button>
        </div>

        <label style={modalLabel}>Agreed amount ($)</label>
        <input
          type="number"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && canSave && save()}
          placeholder="0"
          style={{ ...modalInput, marginBottom: 14 }}
        />

        <label style={modalLabel}>Instructions for this sub/PM (optional)</label>
        <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.muted, marginBottom: 6 }}>
          Just what they need to know — this is what shows up on their shared PDF, not the full job instructions.
        </div>
        <textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="e.g. Stucco on north and east walls only, match existing texture…"
          style={{ ...modalTextarea, minHeight: 80, resize: "vertical" }}
        />

        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 10 }}>{err}</div>}

        <button
          onClick={save}
          disabled={!canSave || busy}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 16, opacity: canSave && !busy ? 1 : 0.5 }}
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

// requires a method and date every time — that's the whole point: no more
// payments that only exist as a vague memory of having sent them
function RecordPaymentModal({ payee, onCancel, onSave }) {
  useModalBackClose(onCancel);
  const { remaining } = payeeTotals(payee);
  const [amount, setAmount] = useState(remaining > 0 ? String(remaining) : "");
  const [method, setMethod] = useState("");
  const [methodOther, setMethodOther] = useState("");
  const [date, setDate] = useState(() => toDateInputValue(new Date()));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const canSave = parseFloat(amount) > 0 && method && (method !== "Other" || methodOther.trim()) && date;

  const save = async () => {
    setBusy(true);
    setErr("");
    try {
      await onSave({ amount: parseFloat(amount), method, methodOther: methodOther.trim(), date, note: note.trim() });
    } catch (e) {
      setErr(e.message || "Couldn't save that payment");
      setBusy(false);
    }
  };

  return (
    <div style={{ ...modalOverlay, zIndex: 60 }} onClick={onCancel}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>Record payment</div>
          <button onClick={onCancel} style={iconBtnGhost} aria-label="Cancel">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 14 }}>To {payee.name}</div>

        <label style={modalLabel}>Amount ($)</label>
        <input
          type="number"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          style={{ ...modalInput, marginBottom: 14 }}
        />

        <label style={modalLabel}>Method</label>
        <select value={method} onChange={(e) => setMethod(e.target.value)} style={{ ...modalInput, appearance: "auto", marginBottom: method === "Other" ? 10 : 14 }}>
          <option value="">Select a method…</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        {method === "Other" && (
          <input
            value={methodOther}
            onChange={(e) => setMethodOther(e.target.value)}
            placeholder="Describe the method"
            style={{ ...modalInput, marginBottom: 14 }}
          />
        )}

        <label style={modalLabel}>Date sent</label>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ ...modalInput, marginBottom: 14 }} />

        <label style={modalLabel}>Note (optional)</label>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. down payment" style={modalInput} />

        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 10 }}>{err}</div>}

        <button
          onClick={save}
          disabled={!canSave || busy}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 16, opacity: canSave && !busy ? 1 : 0.5 }}
        >
          {busy ? "Saving…" : "Save payment"}
        </button>
      </div>
    </div>
  );
}

// shown once, right after a job moves to Scheduled — add any subs and/or
// the PM being paid on this job, and what they're agreed to be paid.
// Skippable; more payees can always be added later from the profile.
function PayeesPromptModal({ leadName, onAdd, onDone }) {
  useModalBackClose(onDone);
  const [rows, setRows] = useState([{ name: "", role: "sub", amount: "" }]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const updateRow = (i, patch) => setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((prev) => [...prev, { name: "", role: "sub", amount: "" }]);
  const removeRow = (i) => setRows((prev) => prev.filter((_, idx) => idx !== i));

  const save = async () => {
    const valid = rows.filter((r) => r.name.trim() && parseFloat(r.amount) > 0);
    if (valid.length === 0) {
      onDone();
      return;
    }
    setBusy(true);
    setErr("");
    try {
      for (const r of valid) {
        await onAdd({ name: r.name.trim(), role: r.role, agreedAmount: parseFloat(r.amount) });
      }
      onDone();
    } catch (e) {
      setErr(e.message || "Couldn't save — try again");
      setBusy(false);
    }
  };

  const roleBtn = (active) => ({
    padding: "6px 10px",
    borderRadius: 7,
    border: `1.5px solid ${active ? COLORS.accent : COLORS.border}`,
    background: active ? "rgba(71,147,107,0.08)" : COLORS.surface,
    color: COLORS.ink,
    fontFamily: FONT_BODY,
    fontSize: 12.5,
    fontWeight: active ? 700 : 500,
    cursor: "pointer",
  });

  return (
    <div style={modalOverlay} onClick={onDone}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            Who's getting paid on this job?
          </div>
          <button onClick={onDone} style={iconBtnGhost} aria-label="Skip">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 14 }}>
          {leadName} was just scheduled. Add any subs and/or the PM you've agreed to pay, and how much — you'll mark
          payments off as you send them.
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {rows.map((r, i) => (
            <div key={i} style={{ paddingBottom: 12, borderBottom: rows.length > 1 ? `1px solid ${COLORS.border}` : "none" }}>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                  value={r.name}
                  onChange={(e) => updateRow(i, { name: e.target.value })}
                  placeholder="Name"
                  style={{ ...modalInput, flex: 1 }}
                />
                {rows.length > 1 && (
                  <button onClick={() => removeRow(i)} aria-label="Remove row" style={iconBtnGhost}>
                    <X size={16} color="#9A9184" />
                  </button>
                )}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" onClick={() => updateRow(i, { role: "sub" })} style={roleBtn(r.role === "sub")}>
                  Sub
                </button>
                <button type="button" onClick={() => updateRow(i, { role: "pm" })} style={roleBtn(r.role === "pm")}>
                  PM
                </button>
                <input
                  type="number"
                  inputMode="decimal"
                  value={r.amount}
                  onChange={(e) => updateRow(i, { amount: e.target.value })}
                  placeholder="Agreed amount $"
                  style={{ ...modalInput, flex: 1 }}
                />
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={addRow}
          style={{
            marginTop: 10,
            background: "none",
            border: "none",
            padding: 0,
            fontFamily: FONT_BODY,
            fontSize: 13,
            fontWeight: 600,
            color: COLORS.accent,
            cursor: "pointer",
          }}
        >
          + Add another
        </button>

        {err && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 13, marginTop: 10 }}>{err}</div>}

        <button
          onClick={save}
          disabled={busy}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 16, opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          onClick={onDone}
          style={{
            marginTop: 10,
            width: "100%",
            background: "transparent",
            border: "none",
            fontFamily: FONT_BODY,
            fontSize: 13,
            fontWeight: 600,
            color: COLORS.muted,
            cursor: "pointer",
            textAlign: "center",
          }}
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}

function ShareLinkControl({ lead, onCreate, onRevoke }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  const shareUrl = lead.shareToken ? `${window.location.origin}/share/${lead.shareToken}` : "";

  const run = async (action) => {
    setBusy(true);
    setErr("");
    try {
      await action();
    } catch (e) {
      setErr(e.message || "Couldn't update the share link");
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard API can be unavailable — the link is still selectable by
      // hand from the input below
    }
  };

  if (!shareUrl) {
    return (
      <>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 10 }}>
          Creates a link anyone can open without signing in — just this job's instructions and photo/video
          references, nothing else on the board.
        </div>
        <button
          onClick={() => run(() => onCreate(lead.id))}
          disabled={busy}
          style={{ ...addBtn, width: "100%", justifyContent: "center", opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "Creating…" : "Create share link"}
        </button>
        {err && <div style={{ marginTop: 8, fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.rust }}>{err}</div>}
      </>
    );
  }

  return (
    <>
      <div style={{ display: "flex", gap: 8 }}>
        <input readOnly value={shareUrl} style={{ ...modalInput, flex: 1, fontSize: 12 }} onClick={(e) => e.target.select()} />
        <button onClick={copyLink} style={{ ...iconBtn, background: COLORS.accent, flexShrink: 0 }} aria-label="Copy share link">
          <Check size={18} color="#fff" />
        </button>
      </div>
      {copied && (
        <div style={{ color: COLORS.accent, fontFamily: FONT_BODY, fontSize: 12.5, marginTop: 6 }}>Link copied.</div>
      )}
      <button
        onClick={() => run(() => onRevoke(lead.id))}
        disabled={busy}
        style={{
          marginTop: 10,
          background: "none",
          border: "none",
          padding: 0,
          fontFamily: FONT_BODY,
          fontSize: 12.5,
          color: COLORS.rust,
          cursor: busy ? "default" : "pointer",
          textDecoration: "underline",
          opacity: busy ? 0.6 : 1,
        }}
      >
        {busy ? "Working…" : "Turn off this link"}
      </button>
      {err && <div style={{ marginTop: 8, fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.rust }}>{err}</div>}
    </>
  );
}

// everything specific to one sub/PM, out of the way of the rest of the job
// profile: their balance and payment history, their own instructions, and
// the two ways to hand them their info — a PDF or the job's no-login share
// link (the only place that link lives now; it used to have its own section
// on the main profile).
function SubProfileModal({ lead, payee, onClose, onEdit, onRemove, onRecordPayment, onRemovePayment, onSharePdf, onCreateShare, onRevokeShare }) {
  useModalBackClose(onClose);
  const [confirmDel, setConfirmDel] = useState(false);
  const [sharingPdf, setSharingPdf] = useState(false);
  const [pdfErr, setPdfErr] = useState("");
  const { paid, remaining, status } = payeeTotals(payee);
  const statusStyle = PAYEE_STATUS_STYLE[status];
  const payments = payee.payments || [];

  const sharePdf = async () => {
    setSharingPdf(true);
    setPdfErr("");
    try {
      await onSharePdf();
    } catch (e) {
      if (e.name !== "AbortError") setPdfErr(e.message || "Couldn't share that PDF — try again.");
    } finally {
      setSharingPdf(false);
    }
  };

  return (
    <div style={{ ...modalOverlay, zIndex: 58 }} onClick={onClose}>
      <div style={{ ...modalCard, maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 19, color: COLORS.ink }}>{payee.name}</div>
            <span
              style={{
                fontFamily: FONT_UTIL,
                fontSize: 10.5,
                fontWeight: 700,
                color: COLORS.muted,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 999,
                padding: "1px 7px",
              }}
            >
              {PAYEE_ROLE_LABEL[payee.role] || payee.role}
            </span>
          </div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close sub profile">
            <X size={20} color={COLORS.muted} />
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
          <div style={{ fontFamily: FONT_UTIL, fontSize: 13.5, color: COLORS.muted }}>
            {fmtCurrency(paid)} of {fmtCurrency(payee.agreedAmount)} paid
            {remaining > 0 && ` · ${fmtCurrency(remaining)} left`}
          </div>
          <span style={{ fontFamily: FONT_UTIL, fontSize: 11.5, fontWeight: 700, color: statusStyle.color }}>
            {statusStyle.label}
          </span>
        </div>

        {payments.length > 0 && (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 4 }}>
            {payments.map((p) => (
              <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                <span style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: "#4A463D" }}>
                  {fmtDate(p.date)} · {fmtPaymentMethod(p)} · {fmtCurrency(p.amount)}
                  {p.note ? ` · ${p.note}` : ""}
                </span>
                <button onClick={() => onRemovePayment(p.id)} aria-label="Remove payment" style={{ ...iconBtnGhost, width: 24, height: 24, flexShrink: 0 }}>
                  <X size={12} color="#9A9184" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button onClick={onRecordPayment} style={{ ...actionBtn, background: COLORS.accent, color: "#fff" }}>
            Record payment
          </button>
          <button onClick={onEdit} aria-label="Edit payee" style={iconBtnGhost}>
            <Pencil size={15} color={COLORS.muted} />
          </button>
          <button onClick={() => setConfirmDel(true)} aria-label="Remove payee" style={iconBtnGhost}>
            <Trash2 size={15} color="#9A9184" />
          </button>
        </div>

        <ProfileSection title="Instructions for this sub/PM">
          <div
            style={{
              fontFamily: FONT_BODY,
              fontSize: 14,
              color: payee.instructions ? COLORS.ink : "#B8B0A0",
              whiteSpace: "pre-wrap",
              lineHeight: 1.5,
            }}
          >
            {payee.instructions || 'Nothing written yet — tap the pencil above to add some.'}
          </div>
        </ProfileSection>

        <ProfileSection title="Share">
          <button
            onClick={sharePdf}
            disabled={sharingPdf}
            style={{ ...addBtn, width: "100%", justifyContent: "center", marginBottom: 10, opacity: sharingPdf ? 0.6 : 1 }}
          >
            <ShareIcon size={16} color="#fff" /> {sharingPdf ? "Preparing…" : "Share PDF"}
          </button>
          {pdfErr && <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.rust, marginBottom: 10 }}>{pdfErr}</div>}
          <ShareLinkControl lead={lead} onCreate={onCreateShare} onRevoke={onRevokeShare} />
        </ProfileSection>

        {confirmDel && (
          <DeleteConfirmModal
            label="payee"
            itemName={payee.name}
            onConfirm={() => {
              setConfirmDel(false);
              onRemove();
              onClose();
            }}
            onCancel={() => setConfirmDel(false)}
          />
        )}
      </div>
    </div>
  );
}

// Shared by any "Add photo(s)" flow that wants a real progress bar instead
// of a static "Uploading…" — tracks bytes sent via the onProgress callback
// threaded through api.js's XHR-based uploads (fetch has no upload-progress
// event), and derives a rough time-remaining estimate from bytes sent so
// far vs. elapsed time. Used by JobMediaGallery and WarrantyPhotos.
function useUploadProgress() {
  const [upload, setUpload] = useState(null); // { loaded, total, startedAt } | null
  const start = () => setUpload({ loaded: 0, total: null, startedAt: Date.now() });
  const onProgress = ({ loaded, total }) => setUpload((prev) => (prev ? { ...prev, loaded, total } : prev));
  const stop = () => setUpload(null);
  return { upload, start, onProgress, stop };
}

function fmtEta(seconds) {
  if (seconds == null || !isFinite(seconds) || seconds < 1) return "almost done";
  if (seconds < 60) return `~${Math.ceil(seconds)}s left`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `~${m}m ${s}s left`;
}

function UploadProgressBar({ upload }) {
  if (!upload || !upload.total) return null;
  const pct = Math.min(100, Math.round((upload.loaded / upload.total) * 100));
  const elapsed = (Date.now() - upload.startedAt) / 1000;
  const rate = upload.loaded / Math.max(elapsed, 0.001);
  const remaining = rate > 0 ? (upload.total - upload.loaded) / rate : null;
  return (
    <div style={{ marginTop: 8 }}>
      <div
        style={{
          height: 6,
          borderRadius: 3,
          background: COLORS.surfaceMuted,
          border: `1px solid ${COLORS.border}`,
          overflow: "hidden",
        }}
      >
        <div style={{ height: "100%", width: `${pct}%`, background: COLORS.accent, borderRadius: 3 }} />
      </div>
      <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 4 }}>
        {pct}% · {fmtEta(remaining)}
      </div>
    </div>
  );
}

// preview strip only — every thumbnail opens the same full gallery page
// (grid + Select Photos/trash/share); there's deliberately no delete
// affordance here or on a single photo's full-screen view, only inside the
// gallery's select mode
const JOB_MEDIA_PREVIEW_COUNT = 8;

function JobMediaGallery({ lead, editable, onUpload, onDelete, onUpdateMeasure }) {
  const inputRef = useRef(null);
  const { upload, start, onProgress, stop } = useUploadProgress();
  const busy = !!upload;
  const [err, setErr] = useState("");
  const [galleryOpen, setGalleryOpen] = useState(false);
  const media = lead.media || [];
  const overflow = media.length - JOB_MEDIA_PREVIEW_COUNT;

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setErr("");
    start();
    try {
      await onUpload(files, onProgress);
    } catch (uploadErr) {
      setErr(uploadErr.message || "Couldn't upload those files");
    } finally {
      stop();
    }
  };

  const thumb = { width: 76, height: 76, objectFit: "cover", borderRadius: 8, border: `1px solid ${COLORS.border}`, display: "block" };

  return (
    <div>
      {media.length === 0 ? (
        <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: "#B8B0A0", marginBottom: 8 }}>
          No photos or video yet.
        </div>
      ) : (
        <button
          onClick={() => setGalleryOpen(true)}
          aria-label="View all photos and video"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 10,
            padding: 0,
            border: "none",
            background: "none",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          {media.slice(0, JOB_MEDIA_PREVIEW_COUNT).map((m, i) => {
            const isLastVisible = i === JOB_MEDIA_PREVIEW_COUNT - 1 && overflow > 0;
            return (
              <div key={m.id} style={{ position: "relative", width: 76, height: 76 }}>
                {m.kind === "video" ? (
                  <>
                    {/* #t=0.1 nudges iOS into rendering a first-frame poster */}
                    <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" style={{ ...thumb, background: "#000" }} />
                    <span
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#fff",
                        fontSize: 22,
                        textShadow: "0 1px 4px rgba(0,0,0,0.6)",
                      }}
                    >
                      ▶
                    </span>
                  </>
                ) : (
                  <img src={m.url} alt="Job photo" style={thumb} />
                )}
                {isLastVisible && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      borderRadius: 8,
                      background: "rgba(0,0,0,0.5)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 700,
                      fontSize: 16,
                      color: "#fff",
                    }}
                  >
                    +{overflow}
                  </div>
                )}
              </div>
            );
          })}
        </button>
      )}

      <input ref={inputRef} type="file" accept="image/*,video/*" multiple onChange={handleFiles} style={{ display: "none" }} />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        style={{
          ...actionBtn,
          background: "transparent",
          color: COLORS.accent,
          border: `1px solid ${COLORS.border}`,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Camera size={14} color={COLORS.accent} />
        {busy ? "Uploading…" : "Add photo or video reference"}
      </button>
      {busy && <UploadProgressBar upload={upload} />}
      {err && <div style={{ marginTop: 6, fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.rust }}>{err}</div>}

      {galleryOpen && (
        <MediaGalleryPage
          items={media}
          editable={editable}
          title="Job Instruction Photos & Video"
          onClose={() => setGalleryOpen(false)}
          onDeleteMany={async (ids) => {
            for (const id of ids) await onDelete(id);
          }}
          onUpdateMeasure={onUpdateMeasure}
        />
      )}
    </div>
  );
}

// Full-screen gallery page, styled after the iPhone Photos app: a grid of
// thumbnails (pinch, or ctrl/trackpad-pinch, to resize them), "Select
// Photos" to enter multi-select (checkmarks + a trash/share bar), and
// tapping a single thumbnail (outside select mode) opens a swipeable
// full-screen viewer with no delete control on it — deleting only ever
// happens from this page's select mode, never off a single photo/video.
const GALLERY_MIN_COLUMNS = 2;
const GALLERY_MAX_COLUMNS = 6;
const GALLERY_DEFAULT_COLUMNS = 3;

function MediaGalleryPage({ items, editable, title, onClose, onDeleteMany, onUpdateMeasure }) {
  useModalBackClose(onClose);
  const gridRef = useRef(null); // the scrolling container (touch/wheel listeners)
  const gridInnerRef = useRef(null); // the actual CSS grid (gets the live transform)
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [columns, setColumns] = useState(GALLERY_DEFAULT_COLUMNS);
  const [viewerIndex, setViewerIndex] = useState(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareErr, setShareErr] = useState("");

  // While this page is open, stop the browser's own page-zoom from grabbing
  // the pinch gesture — without this, a two-finger pinch could zoom the
  // whole viewport (including whatever's behind this fixed-position page)
  // instead of just resizing the grid. touchmove's preventDefault alone
  // isn't reliable enough for this on every mobile browser, so the viewport
  // meta tag is temporarily locked too, restored the moment this page
  // closes.
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]');
    const original = meta?.getAttribute("content");
    if (meta) meta.setAttribute("content", `${original}, maximum-scale=1, user-scalable=no`);

    // Safari fires its own gesturestart/gesturechange for pinch, separate
    // from touch events, and ignores touchmove's preventDefault for it
    const preventGesture = (e) => e.preventDefault();
    document.addEventListener("gesturestart", preventGesture);
    document.addEventListener("gesturechange", preventGesture);

    return () => {
      if (meta && original) meta.setAttribute("content", original);
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
    };
  }, []);

  // Pinch-to-zoom (touch) and ctrl+wheel (trackpad/mouse) resize the grid.
  // The live gesture only applies a CSS transform directly via the DOM ref
  // (no React re-render, no grid-template-columns relayout mid-gesture) so
  // resizing tracks your fingers smoothly frame by frame; only once you let
  // go does it commit the new column count and the grid actually relays out
  // — same two-step feel as the iPhone Photos app's own pinch zoom.
  useEffect(() => {
    const el = gridRef.current;
    const inner = gridInnerRef.current;
    if (!el || !inner) return;
    let pinch = null; // { startDist, startColumns, liveScale } | null

    const dist = (touches) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        inner.style.transition = "none";
        pinch = { startDist: dist(e.touches), startColumns: columns, liveScale: 1 };
      }
    };
    const onTouchMove = (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const scale = dist(e.touches) / pinch.startDist;
      pinch.liveScale = scale;
      // fingers spreading apart (scale > 1) = zoom in = bigger tiles; clamp
      // the visual stretch so it can't be dragged into something absurd
      inner.style.transform = `scale(${Math.min(2.2, Math.max(0.5, scale))})`;
    };
    const settle = () => {
      if (!pinch) return;
      const finalScale = pinch.liveScale;
      const next = Math.min(GALLERY_MAX_COLUMNS, Math.max(GALLERY_MIN_COLUMNS, Math.round(pinch.startColumns / finalScale)));
      inner.style.transition = "transform 180ms ease-out";
      inner.style.transform = "scale(1)";
      setColumns(next);
      pinch = null;
    };
    const onTouchEnd = (e) => {
      if (e.touches.length < 2) settle();
    };
    const onWheel = (e) => {
      if (!e.ctrlKey) return; // trackpad pinch and ctrl+scroll both arrive as this
      e.preventDefault();
      inner.style.transition = "transform 120ms ease-out";
      setColumns((c) => Math.min(GALLERY_MAX_COLUMNS, Math.max(GALLERY_MIN_COLUMNS, c + (e.deltaY > 0 ? 1 : -1))));
    };

    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("wheel", onWheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columns]);

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const exitSelect = () => {
    setSelecting(false);
    setSelectedIds(new Set());
  };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteMany([...selectedIds]);
      setConfirmBulkDelete(false);
      exitSelect();
    } finally {
      setDeleting(false);
    }
  };

  // device share sheet (AirDrop, Messages, save to Photos, etc.) — the same
  // one-tap "share" gesture as the iPhone Photos app. Falls back to a
  // message on browsers without it (desktop Chrome, mainly) rather than
  // failing silently.
  const shareSelected = async () => {
    setShareErr("");
    setSharing(true);
    try {
      const chosen = items.filter((m) => selectedIds.has(m.id));
      const files = await Promise.all(
        chosen.map(async (m) => {
          const res = await fetch(m.url);
          const blob = await res.blob();
          const name = m.url.split("/").pop() || m.id;
          return new File([blob], name, { type: blob.type });
        })
      );
      if (navigator.canShare && navigator.canShare({ files })) {
        await navigator.share({ files });
      } else {
        setShareErr("Sharing isn't supported in this browser.");
      }
    } catch (e) {
      if (e.name !== "AbortError") setShareErr(e.message || "Couldn't share those files — try again.");
    } finally {
      setSharing(false);
    }
  };

  const hasSelection = selectedIds.size > 0;

  return (
    <div style={{ position: "fixed", inset: 0, background: COLORS.bg, zIndex: 70, display: "flex", flexDirection: "column" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "14px 14px",
          borderBottom: `1px solid ${COLORS.border}`,
          background: COLORS.surface,
          flexShrink: 0,
        }}
      >
        {selecting ? (
          <button onClick={exitSelect} style={galleryHeaderBtn}>
            Cancel
          </button>
        ) : (
          <button onClick={onClose} aria-label="Close" style={iconBtnGhost}>
            <X size={20} color={COLORS.muted} />
          </button>
        )}
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 700,
            fontSize: 14.5,
            color: COLORS.ink,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            flex: 1,
            textAlign: "center",
          }}
        >
          {selecting ? `${selectedIds.size} Selected` : title}
        </div>
        {editable ? (
          <button onClick={() => setSelecting(true)} disabled={selecting} style={{ ...galleryHeaderBtn, opacity: selecting ? 0 : 1 }}>
            Select Photos
          </button>
        ) : (
          <div style={{ width: 1 }} />
        )}
      </div>

      <div ref={gridRef} style={{ flex: 1, overflowY: "auto", padding: 2, touchAction: "pan-y" }}>
        {items.length === 0 ? (
          <div style={{ padding: 24, textAlign: "center", fontFamily: FONT_BODY, fontSize: 14, color: COLORS.muted }}>
            No photos or video yet.
          </div>
        ) : (
          <div
            ref={gridInnerRef}
            style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 2, transformOrigin: "center top" }}
          >
            {items.map((m, i) => {
              const isSelected = selectedIds.has(m.id);
              return (
                <button
                  key={m.id}
                  onClick={() => (selecting ? toggleSelect(m.id) : setViewerIndex(i))}
                  aria-label={m.kind === "video" ? "Play video" : "View photo"}
                  style={{
                    position: "relative",
                    aspectRatio: "1",
                    padding: 0,
                    border: "none",
                    background: "none",
                    cursor: "pointer",
                    overflow: "hidden",
                    display: "block",
                  }}
                >
                  {m.kind === "video" ? (
                    <video
                      src={`${m.url}#t=0.1`}
                      muted
                      playsInline
                      preload="metadata"
                      style={{ width: "100%", height: "100%", objectFit: "cover", background: "#000", display: "block" }}
                    />
                  ) : (
                    <img src={m.url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  )}
                  {m.kind === "video" && (
                    <span
                      style={{
                        position: "absolute",
                        bottom: 4,
                        right: 4,
                        color: "#fff",
                        fontSize: 14,
                        textShadow: "0 1px 3px rgba(0,0,0,0.7)",
                      }}
                    >
                      ▶
                    </span>
                  )}
                  {selecting && (
                    <span
                      style={{
                        position: "absolute",
                        top: 5,
                        right: 5,
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        border: `2px solid ${isSelected ? COLORS.accent : "#fff"}`,
                        background: isSelected ? COLORS.accent : "rgba(0,0,0,0.3)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {isSelected && <Check size={12} color="#fff" strokeWidth={3} />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {selecting && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 28px calc(10px + env(safe-area-inset-bottom))",
            borderTop: `1px solid ${COLORS.border}`,
            background: COLORS.surface,
            flexShrink: 0,
          }}
        >
          <button
            onClick={() => hasSelection && setConfirmBulkDelete(true)}
            disabled={!hasSelection}
            aria-label="Delete selected"
            style={{ ...iconBtnGhost, opacity: hasSelection ? 1 : 0.35 }}
          >
            <Trash2 size={22} color={COLORS.rust} />
          </button>
          <button
            onClick={() => hasSelection && !sharing && shareSelected()}
            disabled={!hasSelection || sharing}
            aria-label="Share selected"
            style={{ ...iconBtnGhost, opacity: hasSelection && !sharing ? 1 : 0.35 }}
          >
            <ShareIcon size={22} color={COLORS.accent} />
          </button>
        </div>
      )}
      {shareErr && (
        <div style={{ padding: "0 16px 10px", fontFamily: FONT_BODY, fontSize: 12.5, color: COLORS.rust, textAlign: "center" }}>
          {shareErr}
        </div>
      )}

      {confirmBulkDelete && (
        <DeleteMediaConfirmModal
          count={selectedIds.size}
          onConfirm={deleting ? undefined : confirmDelete}
          onCancel={() => !deleting && setConfirmBulkDelete(false)}
        />
      )}

      {viewerIndex !== null && (
        <MediaViewer
          items={items}
          initialIndex={viewerIndex}
          editable={editable}
          onClose={() => setViewerIndex(null)}
          onUpdateMeasure={onUpdateMeasure}
        />
      )}
    </div>
  );
}

// single-photo/video full-screen view, swipe left/right (native scroll-snap,
// so it's a real touch gesture, not buttons) to move between adjacent
// items. No delete control here by design — deleting only happens from the
// gallery grid's Select Photos mode.
// Perspective-correct photo ruler. Calibrate against one rectangle of known
// real-world size in the photo (a door, a brick, a siding panel) by tapping
// its 4 corners in order — top-left, top-right, bottom-right, bottom-left —
// and typing its real width/height. That gives four point correspondences
// (image pixel -> real-world inches), enough to solve a homography: the
// exact transform for "one flat surface viewed at an angle," which is what
// actually accounts for converging lines/perspective (a single reference
// line can't — it only knows the scale at its own distance from the
// camera). Any two points tapped on that SAME flat surface afterward can
// then be measured accurately; points on a different plane (the roof vs.
// the wall, something sticking out like a gutter) won't be, since a single
// 2D photo has no way to know depth for a surface it wasn't calibrated
// against — this is a real limitation of measuring from one photo, not a
// bug to fix.
function solveLinear8x8(A, b) {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const pv = M[col][col];
    if (Math.abs(pv) < 1e-10) continue; // near-degenerate (collinear/duplicate corners) — caller sanity-checks results
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col] / pv;
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  return M.map((row, i) => (Math.abs(row[i]) < 1e-10 ? 0 : row[n] / row[i]));
}

function computeHomography(src, dst) {
  const A = [];
  const B = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i];
    const [X, Y] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -x * X, -y * X]);
    B.push(X);
    A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y]);
    B.push(Y);
  }
  const h = solveLinear8x8(A, B);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

function applyHomography(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  if (!w) return [0, 0];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

// distance in inches between two normalized (0..1) image points, given a
// { corners: [4 points], realWidth, realHeight } calibration
function measureDistanceInches(calibration, a, b) {
  if (!calibration) return null;
  const dst = [
    [0, 0],
    [calibration.realWidth, 0],
    [calibration.realWidth, calibration.realHeight],
    [0, calibration.realHeight],
  ];
  const H = computeHomography(calibration.corners, dst);
  const [ax, ay] = applyHomography(H, a[0], a[1]);
  const [bx, by] = applyHomography(H, b[0], b[1]);
  const d = Math.hypot(bx - ax, by - ay);
  return Number.isFinite(d) ? d : null;
}

function fmtInches(n) {
  if (n == null || !Number.isFinite(n) || n < 0) return "—";
  if (n < 12) return `${n.toFixed(1)}"`;
  const feet = Math.floor(n / 12);
  const inches = n - feet * 12;
  return `${feet}'${inches.toFixed(1)}"`;
}

function newMeasureId() {
  return window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
}

function MediaViewer({ items, initialIndex, editable, onClose, onUpdateMeasure }) {
  useModalBackClose(onClose);
  const rootRef = useRef(null);
  const trackRef = useRef(null);
  const zoomedRef = useRef(false); // is the currently-active photo pinch-zoomed right now
  const [current, setCurrent] = useState(initialIndex);
  const [measuring, setMeasuring] = useState(false);
  const measuringRef = useRef(false);
  useEffect(() => {
    measuringRef.current = measuring;
  }, [measuring]);
  // leaving a photo (swipe) also leaves measuring mode on it — reopening it
  // resumes read-only, with whatever was saved still shown
  useEffect(() => {
    setMeasuring(false);
  }, [current]);

  useLayoutEffect(() => {
    const el = trackRef.current;
    if (el) el.scrollLeft = initialIndex * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // fresh photo — its zoom already reset via ZoomableImage's own `active`
  // effect, and any leftover pull-to-dismiss styling from a cancelled drag
  // on the previous photo is cleared too
  useEffect(() => {
    zoomedRef.current = false;
    if (rootRef.current) {
      rootRef.current.style.transition = "";
      rootRef.current.style.opacity = "1";
    }
  }, [current]);

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== current) setCurrent(i);
  };

  // Pull straight down on a photo to dismiss the viewer, like the iPhone
  // Photos app — only while not pinch-zoomed (zoomedRef), and only once a
  // drag clearly reads as vertical-and-downward rather than the
  // horizontal swipe-between-photos gesture, so the two never fight over
  // the same touch. The photo follows your finger and the page behind it
  // fades in as you pull; letting go past the threshold finishes the
  // dismiss, otherwise it springs back.
  useEffect(() => {
    const track = trackRef.current;
    const root = rootRef.current;
    if (!track || !root) return;
    const DISMISS_THRESHOLD = 110;
    let drag = null; // { startX, startY, dy, locked: "vertical" | "horizontal" | null } | null

    const onTouchStart = (e) => {
      if (e.touches.length !== 1 || zoomedRef.current || measuringRef.current) {
        drag = null;
        return;
      }
      drag = { startX: e.touches[0].clientX, startY: e.touches[0].clientY, dy: 0, locked: null };
    };
    const onTouchMove = (e) => {
      if (!drag || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - drag.startX;
      const dy = e.touches[0].clientY - drag.startY;
      if (!drag.locked) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; // not enough movement yet to tell
        // downward and more vertical than horizontal = dismiss; anything
        // else (including dragging up) is left alone entirely
        drag.locked = dy > 0 && Math.abs(dy) > Math.abs(dx) ? "vertical" : "horizontal";
        if (drag.locked === "horizontal") {
          drag = null;
          return;
        }
      }
      e.preventDefault();
      drag.dy = dy;
      const panel = track.children[current];
      if (panel) panel.style.transform = `translateY(${dy}px)`;
      root.style.opacity = String(Math.max(0.4, 1 - dy / 400));
    };
    const onTouchEnd = () => {
      if (!drag || drag.locked !== "vertical") {
        drag = null;
        return;
      }
      const panel = track.children[current];
      if (drag.dy > DISMISS_THRESHOLD) {
        if (panel) {
          panel.style.transition = "transform 180ms ease-in";
          panel.style.transform = `translateY(${window.innerHeight}px)`;
        }
        root.style.transition = "opacity 180ms ease-in";
        root.style.opacity = "0";
        setTimeout(onClose, 180);
      } else {
        if (panel) {
          panel.style.transition = "transform 180ms ease-out";
          panel.style.transform = "translateY(0px)";
        }
        root.style.transition = "opacity 180ms ease-out";
        root.style.opacity = "1";
      }
      drag = null;
    };

    track.addEventListener("touchstart", onTouchStart, { passive: true });
    track.addEventListener("touchmove", onTouchMove, { passive: false });
    track.addEventListener("touchend", onTouchEnd, { passive: true });
    track.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      track.removeEventListener("touchstart", onTouchStart);
      track.removeEventListener("touchmove", onTouchMove);
      track.removeEventListener("touchend", onTouchEnd);
      track.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [current, onClose]);

  return (
    <div ref={rootRef} style={{ position: "fixed", inset: 0, background: "#000", zIndex: 80, display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: 14, flexShrink: 0, gap: 8 }}>
        <button onClick={onClose} aria-label="Close" style={{ ...iconBtnGhost, background: "rgba(255,255,255,0.12)" }}>
          <X size={20} color="#fff" />
        </button>
        {items.length > 1 && !measuring && (
          <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: "rgba(255,255,255,0.8)" }}>
            {current + 1} of {items.length}
          </div>
        )}
        {editable && items[current]?.kind !== "video" ? (
          <button
            onClick={() => setMeasuring((v) => !v)}
            aria-label={measuring ? "Done measuring" : "Measure"}
            style={{
              ...iconBtnGhost,
              background: measuring ? COLORS.accent : "rgba(255,255,255,0.12)",
              width: "auto",
              padding: "0 12px",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Ruler size={16} color="#fff" />
            <span style={{ fontFamily: FONT_BODY, fontSize: 13, fontWeight: 600, color: "#fff" }}>
              {measuring ? "Done" : "Measure"}
            </span>
          </button>
        ) : (
          <div style={{ width: 34 }} />
        )}
      </div>
      <div
        ref={trackRef}
        onScroll={handleScroll}
        style={{
          flex: 1,
          display: "flex",
          overflowX: measuring ? "hidden" : "auto",
          scrollSnapType: "x mandatory",
          WebkitOverflowScrolling: "touch",
        }}
      >
        {items.map((m) => (
          <div
            key={m.id}
            style={{
              flex: "0 0 100%",
              scrollSnapAlign: "start",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 8,
              boxSizing: "border-box",
            }}
          >
            {m.kind === "video" ? (
              <video src={m.url} controls playsInline style={{ maxWidth: "100%", maxHeight: "100%" }} />
            ) : (
              <ZoomableImage
                src={m.url}
                active={m === items[current]}
                onZoomChange={(z) => {
                  zoomedRef.current = z;
                }}
                measuring={measuring && m === items[current]}
                measureData={m.measureData}
                onSaveMeasureData={onUpdateMeasure ? (next) => onUpdateMeasure(m.id, next) : undefined}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Pinch (or double-tap) to zoom into a single photo, then drag to pan around
// while zoomed — standard photo-viewer behavior. At 1x (not zoomed), a
// single finger is left alone so the surrounding track's native swipe-
// between-photos keeps working; preventDefault only kicks in for an actual
// pinch, or a one-finger drag once already zoomed in, so the two gestures
// never fight each other. Resets to 1x the moment you swipe to a different
// photo (`active` goes false), so each photo starts fresh.
const ZOOM_MIN = 1;
const ZOOM_MAX = 4;
const ZOOM_DOUBLE_TAP = 2.5;

const CALIBRATION_STEPS = ["top-left", "top-right", "bottom-right", "bottom-left"];
const MEASURE_ACCENT = "#FFB020";

function ZoomableImage({ src, active, onZoomChange, measuring, measureData, onSaveMeasureData }) {
  const wrapRef = useRef(null);
  const stageRef = useRef(null); // gets the pinch/pan transform — img + overlay move together
  const imgRef = useRef(null);
  const state = useRef({ scale: 1, x: 0, y: 0 });
  const wasZoomedRef = useRef(false);
  const [box, setBox] = useState(null); // {left, top, width, height} of the rendered image within wrap, contain-fit, independent of any zoom transform

  const data = measureData || { calibration: null, measurements: [] };
  const [calibrating, setCalibrating] = useState(false);
  const [pendingPoints, setPendingPoints] = useState([]);
  const [calibForm, setCalibForm] = useState(null); // { corners } once 4 tapped, awaiting real-world size
  const [labelForm, setLabelForm] = useState(null); // { a, b } once 2 tapped, awaiting an optional label
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const apply = (withTransition) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.transition = withTransition ? "transform 180ms ease-out" : "none";
    stage.style.transform = `translate(${state.current.x}px, ${state.current.y}px) scale(${state.current.scale})`;
    const isZoomed = state.current.scale > 1.02;
    if (isZoomed !== wasZoomedRef.current) {
      wasZoomedRef.current = isZoomed;
      onZoomChange?.(isZoomed);
    }
  };

  const reset = (withTransition) => {
    state.current = { scale: 1, x: 0, y: 0 };
    apply(withTransition);
  };

  useEffect(() => {
    if (!active) reset(false);
  }, [active]);

  // entering measure mode always starts from a clean 1x view — tap
  // coordinates are computed against the untransformed image box, and
  // leaving it clears any in-progress point sequence
  useEffect(() => {
    if (measuring) {
      reset(false);
      setCalibrating(!data.calibration);
    } else {
      setCalibrating(false);
    }
    setPendingPoints([]);
    setCalibForm(null);
    setLabelForm(null);
    setSaveErr("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measuring]);

  // the displayed image's box within wrap, independent of the live zoom
  // transform (computed from natural size + container size, not from
  // getBoundingClientRect, which would bake in whatever scale is current) —
  // this is what both the <img> and its measurement overlay are positioned
  // against, so they always land in exactly the same place
  const computeBox = () => {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    if (!wrap || !img || !img.naturalWidth) return;
    const cw = wrap.clientWidth;
    const ch = wrap.clientHeight;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const scale = Math.min(cw / iw, ch / ih);
    const width = iw * scale;
    const height = ih * scale;
    setBox({ left: (cw - width) / 2, top: (ch - height) / 2, width, height });
  };
  useEffect(() => {
    computeBox();
    window.addEventListener("resize", computeBox);
    return () => window.removeEventListener("resize", computeBox);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let mode = null; // "pinch" | "pan" | null
    let start = null;

    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

    const beginPan = (touch) => {
      mode = "pan";
      start = { x: touch.clientX, y: touch.clientY, ox: state.current.x, oy: state.current.y };
    };

    const onTouchStart = (e) => {
      if (measuring) {
        mode = null;
        return;
      }
      if (e.touches.length === 2) {
        e.preventDefault();
        mode = "pinch";
        start = { dist: dist(e.touches), mid: mid(e.touches), scale: state.current.scale, x: state.current.x, y: state.current.y };
      } else if (e.touches.length === 1 && state.current.scale > 1.02) {
        // only steal the single-finger gesture once already zoomed in —
        // otherwise leave it alone so swipe-between-photos still works
        e.preventDefault();
        beginPan(e.touches[0]);
      } else {
        mode = null;
      }
    };
    const onTouchMove = (e) => {
      if (mode === "pinch" && e.touches.length === 2) {
        e.preventDefault();
        const scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, start.scale * (dist(e.touches) / start.dist)));
        const m = mid(e.touches);
        state.current.scale = scale;
        state.current.x = start.x + (m.x - start.mid.x);
        state.current.y = start.y + (m.y - start.mid.y);
        apply(false);
      } else if (mode === "pan" && e.touches.length === 1) {
        e.preventDefault();
        state.current.x = start.ox + (e.touches[0].clientX - start.x);
        state.current.y = start.oy + (e.touches[0].clientY - start.y);
        apply(false);
      }
    };
    const onTouchEnd = (e) => {
      if (e.touches.length === 1 && mode === "pinch") {
        // dropped from two fingers to one mid-pinch — keep going as a pan
        // if still zoomed, otherwise let go entirely
        if (state.current.scale > 1.02) beginPan(e.touches[0]);
        else mode = null;
        return;
      }
      if (e.touches.length === 0) {
        mode = null;
        // pinched back down past ~1x — snap cleanly to exactly 1x instead
        // of leaving it at some slightly-off scale
        if (state.current.scale < 1.05) reset(true);
      }
    };

    wrap.addEventListener("touchstart", onTouchStart, { passive: false });
    wrap.addEventListener("touchmove", onTouchMove, { passive: false });
    wrap.addEventListener("touchend", onTouchEnd, { passive: true });
    wrap.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      wrap.removeEventListener("touchstart", onTouchStart);
      wrap.removeEventListener("touchmove", onTouchMove);
      wrap.removeEventListener("touchend", onTouchEnd);
      wrap.removeEventListener("touchcancel", onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measuring]);

  const lastTapRef = useRef(0);

  const placePoint = (e) => {
    if (!box) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left - box.left) / box.width));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top - box.top) / box.height));
    const next = [...pendingPoints, [x, y]];
    if (calibrating) {
      if (next.length === 4) {
        setCalibForm({ corners: next });
        setPendingPoints([]);
      } else {
        setPendingPoints(next);
      }
    } else if (next.length === 2) {
      setLabelForm({ a: next[0], b: next[1] });
      setPendingPoints([]);
    } else {
      setPendingPoints(next);
    }
  };

  const handleClick = (e) => {
    if (measuring) {
      placePoint(e);
      return;
    }
    const now = Date.now();
    const isDoubleTap = now - lastTapRef.current < 300;
    lastTapRef.current = now;
    if (!isDoubleTap) return;
    if (state.current.scale > 1.02) reset(true);
    else {
      state.current = { scale: ZOOM_DOUBLE_TAP, x: 0, y: 0 };
      apply(true);
    }
  };

  const save = async (next) => {
    setSaving(true);
    setSaveErr("");
    try {
      await onSaveMeasureData?.(next);
    } catch (err) {
      setSaveErr(err.message || "Couldn't save — try again");
      setSaving(false);
      return false;
    }
    setSaving(false);
    return true;
  };

  const submitCalibration = async (realWidth, realHeight) => {
    const ok = await save({ ...data, calibration: { corners: calibForm.corners, realWidth, realHeight } });
    if (ok) {
      setCalibForm(null);
      setCalibrating(false);
    }
  };

  const submitMeasurement = async (label) => {
    const measurement = { id: newMeasureId(), a: labelForm.a, b: labelForm.b, label, createdAt: new Date().toISOString() };
    const ok = await save({ ...data, measurements: [...data.measurements, measurement] });
    if (ok) setLabelForm(null);
  };

  const deleteMeasurement = async (id) => {
    setConfirmDeleteId(null);
    await save({ ...data, measurements: data.measurements.filter((m) => m.id !== id) });
  };

  const showOverlay = box && (data.calibration || data.measurements.length > 0 || pendingPoints.length > 0);
  const stepLabel = calibrating
    ? `Tap the ${CALIBRATION_STEPS[Math.min(pendingPoints.length, 3)]} corner of your reference (${pendingPoints.length}/4)`
    : `Tap 2 points to measure between (${pendingPoints.length}/2)`;

  return (
    <div ref={wrapRef} onClick={handleClick} style={{ width: "100%", height: "100%", position: "relative", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <div ref={stageRef} style={{ position: "relative", width: "100%", height: "100%" }}>
        <img
          ref={imgRef}
          src={src}
          alt=""
          onLoad={computeBox}
          style={{ maxWidth: "100%", maxHeight: "100%", width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        />
        {showOverlay && (
          <svg
            style={{ position: "absolute", left: box.left, top: box.top, width: box.width, height: box.height, pointerEvents: "none" }}
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
          >
            {data.calibration && (
              <polygon
                points={data.calibration.corners.map((c) => c.join(",")).join(" ")}
                fill="rgba(71,147,107,0.10)"
                stroke={COLORS.accent}
                strokeWidth={0.003}
              />
            )}
            {data.measurements.map((m) => {
              const dist = measureDistanceInches(data.calibration, m.a, m.b);
              const mid = [(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2];
              return (
                <g key={m.id}>
                  <line x1={m.a[0]} y1={m.a[1]} x2={m.b[0]} y2={m.b[1]} stroke={MEASURE_ACCENT} strokeWidth={0.004} />
                  <circle cx={m.a[0]} cy={m.a[1]} r={0.012} fill={MEASURE_ACCENT} />
                  <circle cx={m.b[0]} cy={m.b[1]} r={0.012} fill={MEASURE_ACCENT} />
                  <circle cx={mid[0]} cy={mid[1]} r={0.02} fill="#fff" stroke={MEASURE_ACCENT} strokeWidth={0.003} />
                </g>
              );
            })}
            {pendingPoints.map((p, i) => (
              <circle key={i} cx={p[0]} cy={p[1]} r={0.014} fill="#fff" stroke={COLORS.accent} strokeWidth={0.004} />
            ))}
            {pendingPoints.length === 2 && (
              <line x1={pendingPoints[0][0]} y1={pendingPoints[0][1]} x2={pendingPoints[1][0]} y2={pendingPoints[1][1]} stroke="#fff" strokeWidth={0.003} strokeDasharray="0.012 0.012" />
            )}
            {calibForm &&
              calibForm.corners.map((c, i) => {
                const next = calibForm.corners[(i + 1) % 4];
                return <line key={i} x1={c[0]} y1={c[1]} x2={next[0]} y2={next[1]} stroke={COLORS.accent} strokeWidth={0.004} strokeDasharray="0.012 0.012" />;
              })}
          </svg>
        )}
      </div>

      {measuring && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            top: 8,
            left: 8,
            right: 8,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              background: "rgba(0,0,0,0.65)",
              color: "#fff",
              fontFamily: FONT_BODY,
              fontSize: 12.5,
              padding: "7px 12px",
              borderRadius: 8,
              textAlign: "center",
              pointerEvents: "auto",
            }}
          >
            {stepLabel}
            {!calibrating && data.calibration && (
              <button
                onClick={() => {
                  setCalibrating(true);
                  setPendingPoints([]);
                }}
                style={{ display: "block", margin: "4px auto 0", background: "none", border: "none", color: MEASURE_ACCENT, fontFamily: FONT_BODY, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
              >
                Recalibrate
              </button>
            )}
          </div>
        </div>
      )}

      {measuring && !calibForm && !labelForm && data.measurements.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "absolute",
            left: 8,
            right: 8,
            bottom: 8,
            maxHeight: "40%",
            overflowY: "auto",
            background: "rgba(0,0,0,0.65)",
            borderRadius: 10,
            padding: 8,
          }}
        >
          {data.measurements.map((m) => (
            <div key={m.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "5px 4px", gap: 8 }}>
              <div style={{ minWidth: 0, overflow: "hidden" }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 14, color: MEASURE_ACCENT }}>
                  {fmtInches(measureDistanceInches(data.calibration, m.a, m.b))}
                </span>
                {m.label && (
                  <span style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: "rgba(255,255,255,0.8)", marginLeft: 8 }}>{m.label}</span>
                )}
              </div>
              <button onClick={() => setConfirmDeleteId(m.id)} aria-label="Delete measurement" style={{ ...iconBtnGhost, flexShrink: 0 }}>
                <Trash2 size={15} color="rgba(255,255,255,0.7)" />
              </button>
            </div>
          ))}
        </div>
      )}

      {calibForm && (
        <CalibrationForm
          saving={saving}
          error={saveErr}
          onCancel={() => {
            setCalibForm(null);
            setSaveErr("");
          }}
          onSave={submitCalibration}
        />
      )}
      {labelForm && (
        <MeasurementLabelForm
          distance={fmtInches(measureDistanceInches(data.calibration, labelForm.a, labelForm.b))}
          saving={saving}
          error={saveErr}
          onCancel={() => {
            setLabelForm(null);
            setSaveErr("");
          }}
          onSave={submitMeasurement}
        />
      )}
      {confirmDeleteId && (
        <div onClick={(e) => e.stopPropagation()}>
          <DeleteMediaConfirmModal kind="measurement" onConfirm={() => deleteMeasurement(confirmDeleteId)} onCancel={() => setConfirmDeleteId(null)} />
        </div>
      )}
    </div>
  );
}

// after tapping the 4 corners of a known-size rectangle — asks for its real
// width/height, then hands back a homography-ready calibration
function CalibrationForm({ saving, error, onCancel, onSave }) {
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const canSave = parseFloat(width) > 0 && parseFloat(height) > 0;
  return (
    <div style={measureFormOverlay} onClick={(e) => e.stopPropagation()}>
      <div style={measureFormCard}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 15, color: COLORS.ink, marginBottom: 10 }}>
          How big is that, in real life?
        </div>
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <div style={{ flex: 1 }}>
            <label style={{ ...modalLabel, marginTop: 0 }}>Width (in)</label>
            <input autoFocus type="number" inputMode="decimal" value={width} onChange={(e) => setWidth(e.target.value)} placeholder="36" style={modalInput} />
          </div>
          <div style={{ flex: 1 }}>
            <label style={{ ...modalLabel, marginTop: 0 }}>Height (in)</label>
            <input type="number" inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} placeholder="80" style={modalInput} />
          </div>
        </div>
        {error && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 12.5, marginBottom: 8 }}>{error}</div>}
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onCancel} disabled={saving} style={{ ...roleOption, flex: 1, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}>
            <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Retry corners</span>
          </button>
          <button
            onClick={() => canSave && onSave(parseFloat(width), parseFloat(height))}
            disabled={!canSave || saving}
            style={{ ...addBtn, flex: 1, justifyContent: "center", opacity: canSave && !saving ? 1 : 0.5 }}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// after tapping 2 points — shows the computed distance and an optional
// label ("window width") before saving the measurement
function MeasurementLabelForm({ distance, saving, error, onCancel, onSave }) {
  const [label, setLabel] = useState("");
  return (
    <div style={measureFormOverlay} onClick={(e) => e.stopPropagation()}>
      <div style={measureFormCard}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 20, color: MEASURE_ACCENT, marginBottom: 6 }}>{distance}</div>
        <label style={{ ...modalLabel, marginTop: 0 }}>What is this? (optional)</label>
        <input
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onSave(label.trim())}
          placeholder="e.g. window width"
          style={{ ...modalInput, marginBottom: 10 }}
        />
        {error && <div style={{ color: COLORS.rust, fontFamily: FONT_BODY, fontSize: 12.5, marginBottom: 8 }}>{error}</div>}
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onCancel} disabled={saving} style={{ ...roleOption, flex: 1, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}>
            <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Discard</span>
          </button>
          <button onClick={() => onSave(label.trim())} disabled={saving} style={{ ...addBtn, flex: 1, justifyContent: "center", opacity: saving ? 0.6 : 1 }}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

const measureFormOverlay = {
  position: "absolute",
  inset: 0,
  background: "rgba(0,0,0,0.4)",
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "center",
  padding: 16,
  boxSizing: "border-box",
};

const measureFormCard = {
  background: COLORS.surface,
  borderRadius: 14,
  padding: 16,
  width: "100%",
  maxWidth: 380,
};



// small summary + entry point shown at the bottom of each board card, so the
// profile's contents are discoverable without living on the card itself
function JobProfileButton({ lead, onOpen }) {
  const details = jobDetailsOf(lead);
  const chips = [];
  if (AT_OR_AFTER_WON_STAGES.has(lead.stage)) {
    const payees = lead.payees || [];
    if (payees.length === 0) {
      chips.push({ text: "Materials not ordered", color: COLORS.rust });
    } else {
      const covered = payees.filter((p) => {
        const m = payeeMaterialsOf(details, p.id);
        return m.ordered || m.subProviding;
      }).length;
      chips.push(
        covered === payees.length
          ? { text: "Materials covered", color: COLORS.accent }
          : { text: `Materials covered ${covered}/${payees.length}`, color: covered === 0 ? COLORS.rust : COLORS.amber }
      );
    }
  }
  if (details.instructions) chips.push({ text: "Instructions", color: COLORS.muted });
  const mediaCount = (lead.media || []).length;
  if (mediaCount) chips.push({ text: `${mediaCount} reference photo${mediaCount === 1 ? "" : "s"}/video`, color: COLORS.muted });
  const openPickups = details.pickups.filter((p) => !p.done).length;
  if (openPickups) chips.push({ text: `${openPickups} to pick up`, color: COLORS.amber });
  if (details.equipment.length) chips.push({ text: `${details.equipment.length} equipment`, color: COLORS.muted });
  const owed = (lead.payees || []).reduce((sum, p) => sum + payeeTotals(p).remaining, 0);
  if (owed > 0 && AT_OR_AFTER_COMPLETED_STAGES.has(lead.stage)) chips.push({ text: `${fmtCurrency(owed)} owed`, color: COLORS.rust });

  return (
    <button
      onClick={onOpen}
      style={{
        marginTop: 12,
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 8,
        flexWrap: "wrap",
        padding: "9px 10px",
        borderRadius: 8,
        border: `1px solid ${COLORS.border}`,
        background: COLORS.surfaceMuted,
        cursor: "pointer",
        textAlign: "left",
      }}
    >
      <ListChecks size={16} color={COLORS.accent} />
      <span style={{ fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 700, color: COLORS.ink }}>Job profile</span>
      {chips.map((c) => (
        <span key={c.text} style={{ fontFamily: FONT_UTIL, fontSize: 11.5, fontWeight: 600, color: c.color }}>
          · {c.text}
        </span>
      ))}
      <ChevronRight size={16} color={COLORS.muted} style={{ marginLeft: "auto" }} />
    </button>
  );
}

const AT_OR_AFTER_WON_STAGES = new Set(["won", "scheduled", "progress", "completed", "paid"]);
const AT_OR_AFTER_COMPLETED_STAGES = new Set(["completed", "paid"]);

// same shape as DeleteConfirmModal, but photos/videos have no meaningful
// name to quote — used by both the job-profile media gallery and warranty
// photos, so deleting either always requires a confirm tap first
// `count` (>1) is for a multi-select bulk delete from the gallery grid;
// otherwise `kind` ("photo"/"video") describes the single item
function DeleteMediaConfirmModal({ kind, count, onConfirm, onCancel }) {
  useModalBackClose(onCancel);
  return (
    <div style={{ ...modalOverlay, alignItems: "center", padding: 20, boxSizing: "border-box" }} onClick={onCancel}>
      <div style={{ ...modalCard, borderRadius: 20, border: `1px solid ${COLORS.border}`, maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink, marginBottom: 8 }}>
          {count > 1 ? `Delete ${count} items?` : `Delete this ${kind}?`}
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
          This can't be undone from here.
        </div>
        <button
          onClick={onConfirm}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 14, background: COLORS.rust }}
        >
          Delete
        </button>
        <button
          onClick={onCancel}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
        </button>
      </div>
    </div>
  );
}

function DeleteConfirmModal({ label, itemName, onConfirm, onCancel }) {
  useModalBackClose(onCancel);
  return (
    <div style={{ ...modalOverlay, alignItems: "center", padding: 20, boxSizing: "border-box" }} onClick={onCancel}>
      <div style={{ ...modalCard, borderRadius: 20, border: `1px solid ${COLORS.border}`, maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink, marginBottom: 8 }}>
          Delete {label} "{itemName}"?
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
          This can't be undone from here.
        </div>
        <button
          onClick={onConfirm}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 14, background: COLORS.rust }}
        >
          Delete
        </button>
        <button
          onClick={onCancel}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
        </button>
      </div>
    </div>
  );
}

function LeadMoreMenu({ lead, onMove }) {
  const [open, setOpen] = useState(false);
  const prevStage = previousStageFor(lead);
  const prevLabel = prevStage ? STAGES.find((s) => s.key === prevStage)?.short || prevStage : null;
  // switch an existing lead into (or back out of) the insurance bucket
  const canMoveToInsurance = lead.stage === "new" || lead.stage === "bid";
  const canMoveOutOfInsurance = lead.stage === "insurance";
  if (!prevStage && !canMoveToInsurance && !canMoveOutOfInsurance) return null;

  return (
    <div style={{ position: "relative" }}>
      <button onClick={() => setOpen((v) => !v)} style={iconBtnGhost} aria-label="More options">
        <MoreVertical size={18} color="#9A9184" />
      </button>
      {open && (
        <>
          <div style={moreMenuScrim} onClick={() => setOpen(false)} />
          <div style={moreMenuPopover}>
            {prevStage && (
              <button
                onClick={() => {
                  onMove(lead.id, prevStage, undefined, true);
                  setOpen(false);
                }}
                style={moreMenuItem}
              >
                Move back to {prevLabel}
              </button>
            )}
            {canMoveToInsurance && (
              <button
                onClick={() => {
                  onMove(lead.id, "insurance");
                  setOpen(false);
                }}
                style={moreMenuItem}
              >
                Move to Insurance
              </button>
            )}
            {canMoveOutOfInsurance && (
              <button
                onClick={() => {
                  onMove(lead.id, "new", undefined, true);
                  setOpen(false);
                }}
                style={moreMenuItem}
              >
                Not insurance — move to New
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const BACKDATE_THRESHOLD_DAYS = 7;

// "won", "completed", and "paid" all stamp a date used for weekly/monthly
// stats, time-to-complete math, and the archive's month grouping — moving a
// long-backlogged lead into any of them without checking would silently
// misdate it to today.
function priorDateFor(lead, stage) {
  if (stage === "won") return lead.createdAt;
  if (stage === "completed") return lead.startDate || lead.wonAt || lead.createdAt;
  if (stage === "paid") return lead.wonAt || lead.createdAt;
  return null;
}

// logs a touch (call/text/email) while a lead sits in "new" or "bid" — a
// running tally rather than a fixed checklist, since there's no set number
// of follow-ups; each tap just adds one more dated entry. Expandable so a
// misclick can be undone without losing the rest of the count.
function FollowUpSection({ lead, onLog, onRemove }) {
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const followUps = lead.followUps || [];

  const log = async () => {
    setBusy(true);
    try {
      await onLog();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <button
          onClick={log}
          disabled={busy}
          style={{ ...actionBtn, background: "transparent", color: COLORS.accent, border: `1px solid ${COLORS.accent}`, opacity: busy ? 0.6 : 1 }}
        >
          <Phone size={13} />
          Log follow-up
        </button>
        {followUps.length > 0 && (
          <button
            onClick={() => setExpanded((v) => !v)}
            style={{ ...actionBtn, background: "transparent", color: "#6B6558", border: "1px solid #D8D2C2" }}
          >
            {followUps.length} follow-up{followUps.length === 1 ? "" : "s"}
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        )}
      </div>
      {expanded && followUps.length > 0 && (
        <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
          {[...followUps]
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            .map((f) => (
              <div
                key={f.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontFamily: FONT_UTIL,
                  fontSize: 12.5,
                  color: COLORS.muted,
                  padding: "4px 8px",
                  background: COLORS.surfaceMuted,
                  borderRadius: 6,
                }}
              >
                {fmtDateTime(f.createdAt)}
                <button
                  onClick={() => onRemove(f.id)}
                  style={{ background: "transparent", border: "none", padding: 2, cursor: "pointer", display: "flex" }}
                  aria-label="Remove follow-up"
                >
                  <X size={13} color={COLORS.muted} />
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function ActionRow({ lead, onMove, onOpenReport, settings, editable }) {
  const [confirmStage, setConfirmStage] = useState(null);
  const [pendingCompleteDate, setPendingCompleteDate] = useState(null);
  const [showWorkDays, setShowWorkDays] = useState(false);

  const startWorkDaysStep = (completedDateStr) => {
    setPendingCompleteDate(completedDateStr);
    setShowWorkDays(true);
  };

  const handleClick = (target) => {
    const prior = priorDateFor(lead, target);
    if (prior) {
      const days = (Date.now() - new Date(prior).getTime()) / 86400000;
      if (days > BACKDATE_THRESHOLD_DAYS) {
        setConfirmStage(target);
        return;
      }
    }
    if (target === "completed") {
      startWorkDaysStep(null);
      return;
    }
    onMove(lead.id, target);
  };

  const defaultWorkDays = () => {
    const completedDateStr = pendingCompleteDate || toDateInputValue(new Date());
    if (!lead.startDate) return 1;
    const calculated = businessDaysBetween(lead.startDate, `${completedDateStr}T00:00:00.000Z`);
    return calculated != null && calculated > 0 ? calculated : 1;
  };

  const btn = (label, target, kind = "primary") => (
    <button
      key={target}
      onClick={() => handleClick(target)}
      style={{
        ...actionBtn,
        background: kind === "primary" ? COLORS.accent : "transparent",
        color: kind === "primary" ? COLORS.surface : "#6B6558",
        border: kind === "primary" ? "none" : "1px solid #D8D2C2",
      }}
    >
      {label} {kind === "primary" && <ArrowRight size={12} />}
    </button>
  );

  let actions = [];
  switch (lead.stage) {
    case "new":
      actions = [btn("Bid sent", "bid")];
      break;
    case "insurance":
      // moves on by checking "Job won" in the checklist above
      actions = [];
      break;
    case "bid":
      actions = [btn("Won", "won")];
      break;
    case "lost":
      actions = lead.insurance
        ? [btn("Reopen as insurance", "insurance", "secondary")]
        : [btn("Reopen as new", "new", "secondary")];
      break;
    case "won":
      actions = [btn("Scheduled", "scheduled")];
      break;
    case "scheduled":
      actions = [btn("Start job", "progress")];
      break;
    case "progress":
      actions = [btn("Mark complete", "completed")];
      break;
    case "completed":
      actions = [btn("Mark paid", "paid")];
      break;
    case "paid":
      actions = [];
      break;
    default:
      actions = [];
  }

  // a lead can fall through at any point — even after it's won or the job's
  // underway — so "Lost" is available from every stage except the two
  // endpoints: already-lost, and paid (the money's already collected).
  // Owner-only: this ActionRow also renders in a stripped-down form for the
  // viewer on "progress" leads (to advance to "completed" only) and losing
  // a job is a bigger call than that, so it stays out of that restricted view
  if (editable && lead.stage !== "lost" && lead.stage !== "paid") {
    actions = [...actions, btn("Lost", "lost", "secondary")];
  }

  if (onOpenReport && (lead.stage === "completed" || lead.stage === "paid")) {
    actions = [
      ...actions,
      <button
        key="report"
        onClick={() => onOpenReport(lead)}
        style={{
          ...actionBtn,
          background: "transparent",
          color: lead.reportCompletedAt ? COLORS.accent : COLORS.amber,
          border: `1px solid ${lead.reportCompletedAt ? COLORS.accent : COLORS.amber}`,
        }}
      >
        {lead.reportCompletedAt ? "View report" : "Complete report"}
      </button>,
    ];
  }

  return (
    <>
      {actions.length > 0 && <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>{actions}</div>}
      {confirmStage && (
        <BackdateModal
          stage={confirmStage}
          onConfirm={(date) => {
            if (confirmStage === "completed") {
              setConfirmStage(null);
              startWorkDaysStep(date);
            } else {
              onMove(lead.id, confirmStage, date);
              setConfirmStage(null);
            }
          }}
          onCancel={() => setConfirmStage(null)}
        />
      )}
      {showWorkDays && (
        <WorkDaysModal
          defaultDays={defaultWorkDays()}
          onConfirm={(days) => {
            onMove(lead.id, "completed", pendingCompleteDate || undefined, false, days);
            setShowWorkDays(false);
            setPendingCompleteDate(null);
          }}
          onCancel={() => {
            setShowWorkDays(false);
            setPendingCompleteDate(null);
          }}
        />
      )}
    </>
  );
}

function BackdateModal({ stage, onConfirm, onCancel }) {
  useModalBackClose(onCancel);
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const label = stage === "won" ? "won" : stage === "completed" ? "completed" : "paid";
  const referenceLabel =
    stage === "won" ? "received" : stage === "completed" ? "started" : "won";

  return (
    <div style={modalOverlay} onClick={onCancel}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink, marginBottom: 8 }}>
          Backdate this {label} date?
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted }}>
          This job was {referenceLabel} a while ago, so it looks like it might be getting added late. If it was
          actually {label} earlier, set the real date below — otherwise just confirm today's date.
        </div>
        <label style={modalLabel}>Date {label}</label>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={modalInput} />
        <button
          onClick={() => onConfirm(date)}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 14 }}
        >
          Confirm
        </button>
        <button
          onClick={onCancel}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
        </button>
      </div>
    </div>
  );
}

function WorkDaysModal({ defaultDays, onConfirm, onCancel }) {
  useModalBackClose(onCancel);
  const [days, setDays] = useState(defaultDays);

  const adjust = (delta) => setDays((d) => Math.max(0.25, Math.round((d + delta) * 4) / 4));

  return (
    <div style={modalOverlay} onClick={onCancel}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink, marginBottom: 8 }}>
          How many days did this take?
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: COLORS.muted, marginBottom: 16 }}>
          Used to track build pace on this job's final report. Adjust in quarter-day steps if the crew wasn't on
          site the whole time.
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, marginTop: 10 }}>
          <button onClick={() => adjust(-0.25)} style={stepperBtn} aria-label="Decrease by a quarter day">
            −
          </button>
          <input
            type="number"
            step="0.25"
            min="0.25"
            value={days}
            onChange={(e) => {
              const n = parseFloat(e.target.value);
              setDays(isNaN(n) ? 0.25 : Math.max(0.25, n));
            }}
            style={{ ...modalInput, width: 90, textAlign: "center", fontSize: 20, fontWeight: 700 }}
          />
          <button onClick={() => adjust(0.25)} style={stepperBtn} aria-label="Increase by a quarter day">
            +
          </button>
        </div>
        <div
          style={{
            textAlign: "center",
            fontFamily: FONT_UTIL,
            fontSize: 12.5,
            color: COLORS.muted,
            marginTop: 4,
          }}
        >
          {days === 1 ? "day" : "days"}
        </div>

        <button
          onClick={() => onConfirm(days)}
          style={{ ...addBtn, width: "100%", justifyContent: "center", marginTop: 14 }}
        >
          Confirm
        </button>
        <button
          onClick={onCancel}
          style={{ ...roleOption, marginTop: 10, justifyContent: "center", borderColor: COLORS.border, cursor: "pointer" }}
        >
          <span style={{ fontFamily: FONT_BODY, fontWeight: 600, color: COLORS.ink, fontSize: 14 }}>Cancel</span>
        </button>
      </div>
    </div>
  );
}

function AddLeadModal({ onAdd, onClose, contacts }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [name, setName] = useState("");
  const [job, setJob] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [source, setSource] = useState("");
  const [sourceOther, setSourceOther] = useState("");
  const [insurance, setInsurance] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showContactPicker, setShowContactPicker] = useState(false);

  const canSubmit = name.trim() && source && (source !== "other" || sourceOther.trim());

  const submit = () => {
    if (!canSubmit) return;
    onAdd(name, job, phone, email, source, sourceOther, insurance);
  };

  // repeat-customer autofill — matched against the owner's auto-saved
  // contacts list once at least a couple characters are typed
  const nameMatches = useMemo(() => {
    const q = name.trim().toLowerCase();
    if (q.length < 2) return [];
    return (contacts || []).filter((c) => c.name.toLowerCase().includes(q)).slice(0, 6);
  }, [name, contacts]);

  const pickContact = (c) => {
    setName(c.name);
    if (c.phone) setPhone(c.phone);
    if (c.email) setEmail(c.email);
    setShowSuggestions(false);
  };

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            Log a new lead
          </div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, marginBottom: 6 }}>
          <span style={{ ...modalLabel, margin: 0 }}>Name</span>
          <button
            type="button"
            onClick={() => setShowContactPicker(true)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 3,
              background: "transparent",
              border: "none",
              color: COLORS.accent,
              fontFamily: FONT_BODY,
              fontWeight: 600,
              fontSize: 12.5,
              cursor: "pointer",
              padding: 0,
            }}
            aria-label="Add from contacts"
          >
            <Plus size={14} strokeWidth={2.5} />
            Contacts
          </button>
        </div>
        <div style={{ position: "relative" }}>
          <input
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            placeholder="e.g. Nguyen"
            style={modalInput}
            onKeyDown={(e) => e.key === "Enter" && canSubmit && submit()}
          />
          {showSuggestions && nameMatches.length > 0 && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                zIndex: 5,
                background: COLORS.surface,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 8,
                marginTop: 2,
                boxShadow: "0 4px 12px rgba(36,41,38,0.12)",
                overflow: "hidden",
              }}
            >
              {nameMatches.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onMouseDown={() => pickContact(c)}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "8px 12px",
                    background: "transparent",
                    border: "none",
                    borderBottom: `1px solid ${COLORS.border}`,
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 13.5, color: COLORS.ink }}>
                    {c.name}
                  </div>
                  {(c.phone || c.email) && (
                    <div style={{ fontFamily: FONT_UTIL, fontSize: 11.5, color: COLORS.muted, marginTop: 1 }}>
                      {[c.phone, c.email].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
        <label style={modalLabel}>Job</label>
        <input
          value={job}
          onChange={(e) => setJob(e.target.value)}
          placeholder="e.g. Gutters, Lehi"
          style={modalInput}
          onKeyDown={(e) => e.key === "Enter" && canSubmit && submit()}
        />
        <label style={modalLabel}>Phone (optional)</label>
        <input
          type="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="e.g. (801) 555-0123"
          style={modalInput}
          onKeyDown={(e) => e.key === "Enter" && canSubmit && submit()}
        />
        <label style={modalLabel}>Email (optional)</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="e.g. name@example.com"
          style={modalInput}
          onKeyDown={(e) => e.key === "Enter" && canSubmit && submit()}
        />
        <label style={modalLabel}>Lead source</label>
        <select value={source} onChange={(e) => setSource(e.target.value)} style={{ ...modalInput, appearance: "auto" }}>
          <option value="">Select a source…</option>
          {SOURCES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        {(source === "other" || source === "website") && (
          <>
            <label style={modalLabel}>{source === "website" ? "Which page? (optional)" : "Describe the source"}</label>
            <input
              value={sourceOther}
              onChange={(e) => setSourceOther(e.target.value)}
              placeholder={source === "website" ? "e.g. Get a Quote, Contact Us" : "e.g. Yard sign, past client referral…"}
              style={modalInput}
            />
          </>
        )}
        <div style={{ marginTop: 10 }}>
          <CheckRow checked={insurance} onToggle={() => setInsurance((v) => !v)}>
            <span style={{ fontWeight: 600 }}>Insurance job</span>
            <span style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted }}> · goes to the Insurance bucket, not New</span>
          </CheckRow>
        </div>
        <div style={{ fontFamily: FONT_UTIL, fontSize: 12.5, color: COLORS.muted, marginTop: 8, marginBottom: 18 }}>
          Timestamped now — you can edit the received time after adding.
        </div>
        <button
          onClick={submit}
          disabled={!canSubmit}
          style={{ ...addBtn, width: "100%", justifyContent: "center", opacity: canSubmit ? 1 : 0.5 }}
        >
          <Plus size={16} strokeWidth={2.5} /> Add to board
        </button>
      </div>
      {showContactPicker && (
        <ContactPickerModal
          contacts={contacts || []}
          onPick={(c) => {
            pickContact(c);
            setShowContactPicker(false);
          }}
          onClose={() => setShowContactPicker(false)}
        />
      )}
    </div>
  );
}

// find-a-lead-by-name across every stage/bucket at once, rather than
// clicking through each stage tab (or the Archive tab) looking for it —
// picking a result reuses navigateToLead, so it lands exactly where that
// lead already opens from a notification tap
function LeadSearchModal({ leads, onSelect, onClose }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [query, setQuery] = useState("");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return (leads || [])
      .filter((l) => l.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
      .slice(0, 25);
  }, [leads, query]);

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            Find a lead
          </div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name…"
          style={{ ...modalInput, marginBottom: 12 }}
        />
        {!query.trim() ? (
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13, padding: "8px 0" }}>
            Searches every stage and the archive, not just the one you're currently viewing.
          </div>
        ) : results.length === 0 ? (
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13, padding: "8px 0" }}>
            No leads named "{query}".
          </div>
        ) : (
          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            {results.map((l) => {
              const stage = STAGES.find((s) => s.key === l.stage);
              const stageLabel = l.archived ? "Paid / Archived" : stage ? stage.short : l.stage;
              const stageColor = stage ? stage.color : COLORS.muted;
              return (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => onSelect(l.id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 4px",
                    background: "transparent",
                    border: "none",
                    borderBottom: `1px solid ${COLORS.border}`,
                    cursor: "pointer",
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 14, color: COLORS.ink }}>
                      {l.name}
                    </div>
                    {l.job && (
                      <div
                        style={{
                          fontFamily: FONT_UTIL,
                          fontSize: 12,
                          color: COLORS.muted,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {l.job}
                      </div>
                    )}
                  </div>
                  <span
                    style={{
                      ...countPill,
                      flexShrink: 0,
                      background: `${stageColor}1A`,
                      color: stageColor,
                      fontWeight: 700,
                    }}
                  >
                    {stageLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// browsable version of the same repeat-customer autofill the Name field's
// typeahead already does — for when you want to pick from the list instead
// of remembering/typing the name first
function ContactPickerModal({ contacts, onPick, onClose }) {
  useModalBackClose(onClose);
  useEdgeSwipeHistoryNav();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
    );
  }, [contacts, query]);

  return (
    <div style={modalOverlay} onClick={onClose}>
      <div style={modalCard} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: COLORS.ink }}>
            Add from contacts
          </div>
          <button onClick={onClose} style={iconBtnGhost} aria-label="Close">
            <X size={18} color={COLORS.muted} />
          </button>
        </div>
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search contacts…"
          style={{ ...modalInput, marginBottom: 12 }}
        />
        {contacts.length === 0 ? (
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13, padding: "8px 0" }}>
            No contacts yet — they'll show up here as you add leads.
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ fontFamily: FONT_BODY, color: COLORS.muted, fontSize: 13, padding: "8px 0" }}>
            No contacts match "{query}".
          </div>
        ) : (
          <div style={{ maxHeight: 360, overflowY: "auto" }}>
            {filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onPick(c)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "10px 4px",
                  background: "transparent",
                  border: "none",
                  borderBottom: `1px solid ${COLORS.border}`,
                  cursor: "pointer",
                }}
              >
                <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 14, color: COLORS.ink }}>
                  {c.name}
                </div>
                {(c.phone || c.email) && (
                  <div style={{ fontFamily: FONT_UTIL, fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                    {[c.phone, c.email].filter(Boolean).join(" · ")}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ---- styles ----
const FONT_DISPLAY = "'Raleway', sans-serif";
const FONT_BODY = "'Open Sans', sans-serif";
const FONT_UTIL = "'Open Sans', sans-serif";

const shell = {
  minHeight: "100vh",
  background: COLORS.bg,
  display: "flex",
  flexDirection: "column",
  fontFamily: FONT_BODY,
};

const header = {
  position: "relative",
  display: "flex",
  flexDirection: "column",
  gap: 14,
  padding: "18px 20px",
  background: `radial-gradient(ellipse 420px 320px at 10% 35%, ${COLORS.headerGlow}, transparent 65%), linear-gradient(135deg, #170a08 0%, #241009 45%, #150a08 100%)`,
  borderBottom: `1px solid ${COLORS.headerLine}`,
};

const addBtn = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  background: COLORS.accent,
  color: "#fff",
  border: "none",
  borderRadius: 7,
  padding: "9px 14px",
  fontSize: 13.5,
  fontWeight: 600,
  fontFamily: FONT_BODY,
  cursor: "pointer",
};

const tabsRow = {
  display: "flex",
  flexWrap: "wrap",
  gap: 8,
  padding: "12px 16px",
  borderBottom: `1px solid ${COLORS.border}`,
};

const tabBtn = {
  flex: "0 0 auto",
  display: "flex",
  alignItems: "center",
  gap: 6,
  padding: "7px 12px",
  borderRadius: 999,
  border: "1px solid",
  fontSize: 12.5,
  fontFamily: FONT_BODY,
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const countPill = {
  fontFamily: FONT_UTIL,
  fontSize: 10.5,
  borderRadius: 999,
  padding: "1px 6px",
};

const stageHeadRow = {
  display: "flex",
  alignItems: "center",
  padding: "10px 8px",
};

const navArrow = {
  background: "transparent",
  border: "none",
  padding: 8,
  cursor: "pointer",
};

const cardsWrap = {
  flex: 1,
  padding: "8px 16px 32px",
  display: "flex",
  flexDirection: "column",
  gap: 16,
  maxWidth: 640,
  width: "100%",
  margin: "0 auto",
};

const emptyState = {
  border: `1px dashed ${COLORS.border}`,
  borderRadius: 10,
  padding: "28px 16px",
  textAlign: "center",
  marginTop: 8,
};

const ticket = {
  display: "flex",
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  overflow: "hidden",
  boxShadow: "0 1px 3px rgba(36,41,38,0.06)",
};

const ticketStub = {
  width: 6,
};

const iconBtn = {
  width: 34,
  height: 34,
  borderRadius: 8,
  border: "none",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  flexShrink: 0,
};

const iconBtnGhost = {
  ...iconBtn,
  background: "transparent",
  width: 32,
  height: 32,
};

const moreMenuScrim = {
  position: "fixed",
  inset: 0,
  zIndex: 40,
};

const moreMenuPopover = {
  position: "absolute",
  top: "calc(100% + 4px)",
  right: 0,
  zIndex: 41,
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 8,
  boxShadow: "0 4px 16px rgba(36,41,38,0.16)",
  minWidth: 190,
  overflow: "hidden",
};

const moreMenuItem = {
  display: "block",
  width: "100%",
  textAlign: "left",
  background: "transparent",
  border: "none",
  padding: "11px 14px",
  fontFamily: FONT_BODY,
  fontSize: 13.5,
  fontWeight: 600,
  color: COLORS.ink,
  cursor: "pointer",
};

const headerIconBtn = {
  width: 38,
  height: 38,
  borderRadius: 10,
  border: "none",
  background: "rgba(255,255,255,0.16)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
};

// Home / History / notifications sit right next to the logo now and are
// meant to read as the primary header actions, so they get a bigger
// treatment than the hamburger menu next to them
const prominentHeaderIconBtn = {
  ...headerIconBtn,
  width: 50,
  height: 50,
  borderRadius: 13,
};

// icon-over-label tile used for the header's primary nav row (Dashboard /
// Activity / Alerts / Menu) — dark card, vivid red icon, white label
const headerTile = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  flex: "1 1 56px",
  padding: "8px 2px",
  borderRadius: 12,
  border: "1px solid rgba(255,255,255,0.08)",
  background: "rgba(0,0,0,0.35)",
  cursor: "pointer",
};

// same dark-card look as headerTile, but fixed-size and icon-only — for the
// corner hamburger, which sits outside the tile row but should still read
// as part of the same button family
const headerCornerBtn = {
  width: 38,
  height: 38,
  borderRadius: 12,
  border: "1px solid rgba(255,255,255,0.08)",
  background: "rgba(0,0,0,0.35)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
};

const headerTileLabel = {
  fontFamily: FONT_BODY,
  fontWeight: 700,
  fontSize: 11.5,
  color: "#fff",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  maxWidth: "100%",
};

// big red CTA for the header only — the app-wide addBtn (green) elsewhere
// is untouched, this is scoped to match the reference mockup's hero button
const heroNewLeadBtn = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  width: "100%",
  background: `linear-gradient(135deg, ${COLORS.heroRed}, ${COLORS.heroRedDeep})`,
  color: "#fff",
  border: "none",
  borderRadius: 999,
  padding: "14px 20px",
  fontSize: 16,
  fontWeight: 700,
  fontFamily: FONT_BODY,
  cursor: "pointer",
  boxShadow: "0 4px 14px rgba(209,53,42,0.4)",
};

const notifBadge = {
  position: "absolute",
  top: -4,
  right: -4,
  minWidth: 19,
  height: 19,
  padding: "0 4px",
  borderRadius: 999,
  background: COLORS.rust,
  color: "#fff",
  fontFamily: FONT_UTIL,
  fontSize: 11,
  fontWeight: 700,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  border: `2px solid ${COLORS.header}`,
};

const notifPanel = {
  position: "absolute",
  top: "calc(100% + 8px)",
  right: 0,
  zIndex: 41,
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  boxShadow: "0 8px 24px rgba(36,41,38,0.2)",
  width: 300,
  maxWidth: "calc(100vw - 32px)",
  overflow: "hidden",
};

const notifPanelHeader = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "12px 14px",
  borderBottom: `1px solid ${COLORS.border}`,
};

const notifMarkAllBtn = {
  background: "transparent",
  border: "none",
  color: COLORS.accent,
  fontFamily: FONT_BODY,
  fontSize: 12.5,
  fontWeight: 600,
  cursor: "pointer",
  padding: 0,
};

const notifItem = {
  display: "block",
  width: "100%",
  textAlign: "left",
  border: "none",
  borderBottom: `1px solid ${COLORS.border}`,
  padding: "11px 14px",
  cursor: "pointer",
};

const statDrilldownRow = {
  display: "block",
  width: "100%",
  textAlign: "left",
  background: "transparent",
  border: "none",
  borderBottom: `1px solid ${COLORS.border}`,
  padding: "10px 4px",
  cursor: "pointer",
};

const inlineInput = {
  fontFamily: FONT_UTIL,
  // 16px+ keeps iOS Safari from auto-zooming the page when the input gets focus
  fontSize: 16,
  padding: "3px 6px",
  borderRadius: 4,
  border: "1px solid #D8D2C2",
  background: "#fff",
  color: COLORS.ink,
};

const actionBtn = {
  display: "flex",
  alignItems: "center",
  gap: 4,
  padding: "6px 11px",
  borderRadius: 6,
  fontSize: 12.5,
  fontFamily: FONT_BODY,
  fontWeight: 600,
  cursor: "pointer",
};

const galleryHeaderBtn = {
  background: "none",
  border: "none",
  padding: "4px 2px",
  fontFamily: FONT_BODY,
  fontSize: 14,
  fontWeight: 600,
  color: COLORS.accent,
  cursor: "pointer",
  flexShrink: 0,
};

const photoSectionLabel = {
  fontFamily: FONT_UTIL,
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: 0.4,
  textTransform: "uppercase",
  color: COLORS.muted,
  marginBottom: 4,
};

const archiveReportBtn = {
  flex: "0 0 auto",
  padding: "5px 10px",
  borderRadius: 6,
  border: "1px solid",
  background: "transparent",
  fontSize: 12,
  fontFamily: FONT_BODY,
  fontWeight: 600,
  cursor: "pointer",
};

const stepperBtn = {
  width: 44,
  height: 44,
  borderRadius: "50%",
  border: `1px solid ${COLORS.accent}`,
  background: "transparent",
  color: COLORS.accent,
  fontSize: 22,
  fontWeight: 700,
  fontFamily: FONT_BODY,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const backupRow = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 10,
  padding: "8px 0",
  borderBottom: `1px solid ${COLORS.border}`,
};

const backupRestoreBtn = {
  flex: "0 0 auto",
  padding: "6px 12px",
  borderRadius: 6,
  border: `1px solid ${COLORS.accent}`,
  background: "transparent",
  color: COLORS.accent,
  fontSize: 12.5,
  fontFamily: FONT_BODY,
  fontWeight: 600,
  cursor: "pointer",
};

const placedToastStyle = {
  position: "fixed",
  top: 12,
  left: "50%",
  transform: "translateX(-50%)",
  width: "calc(100% - 24px)",
  maxWidth: 480,
  zIndex: 60,
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "12px 14px",
  borderRadius: 12,
  background: COLORS.accent,
  color: "#fff",
  boxShadow: "0 6px 24px rgba(36,41,38,0.25)",
};

const modalOverlay = {
  position: "fixed",
  inset: 0,
  background: "rgba(36,41,38,0.5)",
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "center",
  zIndex: 50,
};

const modalCard = {
  background: COLORS.surface,
  borderTop: `1px solid ${COLORS.border}`,
  borderRadius: "16px 16px 0 0",
  padding: "26px 22px 30px",
  width: "100%",
  maxWidth: 480,
  maxHeight: "88vh",
  overflowY: "auto",
  boxShadow: "0 -4px 24px rgba(36,41,38,0.12)",
};

const statsGrid = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 12,
  padding: "16px 16px 6px",
};

const statCard = {
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  padding: "14px 16px",
  boxShadow: "0 1px 3px rgba(36,41,38,0.06)",
};

const statCardBtn = {
  textAlign: "left",
  cursor: "pointer",
  fontFamily: "inherit",
};

const statLabel = {
  fontFamily: FONT_UTIL,
  fontSize: 12.5,
  color: COLORS.muted,
};

const statMain = {
  fontFamily: FONT_DISPLAY,
  fontWeight: 700,
  fontSize: 24,
  color: COLORS.ink,
  marginTop: 4,
};

const statUnit = {
  fontFamily: FONT_BODY,
  fontSize: 13,
  color: COLORS.muted,
  fontWeight: 400,
};

const statSub = {
  fontFamily: FONT_UTIL,
  fontSize: 12.5,
  fontWeight: 600,
  color: COLORS.accent,
  marginTop: 3,
};

const lookbackToggle = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  background: "transparent",
  border: "none",
  padding: "8px 0",
  fontFamily: FONT_BODY,
  fontSize: 13,
  fontWeight: 600,
  color: COLORS.accent,
  cursor: "pointer",
};

const lookbackPanel = {
  margin: "4px 16px 4px",
  background: COLORS.surface,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 10,
  padding: "14px 16px 16px",
  boxShadow: "0 1px 3px rgba(36,41,38,0.06)",
};

const lookbackPresetBtn = {
  flex: "0 0 auto",
  padding: "6px 12px",
  borderRadius: 999,
  border: `1px solid ${COLORS.accent}`,
  background: "transparent",
  color: COLORS.accent,
  fontSize: 12.5,
  fontFamily: FONT_BODY,
  fontWeight: 600,
  cursor: "pointer",
};

const lookbackPresetBtnActive = {
  background: COLORS.accent,
  color: COLORS.surface,
};

const metricsGrid = {
  display: "grid",
  gridTemplateColumns: "1fr 1fr",
  gap: 10,
};

const metricTile = {
  background: COLORS.surfaceMuted,
  border: `1px solid ${COLORS.border}`,
  borderRadius: 8,
  padding: "10px 12px",
};

const metricTileBtn = {
  display: "block",
  width: "100%",
  textAlign: "left",
  cursor: "pointer",
  fontFamily: "inherit",
};

const metricLabel = {
  fontFamily: FONT_UTIL,
  fontSize: 12,
  color: COLORS.muted,
};

const metricValue = {
  fontFamily: FONT_DISPLAY,
  fontWeight: 700,
  fontSize: 18,
  color: COLORS.ink,
  marginTop: 3,
};

const metricSub = {
  fontFamily: FONT_UTIL,
  fontSize: 11,
  color: COLORS.muted,
  marginTop: 3,
};

const viewBadge = {
  display: "flex",
  alignItems: "center",
  gap: 6,
  fontFamily: FONT_UTIL,
  fontSize: 13,
  color: COLORS.mutedOnDark,
  border: `1px solid ${COLORS.headerLine}`,
  borderRadius: 7,
  padding: "8px 12px",
};

const roleOption = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  width: "100%",
  textAlign: "left",
  background: COLORS.surfaceMuted,
  border: "1px solid",
  borderRadius: 8,
  padding: "12px 14px",
  cursor: "pointer",
};

const modalLabel = {
  display: "block",
  fontFamily: FONT_UTIL,
  fontSize: 13,
  color: COLORS.muted,
  marginBottom: 6,
  marginTop: 14,
};

const reportSectionLabel = {
  fontFamily: FONT_DISPLAY,
  fontWeight: 700,
  fontSize: 13,
  color: COLORS.ink,
  textTransform: "uppercase",
  letterSpacing: 0.4,
  marginBottom: 8,
};

const reportRow = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 10,
  padding: "4px 0",
};

const reportRowLabel = {
  fontFamily: FONT_UTIL,
  fontSize: 13,
  color: COLORS.muted,
};

const reportRowValue = {
  fontFamily: FONT_BODY,
  fontSize: 13.5,
  color: COLORS.ink,
  textAlign: "right",
};

const modalInput = {
  width: "100%",
  padding: "11px 12px",
  borderRadius: 8,
  border: `1px solid ${COLORS.border}`,
  background: COLORS.surfaceMuted,
  color: COLORS.ink,
  fontFamily: FONT_BODY,
  // 16px+ keeps iOS Safari from auto-zooming the page when the input gets focus
  fontSize: 16,
};

const modalTextarea = {
  ...modalInput,
  minHeight: 70,
  resize: "vertical",
};

const profileFieldRow = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  marginTop: 8,
  fontFamily: FONT_UTIL,
  fontSize: 14,
};

const profileFieldLabel = { color: "#8A8478", fontSize: 13, minWidth: 78 };

const profileLinkBtn = {
  background: "none",
  border: "none",
  padding: 0,
  fontFamily: FONT_UTIL,
  fontSize: 13,
  fontWeight: 600,
  color: COLORS.accent,
  cursor: "pointer",
};
