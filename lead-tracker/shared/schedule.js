// Crew scheduling: who's next in line, and when they start.
//
// Every won job sits in exactly one crew's line. Each crew is its own lane
// with its own work days and days off, so a sub crew's schedule can never
// push the in-house crew around (and vice versa).
//
// Inside a lane:
//   1. jobs already in progress keep the days they're on (an overrun just
//      keeps occupying today until someone marks it complete)
//   2. "locked" jobs keep the start date a person picked or told the
//      customer, and everything else flows around them
//   3. everything else is placed in line order at the earliest run of free
//      work days long enough to fit it. A 1-day gutter job further back in
//      line can drop into a 2-day hole in front of a locked job, so the
//      crew isn't sitting idle while a bigger job waits for room
//
// Dates are plain "YYYY-MM-DD" strings throughout, same as leads.startDate.
// Pure functions only: the server persists the result, the client draws it.

// ── what kind of work a job is ────────────────────────────────────────
// These are the units crews are assigned by, matching how the work is
// actually split between crews: e.g. a full re-side and a Hardie repair
// go to one sub, a vinyl/aluminum repair to the in-house crew.
export const JOB_TYPES = [
  { key: "gutters", label: "Gutters & gutter guards" },
  { key: "drainage", label: "In-ground drains" },
  { key: "sidingFull", label: "Full siding jobs" },
  { key: "sidingRepairVinyl", label: "Siding repair: vinyl / aluminum" },
  { key: "sidingRepairHardie", label: "Siding repair: Hardie" },
  { key: "sidingRepair", label: "Siding repair: wood / LP / other" },
  { key: "stucco", label: "Stucco, stone & foundation plaster" },
  { key: "paint", label: "Painting" },
  { key: "soffitFascia", label: "Soffit & fascia" },
  { key: "lighting", label: "Permanent lighting" },
  { key: "roof", label: "Roofing" },
  { key: "deck", label: "Decks" },
  { key: "windows", label: "Windows" },
];

// older crew rows saved before siding was split into full vs repair
export const LEGACY_TRADE_KEYS = {
  siding: ["sidingFull", "sidingRepairVinyl", "sidingRepairHardie", "sidingRepair"],
};

// when one job covers several kinds of work it still sits in one crew's
// line: the biggest piece of work decides which (longest first)
const MAIN_WORK_ORDER = ["sidingFull", "stucco", "paint", "deck", "sidingRepairHardie", "sidingRepairVinyl", "sidingRepair", "drainage", "roof", "windows", "soffitFascia", "gutters", "lighting"];

const TEXT_RULES = [
  { key: "siding", match: /siding|hardie|fiber ?cement|vinyl|alumin|lp smart|smartside/i },
  { key: "stucco", match: /stucco|stone|plaster|parge|eifs/i },
  { key: "paint", match: /paint/i },
  { key: "drainage", match: /drain|sump/i },
  { key: "gutters", match: /gutter/i },
  { key: "soffitFascia", match: /soffit|fascia/i },
  { key: "lighting", match: /\blight/i },
  { key: "roof", match: /roof/i },
  { key: "deck", match: /\bdeck/i },
  { key: "windows", match: /window/i },
];
const BASICS_TRADE = { siding: "siding", gutters: "gutters", soffitFascia: "soffitFascia", stucco: "stucco", painting: "paint", drainage: "drainage", lighting: "lighting" };
const REPAIR_TEXT = /repair|patch|fix|replace (a |one |some |damaged )|storm|hail|wind damage/i;

function basicsOf(lead) {
  let b = lead && lead.estimateBasics;
  if (typeof b === "string") {
    try {
      b = JSON.parse(b);
    } catch {
      b = null;
    }
  }
  return b && typeof b === "object" ? b : {};
}

// Every kind of work in this job. Uses the estimate's "Work needed" and
// "Existing exterior" answers when they're filled in, and the job title
// ("Hardie repair, Lehi") either way.
export function workTypesOf(lead) {
  const text = typeof lead === "string" ? lead : `${lead?.job || ""}`;
  const basics = typeof lead === "string" ? {} : basicsOf(lead);
  const trades = new Set((basics.trades || []).map((t) => BASICS_TRADE[t]).filter(Boolean));
  for (const r of TEXT_RULES) if (r.match.test(text)) trades.add(r.key);

  const repair = (basics.trades || []).includes("repair") || REPAIR_TEXT.test(text);
  if (trades.has("siding")) {
    trades.delete("siding");
    if (!repair) trades.add("sidingFull");
    else {
      const ext = new Set(basics.existingExterior || []);
      if (ext.has("fiberCement") || /hardie|fiber ?cement/i.test(text)) trades.add("sidingRepairHardie");
      else if (ext.has("vinyl") || ext.has("aluminum") || /vinyl|alumin/i.test(text)) trades.add("sidingRepairVinyl");
      else trades.add("sidingRepair");
    }
  }
  const list = MAIN_WORK_ORDER.filter((k) => trades.has(k));
  return list.length ? list : ["other"];
}

// the one work type that decides the crew (and the duration estimate)
export function jobTypeOf(lead) {
  return workTypesOf(lead)[0];
}

// starting-assumption workday counts by work type, used only until a type
// has at least 2 completed jobs of its own to pace off of. A full re-side
// is Sean's own stated pace (about a week to a week and a half); the rest
// are ballpark single-crew durations.
export const DEFAULT_DAYS_BY_TYPE = {
  gutters: 1,
  drainage: 2,
  sidingFull: 7,
  sidingRepairVinyl: 1,
  sidingRepairHardie: 2,
  sidingRepair: 2,
  stucco: 4,
  paint: 3,
  soffitFascia: 2,
  lighting: 1,
  roof: 2,
  deck: 5,
  windows: 2,
  other: 3,
};

// weekdays from start through end, inclusive. startDate/completedAt are plain
// calendar dates stored as UTC midnight, so count on UTC day boundaries.
export function businessDaysBetween(startIso, endIso) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return null;
  start.setUTCHours(0, 0, 0, 0);
  end.setUTCHours(0, 0, 0, 0);
  let count = 0;
  const cur = new Date(start);
  while (cur <= end) {
    const dow = cur.getUTCDay();
    if (dow !== 0 && dow !== 6) count++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

// an explicit day count always wins over the calendar span it happened to cover
export function resolveWorkDays(lead) {
  if (lead.actualWorkDays != null) return lead.actualWorkDays;
  if (!lead.startDate || !lead.completedAt) return null;
  return businessDaysBetween(lead.startDate, lead.completedAt);
}

// workdays per $1,000 of revenue, per job type, from finished jobs, in the
// same { value, sample } shape computeMetrics produces on the client
export function paceByType(leads) {
  const byType = {};
  for (const l of leads || []) {
    if (!l.completedAt || !l.startDate || !(l.revenue > 0)) continue;
    const days = resolveWorkDays(l);
    if (days == null) continue;
    (byType[jobTypeOf(l)] ||= []).push(days / (l.revenue / 1000));
  }
  return Object.fromEntries(
    Object.entries(byType).map(([type, arr]) => [type, { value: arr.reduce((s, n) => s + n, 0) / arr.length, sample: arr.length }])
  );
}

// how many work days a job should take: a person's number if there is one,
// else this business's own pace for that type of job (once there are 2+
// finished jobs of it), else the flat default
export function estimateJobDays(lead, pace = {}) {
  if (lead.actualWorkDays != null && lead.actualWorkDays > 0) return lead.actualWorkDays;
  const type = jobTypeOf(lead);
  const stats = pace[type];
  const revenue = lead.revenue || 0;
  if (stats && stats.sample >= 2 && revenue > 0) return Math.max(1, Math.round(stats.value * (revenue / 1000)));
  return DEFAULT_DAYS_BY_TYPE[type];
}

// ── date-key helpers ──────────────────────────────────────────────────

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(s) {
  return typeof s === "string" && DATE_RE.test(s) && !isNaN(new Date(`${s}T00:00:00Z`).getTime());
}

export function addDays(key, n) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function dayOfWeek(key) {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

// ── crews ─────────────────────────────────────────────────────────────

export const CREW_KINDS = ["inhouse", "sub"];

// does this crew take this kind of work? An in-house crew with no trades
// picked takes anything; a sub with none picked takes nothing automatically
// (it can still be assigned by hand)
export function crewDoes(crew, type) {
  if (!crew.trades || crew.trades.length === 0) return crew.kind === "inhouse";
  return crew.trades.includes(type);
}

// nth (1-based; -1 = last) given weekday of a month, as a date key
function nthWeekday(year, month, weekday, nth) {
  if (nth > 0) {
    const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
    return new Date(Date.UTC(year, month, 1 + ((weekday - first + 7) % 7) + (nth - 1) * 7)).toISOString().slice(0, 10);
  }
  const lastDate = new Date(Date.UTC(year, month + 1, 0));
  const back = (lastDate.getUTCDay() - weekday + 7) % 7;
  return new Date(Date.UTC(year, month, lastDate.getUTCDate() - back)).toISOString().slice(0, 10);
}

const holidayCache = {};
// days nobody's scheduled: the big US holidays plus Utah's Pioneer Day
export function holidaysFor(year) {
  if (holidayCache[year]) return holidayCache[year];
  const fixed = (m, d) => `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const thanksgiving = nthWeekday(year, 10, 4, 4);
  const list = {
    [fixed(1, 1)]: "New Year's Day",
    [nthWeekday(year, 4, 1, -1)]: "Memorial Day",
    [fixed(7, 4)]: "Independence Day",
    [fixed(7, 24)]: "Pioneer Day",
    [nthWeekday(year, 8, 1, 1)]: "Labor Day",
    [thanksgiving]: "Thanksgiving",
    [addDays(thanksgiving, 1)]: "Day after Thanksgiving",
    [fixed(12, 25)]: "Christmas",
  };
  return (holidayCache[year] = list);
}

export function holidayName(key) {
  return holidaysFor(Number(key.slice(0, 4)))[key] || null;
}

function workdayFn(crew) {
  const days = new Set(crew.workDays && crew.workDays.length ? crew.workDays : [1, 2, 3, 4, 5]);
  const off = new Set(crew.offDays || []);
  return (key) => days.has(dayOfWeek(key)) && !off.has(key) && !holidayName(key);
}

// the first `n` work days on or after `from`
function takeWorkdays(isWork, from, n) {
  const out = [];
  let d = from;
  for (let guard = 0; out.length < n && guard < 3660; guard++) {
    if (isWork(d)) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

function nextWorkday(isWork, from) {
  return takeWorkdays(isWork, from, 1)[0] || from;
}

export const QUEUE_STAGES = new Set(["won", "scheduled"]);
export const SCHEDULE_STAGES = new Set(["won", "scheduled", "progress"]);

function byLineOrder(a, b) {
  const pa = a.queuePos ?? Infinity;
  const pb = b.queuePos ?? Infinity;
  if (pa !== pb) return pa - pb;
  return String(a.wonAt || "").localeCompare(String(b.wonAt || ""));
}

// Lay out every crew's lane.
//   crews:    [{ id, name, kind, workDays: [0-6], offDays: [date], trades: [type] }]
//   leads:    lead rows in won/scheduled/progress, each with crewId,
//             queuePos, scheduleLocked, startDate, stage, job, revenue, ...
//   today:    business-local "YYYY-MM-DD"
//   earliest: first day an unlocked job may start (today, or tomorrow once
//             the morning's gone)
//   horizon:  how many of a crew's work days to check for open days
// Returns { slots: { [leadId]: slot }, crews: { [crewId]: lane } }.
export function buildSchedule({ crews, leads, today, earliest = today, pace = {}, horizon = 15 }) {
  const slots = {};
  const lanes = {};

  for (const crew of crews) {
    const isWork = workdayFn(crew);
    const occupied = new Map(); // date -> leadId
    const mine = leads.filter((l) => l.crewId === crew.id && SCHEDULE_STAGES.has(l.stage));
    const days = (l) => Math.max(1, Math.ceil(estimateJobDays(l, pace)));

    const place = (lead, workdays, extra) => {
      let conflictWith = null;
      for (const d of workdays) {
        if (d < today) continue;
        const other = occupied.get(d);
        if (other && other !== lead.id) conflictWith ||= other;
        else occupied.set(d, lead.id);
      }
      slots[lead.id] = {
        leadId: lead.id,
        crewId: crew.id,
        start: workdays[0],
        end: workdays[workdays.length - 1],
        days: workdays.length,
        workdays,
        locked: !!lead.scheduleLocked,
        stage: lead.stage,
        conflictWith,
        ...extra,
      };
    };

    // 1. jobs on site now
    for (const lead of mine.filter((l) => l.stage === "progress")) {
      const start = lead.startDate && lead.startDate <= today ? lead.startDate : today;
      let wd = takeWorkdays(isWork, start, days(lead));
      const overrun = wd[wd.length - 1] < today;
      if (overrun) wd = [...wd.filter((d) => d < today), nextWorkday(isWork, today)];
      place(lead, wd, { overrun });
    }

    // 2. locked dates, earliest first. One whose date already passed without
    // the job starting is treated as starting today, and flagged late
    const locked = mine
      .filter((l) => QUEUE_STAGES.has(l.stage) && l.scheduleLocked && isDateKey(l.startDate))
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
    for (const lead of locked) {
      const late = lead.startDate < today;
      place(lead, takeWorkdays(isWork, late ? today : lead.startDate, days(lead)), { late });
    }

    // 3. the line, in order, each at the earliest run of free days that fits
    const line = mine.filter((l) => QUEUE_STAGES.has(l.stage) && !(l.scheduleLocked && isDateKey(l.startDate))).sort(byLineOrder);
    for (const lead of line) {
      const n = days(lead);
      let from = nextWorkday(isWork, earliest);
      let wd = null;
      for (let guard = 0; guard < 1000; guard++) {
        const candidate = takeWorkdays(isWork, from, n);
        if (candidate.every((d) => !occupied.has(d))) {
          wd = candidate;
          break;
        }
        from = nextWorkday(isWork, addDays(from, 1));
      }
      place(lead, wd || takeWorkdays(isWork, from, n), {});
    }

    // what the lane looks like from here on
    const window = takeWorkdays(isWork, today, horizon);
    // today's already decided by the time anyone reads this; open days that
    // can still be filled start at `earliest`
    const openDays = window.filter((d) => d >= earliest && !occupied.has(d));
    const booked = [...occupied.keys()].filter((d) => d >= today).sort();
    const order = Object.values(slots)
      .filter((s) => s.crewId === crew.id)
      .sort((a, b) => a.start.localeCompare(b.start) || byLineOrder(leadOf(leads, a.leadId), leadOf(leads, b.leadId)))
      .map((s) => s.leadId);
    order.forEach((id, i) => (slots[id].position = i + 1));

    lanes[crew.id] = {
      crewId: crew.id,
      order,
      openDays,
      window,
      bookedThrough: booked.length ? booked[booked.length - 1] : null,
      daysBooked: booked.length,
      byDay: Object.fromEntries(window.map((d) => [d, occupied.get(d) || null])),
    };
  }

  return { slots, crews: lanes };
}

function leadOf(leads, id) {
  return leads.find((l) => l.id === id) || {};
}

// Which crew should take a freshly won job, so nobody has to decide:
//   1. an in-house crew you've told does this trade
//   2. a sub you've handed this trade to
//   3. an in-house crew that takes anything (no trades picked)
//   4. the first in-house crew
// Ties go to whichever crew is free soonest.
export function pickCrew(lead, crews, lanes = {}) {
  if (!crews.length) return null;
  const type = jobTypeOf(lead);
  const freeSoonest = (list) =>
    [...list].sort((a, b) => {
      const fa = lanes[a.id]?.bookedThrough || "";
      const fb = lanes[b.id]?.bookedThrough || "";
      return fa.localeCompare(fb);
    })[0];
  const inhouse = crews.filter((c) => c.kind === "inhouse");
  const named = (c) => c.trades && c.trades.includes(type);
  const tiers = [
    inhouse.filter(named),
    crews.filter((c) => c.kind === "sub" && named(c)),
    inhouse.filter((c) => !c.trades || c.trades.length === 0),
  ];
  for (const tier of tiers) if (tier.length) return freeSoonest(tier).id;
  return (inhouse[0] || crews[0]).id;
}
