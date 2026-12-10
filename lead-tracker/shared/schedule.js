// Crew scheduling: who's next in line, and when they start.
//
// Every won job's visit sits in one crew's lane, unless that visit is split
// by trade (`parts`): each part then occupies only its own crew's lane, on
// the visit's dates. A visit with no parts is unchanged. Each crew is its
// own lane with its own work days and days off, so a sub's schedule can
// never push an in-house crew around (and vice versa).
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
    // a combo job's days cover several kinds of work; only single-kind
    // jobs say anything about how fast that kind goes
    if (workTypesOf(l).length > 1) continue;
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

// start dates were saved as full timestamps ("2026-12-01T00:00:00.000Z") by
// older versions and as plain dates since; read both as the plain date
export function toDateKey(v) {
  if (typeof v !== "string") return null;
  const key = v.slice(0, 10);
  return isDateKey(key) ? key : null;
}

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

// ── combo jobs: one piece per crew ────────────────────────────────────
// A job with several kinds of work (Hardie siding + gutters) is split into
// pieces, one per crew, and each piece waits in its own crew's line. The
// pieces follow the order the work has to happen on the house:
//   phase 0  walls: siding, stucco/stone/plaster, roof, windows, decks, soffit
//   phase 1  paint (after the walls are done)
//   phase 2  gutters (after paint, so they go on finished fascia)
//   phase 3  permanent lighting (last, on the finished gutters/fascia)
// In-ground drains have no phase: they don't depend on anything, so they
// ride along with that crew's visit when it can happen right away, or go
// on their own whenever the crew is free.
export const PHASE = {
  sidingFull: 0,
  sidingRepairVinyl: 0,
  sidingRepairHardie: 0,
  sidingRepair: 0,
  stucco: 0,
  roof: 0,
  windows: 0,
  deck: 0,
  soffitFascia: 0,
  other: 0,
  paint: 1,
  gutters: 2,
  lighting: 3,
};

const SHORT_LABEL = {
  gutters: "Gutters",
  drainage: "Drains",
  sidingFull: "Siding",
  sidingRepairVinyl: "Vinyl repair",
  sidingRepairHardie: "Hardie repair",
  sidingRepair: "Siding repair",
  stucco: "Stucco/stone",
  paint: "Paint",
  soffitFascia: "Soffit & fascia",
  lighting: "Lighting",
  roof: "Roof",
  deck: "Deck",
  windows: "Windows",
  other: "Work",
};

export function workLabel(types) {
  return (types || []).map((t) => SHORT_LABEL[t] || "Work").join(" + ");
}

export function phaseRange(types) {
  const phases = (types || []).map((t) => PHASE[t]).filter((p) => p !== undefined);
  if (!phases.length) return null;
  return { min: Math.min(...phases), max: Math.max(...phases) };
}

// pieces of the same job that have to finish before this one starts
export function predecessorsOf(piece, siblings) {
  const mine = phaseRange(piece.types);
  if (!mine) return [];
  return siblings.filter((s) => {
    if (s.id === piece.id) return false;
    const theirs = phaseRange(s.types);
    return theirs && theirs.max < mine.min;
  });
}

// Group a job's work into crew visits. `crewOf(type)` says which crew does
// each kind of work. Same crew + same phase is one visit. Same crew across
// phases is also one visit when no other crew's work has to happen in
// between (a vinyl repair + gutters by the in-house crew is one trip; a
// vinyl repair, then the painter, then gutters is two).
export function planPieces(types, crewOf) {
  const order = (t) => (PHASE[t] ?? 9) * 100 + MAIN_WORK_ORDER.indexOf(t);
  const phased = types.filter((t) => PHASE[t] !== undefined);
  const free = types.filter((t) => PHASE[t] === undefined);

  let groups = [];
  for (const t of phased) {
    const crewId = crewOf(t);
    const p = PHASE[t];
    const g = groups.find((x) => x.crewId === crewId && x.min === p && x.max === p);
    if (g) g.types.push(t);
    else groups.push({ crewId, types: [t], min: p, max: p });
  }
  groups.sort((a, b) => a.min - b.min);

  // merge a crew's later-phase visit into its earlier one when nobody else
  // works in that stretch
  let merged = true;
  while (merged) {
    merged = false;
    for (const a of groups) {
      const b = groups.find((g) => g !== a && g.crewId === a.crewId && g.min > a.max);
      if (!b) continue;
      const between = groups.some((g) => g.crewId !== a.crewId && g.min <= b.min && g.max >= a.min);
      if (between) continue;
      a.types.push(...b.types);
      a.max = b.max;
      groups = groups.filter((g) => g !== b);
      merged = true;
      break;
    }
  }

  // free-floating work (drains) rides along with that crew's visit only if
  // the visit isn't waiting on another crew; otherwise it goes on its own
  // so it can fill an open day instead of waiting for nothing
  const waitsOnOthers = (g) => groups.some((o) => o.crewId !== g.crewId && o.max !== null && g.min !== null && o.max < g.min);
  for (const t of free) {
    const crewId = crewOf(t);
    const same = groups.filter((g) => g.crewId === crewId && !waitsOnOthers(g)).sort((a, b) => b.max - a.max)[0];
    if (same) same.types.push(t);
    else groups.push({ crewId, types: [t], min: null, max: null });
  }

  return groups.map((g) => ({ crewId: g.crewId, types: g.types.sort((x, y) => order(x) - order(y)) }));
}

// ── laying out the lines ──────────────────────────────────────────────

function byLineOrder(a, b) {
  const pa = a.queuePos ?? Infinity;
  const pb = b.queuePos ?? Infinity;
  if (pa !== pb) return pa - pb;
  const ra = phaseRange(a.types)?.min ?? -1;
  const rb = phaseRange(b.types)?.min ?? -1;
  return ra - rb;
}

// A visit with no parts is one hold on its own crew. A visit split by trade
// is one hold per crew that has a part (two trades handed to the same sub
// share that sub's lane, so they don't read as overlapping each other).
export function holdsOf(piece) {
  const parts = Array.isArray(piece?.parts) ? piece.parts.filter((p) => p && p.crewId) : [];
  if (!parts.length) return [{ crewId: piece?.crewId, types: piece?.types || [], partId: null }];
  const grouped = [];
  for (const part of parts) {
    let g = grouped.find((x) => x.crewId === part.crewId);
    if (!g) {
      g = { crewId: part.crewId, types: [], partId: part.id || `${piece.id}:${part.crewId}` };
      grouped.push(g);
    }
    for (const t of part.types || []) if (!g.types.includes(t)) g.types.push(t);
  }
  return grouped;
}

export function isSplitPiece(piece) {
  return holdsOf(piece).some((h) => h.partId);
}

// how many work days a piece takes: a person's number for the piece, else
// (for a job that's all one piece) the job's own number / pace estimate,
// else the flat defaults for each kind of work in the piece added up
export function pieceDays(piece, lead, siblingsCount, pace = {}) {
  if (piece.days > 0) return piece.days;
  if (siblingsCount <= 1) {
    if (lead.actualWorkDays > 0) return lead.actualWorkDays;
    if (piece.types.length <= 1) return estimateJobDays(lead, pace);
  }
  return piece.types.reduce((sum, t) => sum + (DEFAULT_DAYS_BY_TYPE[t] ?? DEFAULT_DAYS_BY_TYPE.other), 0);
}

// Lay out every crew's line.
//   crews:   [{ id, name, kind, workDays: [0-6], offDays: [date], trades }]
//   pieces:  [{ id, leadId, types, crewId, queuePos, startDate, locked,
//              days, startedAt, doneAt }]
//   leads:   the jobs those pieces belong to (stage, job, revenue, ...)
//   today / earliest: "YYYY-MM-DD"; nothing unconfirmed starts before earliest
// Each crew's lane:
//   1. pieces already started keep their days (an overrun keeps holding today)
//   2. locked pieces keep their date; everything else flows around them
//   3. the rest go in line order, each at the earliest run of free work days
//      long enough for it, and never before the job's earlier pieces finish
// Returns { slots: { [pieceId]: slot }, crews: { [crewId]: lane } }.
export function buildSchedule({ crews, pieces, leads, today, earliest = today, pace = {}, horizon = 15 }) {
  const leadById = Object.fromEntries(leads.map((l) => [l.id, l]));
  const crewById = Object.fromEntries(crews.map((c) => [c.id, c]));
  pieces = pieces.map((p) => ({ ...p, startDate: toDateKey(p.startDate) }));
  const live = pieces.filter((p) => {
    const lead = leadById[p.leadId];
    if (!lead || !SCHEDULE_STAGES.has(lead.stage) || p.doneAt) return false;
    // an unsplit visit still needs its own crew; a split visit stays on the
    // schedule when any of its trades has a crew
    return holdsOf(p).some((h) => crewById[h.crewId]);
  });
  const siblingsOf = {};
  for (const p of live) (siblingsOf[p.leadId] ||= []).push(p);
  const allSiblings = {};
  for (const p of pieces) (allSiblings[p.leadId] ||= []).push(p);

  const isWork = Object.fromEntries(crews.map((c) => [c.id, workdayFn(c)]));
  const occupied = Object.fromEntries(crews.map((c) => [c.id, new Map()]));
  const slots = {};

  const days = (p) => Math.max(1, Math.ceil(pieceDays(p, leadById[p.leadId], (allSiblings[p.leadId] || []).length, pace)));

  const place = (piece, workdays, extra) => {
    const occ = occupied[piece.crewId];
    let conflictWith = null;
    for (const d of workdays) {
      if (d < today) continue;
      const other = occ.get(d);
      if (other && other !== piece.id) conflictWith ||= other;
      else occ.set(d, piece.id);
    }
    slots[piece.id] = {
      pieceId: piece.id,
      leadId: piece.leadId,
      crewId: piece.crewId,
      types: piece.types,
      label: workLabel(piece.types),
      start: workdays[0],
      end: workdays[workdays.length - 1],
      days: workdays.length,
      workdays,
      locked: !!piece.locked,
      started: !!piece.startedAt,
      conflictWith,
      preds: predecessorsOf(piece, siblingsOf[piece.leadId] || []).map((s) => s.id),
      ...extra,
    };
  };

  // Same dates as the visit, but each trade occupies only its own crew.
  // The summary slot (slots[piece.id]) keeps one start/end for the visit;
  // it is not a lane bar. Lane bars are the part slots.
  const placeSplit = (piece, from, n, extra) => {
    const holds = holdsOf(piece).filter((h) => crewById[h.crewId] && isWork[h.crewId]);
    if (!holds.length) return;
    const ranges = [];
    for (const hold of holds) {
      let wd = takeWorkdays(isWork[hold.crewId], from, n);
      let overrun = false;
      if (piece.startedAt && wd.length && wd[wd.length - 1] < today) {
        overrun = true;
        wd = [...wd.filter((d) => d < today), nextWorkday(isWork[hold.crewId], today)];
      }
      let conflictWith = null;
      const occ = occupied[hold.crewId];
      for (const d of wd) {
        if (d < today) continue;
        const other = occ.get(d);
        if (other && other !== piece.id) conflictWith ||= other;
        else occ.set(d, piece.id);
      }
      ranges.push({ hold, wd, conflictWith, overrun });
    }
    const starts = ranges.map((r) => r.wd[0]).filter(Boolean).sort();
    const ends = ranges.map((r) => r.wd[r.wd.length - 1]).filter(Boolean).sort();
    const firstConflict = ranges.find((r) => r.conflictWith);
    const summary = {
      pieceId: piece.id,
      leadId: piece.leadId,
      crewId: firstConflict ? firstConflict.hold.crewId : ranges[0].hold.crewId,
      types: piece.types,
      label: workLabel(piece.types),
      start: starts[0],
      end: ends[ends.length - 1],
      days: n,
      workdays: ranges[0].wd,
      locked: !!piece.locked,
      started: !!piece.startedAt,
      conflictWith: firstConflict ? firstConflict.conflictWith : null,
      preds: predecessorsOf(piece, siblingsOf[piece.leadId] || []).map((s) => s.id),
      summaryOnly: true,
      ...extra,
      overrun: ranges.some((r) => r.overrun),
    };
    slots[piece.id] = summary;
    for (const { hold, wd, conflictWith, overrun } of ranges) {
      const types = hold.types.length ? hold.types : piece.types;
      slots[hold.partId] = {
        ...summary,
        partId: hold.partId,
        crewId: hold.crewId,
        types,
        label: workLabel(types),
        start: wd[0],
        end: wd[wd.length - 1],
        days: wd.length,
        workdays: wd,
        conflictWith,
        summaryOnly: false,
        overrun,
      };
    }
  };

  const splitFree = (piece, from, n) => {
    const holds = holdsOf(piece).filter((h) => isWork[h.crewId]);
    if (!holds.length) return true;
    return holds.every((h) => {
      const candidate = takeWorkdays(isWork[h.crewId], from, n);
      return candidate.length === n && candidate.every((d) => !occupied[h.crewId].has(d));
    });
  };

  // 1. on site now
  for (const p of live.filter((p) => p.startedAt)) {
    if (isSplitPiece(p)) {
      const start = p.startDate && p.startDate <= today ? p.startDate : today;
      placeSplit(p, start, days(p), {});
      continue;
    }
    const work = isWork[p.crewId];
    const start = p.startDate && p.startDate <= today ? p.startDate : today;
    let wd = takeWorkdays(work, start, days(p));
    const overrun = wd[wd.length - 1] < today;
    if (overrun) wd = [...wd.filter((d) => d < today), nextWorkday(work, today)];
    place(p, wd, { overrun });
  }

  // 2. locked dates, earliest first
  const locked = live
    .filter((p) => !p.startedAt && p.locked && isDateKey(p.startDate))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  for (const p of locked) {
    const late = p.startDate < today;
    if (isSplitPiece(p)) {
      placeSplit(p, late ? today : p.startDate, days(p), { late });
      continue;
    }
    place(p, takeWorkdays(isWork[p.crewId], late ? today : p.startDate, days(p)), { late });
  }

  // 3. the line: lowest place in line first, but a piece only goes once the
  // pieces it waits on have a spot (their finish sets its earliest start)
  const waiting = live.filter((p) => !slots[p.id]).sort(byLineOrder);
  while (waiting.length) {
    let i = waiting.findIndex((p) => predecessorsOf(p, siblingsOf[p.leadId] || []).every((q) => slots[q.id]));
    if (i === -1) i = 0;
    const p = waiting.splice(i, 1)[0];
    let from = earliest;
    for (const q of predecessorsOf(p, siblingsOf[p.leadId] || [])) {
      if (slots[q.id]) from = from > addDays(slots[q.id].end, 1) ? from : addDays(slots[q.id].end, 1);
    }
    const n = days(p);
    if (isSplitPiece(p)) {
      for (let guard = 0; guard < 1000 && !splitFree(p, from, n); guard++) from = addDays(from, 1);
      placeSplit(p, from, n, {});
      continue;
    }
    const work = isWork[p.crewId];
    const occ = occupied[p.crewId];
    from = nextWorkday(work, from);
    let wd = null;
    for (let guard = 0; guard < 1000; guard++) {
      const candidate = takeWorkdays(work, from, n);
      if (candidate.every((d) => !occ.has(d))) {
        wd = candidate;
        break;
      }
      from = nextWorkday(work, addDays(from, 1));
    }
    place(p, wd || takeWorkdays(work, from, n), {});
  }

  // a piece booked (locked or started) before the work it depends on is done
  for (const slot of Object.values(slots)) {
    const blocker = slot.preds.map((id) => slots[id]).find((q) => q && q.end >= slot.start);
    slot.orderProblem = blocker ? blocker.pieceId : null;
  }

  const lanes = {};
  for (const crew of crews) {
    const occ = occupied[crew.id];
    const window = takeWorkdays(isWork[crew.id], today, horizon);
    // today's already decided by the time anyone reads this; open days that
    // can still be filled start at `earliest`
    const openDays = window.filter((d) => d >= earliest && !occ.has(d));
    const booked = [...occ.keys()].filter((d) => d >= today).sort();
    const order = Object.values(slots)
      .filter((s) => s.crewId === crew.id && !s.summaryOnly)
      .sort((a, b) => a.start.localeCompare(b.start) || byLineOrder(pieceOf(pieces, a.pieceId), pieceOf(pieces, b.pieceId)))
      .map((s) => s.pieceId);
    order.forEach((pieceId, i) => {
      for (const s of Object.values(slots)) {
        if (!s.summaryOnly && s.pieceId === pieceId && s.crewId === crew.id) s.position = i + 1;
      }
    });
    lanes[crew.id] = {
      crewId: crew.id,
      order,
      openDays,
      window,
      bookedThrough: booked.length ? booked[booked.length - 1] : null,
      daysBooked: booked.length,
    };
  }

  return { slots, crews: lanes };
}

function pieceOf(pieces, id) {
  return pieces.find((p) => p.id === id) || {};
}

// Which crew does this kind of work, so nobody has to decide:
//   1. an in-house crew you've told does this trade
//   2. a sub you've handed this trade to
//   3. an in-house crew that takes anything (no trades picked)
//   4. the first in-house crew
// Ties go to `preferId` if it's one of them (so an existing piece doesn't
// hop between two equal crews), else whichever crew is free soonest.
export function crewForType(type, crews, lanes = {}, preferId = null) {
  if (!crews.length) return null;
  const inhouse = crews.filter((c) => c.kind === "inhouse");
  const named = (c) => c.trades && c.trades.includes(type);
  const tiers = [
    inhouse.filter(named),
    crews.filter((c) => c.kind === "sub" && named(c)),
    inhouse.filter((c) => !c.trades || c.trades.length === 0),
  ];
  for (const tier of tiers) {
    if (!tier.length) continue;
    if (preferId && tier.some((c) => c.id === preferId)) return preferId;
    return [...tier].sort((a, b) => (lanes[a.id]?.bookedThrough || "").localeCompare(lanes[b.id]?.bookedThrough || ""))[0].id;
  }
  return (inhouse[0] || crews[0]).id;
}

// the crew for a whole job's main kind of work
export function pickCrew(lead, crews, lanes = {}) {
  return crewForType(jobTypeOf(lead), crews, lanes);
}
