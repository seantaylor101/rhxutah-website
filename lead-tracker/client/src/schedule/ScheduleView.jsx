import React, { useState, useEffect, useCallback, useRef } from "react";
import { api } from "../api.js";
import { JOB_TYPES, addDays, dayOfWeek, holidayName, workLabel } from "../../../shared/schedule.js";

// The Schedule screen: who's next in line for each crew, laid out so the
// answer to "what's happening and what do I need to do" is visible at a
// glance. The server does the scheduling (server/src/scheduleService.js);
// this screen only shows it and sends the few decisions a person makes.
//
// Built for a brain that doesn't want to juggle: one "do this next" card
// up top, a color strip per crew where an empty day is impossible to miss,
// and every action one tap away from the job it's about.

// same values as App.jsx's COLORS (kept local, like payroll/, so this file
// doesn't import back into App.jsx)
const C = {
  bg: "#F7F7F5",
  surface: "#FFFFFF",
  surfaceMuted: "#EEF1EC",
  ink: "#242926",
  muted: "#6E7A6F",
  border: "#E1E5DD",
  accent: "#47936B",
  rust: "#C0483B",
  amber: "#C79A3D",
  info: "#6E8CA0",
  progress: "#BD7238",
  scheduled: "#4A7C8C",
};
const FONT_DISPLAY = "'Raleway', sans-serif";
const FONT_BODY = "'Open Sans', sans-serif";

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dateOf(key) {
  return new Date(`${key}T00:00:00Z`);
}
function fmtShort(key) {
  return dateOf(key).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
}
function fmtDay(key) {
  return dateOf(key).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
}
function fmtLong(key) {
  return dateOf(key).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" });
}
// "today", "tomorrow", "Thu", or "Dec 18", whichever reads fastest
export function relDay(key, today) {
  if (!key || !today) return "";
  if (key === today) return "today";
  if (key === addDays(today, 1)) return "tomorrow";
  if (key > today && key <= addDays(today, 6)) return WEEKDAY_SHORT[dayOfWeek(key)];
  return fmtShort(key);
}

// second line under a relative day: the date if the first line was
// "tomorrow"/"Thu", the weekday if the first line was already a date
function subDate(key, today) {
  const rel = relDay(key, today);
  return rel === fmtShort(key) ? WEEKDAY_SHORT[dayOfWeek(key)] : fmtShort(key);
}

const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "there";

// a pre-filled text to the customer. iOS wants "&body=", everyone else "?body="
function smsHref(phone, body) {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  return `sms:${digits}${ios ? "&" : "?"}body=${encodeURIComponent(body)}`;
}
// one text covering every crew visit still to come on the job
function startText(job) {
  const visits = [...(job.started ? [] : [{ label: job.label, start: job.start }]), ...(job.siblings || []).filter((s) => !s.done && !s.started && s.start)].sort(
    (a, b) => a.start.localeCompare(b.start)
  );
  const hi = `Hi ${firstName(job.name)}, this is Ridgeline Home Exteriors.`;
  if (visits.length <= 1) {
    return `${hi} You're on our schedule to start your ${job.job ? job.job.toLowerCase() : "project"} on ${fmtLong(job.start)}. Does that still work for you?`;
  }
  const parts = visits.map((v) => `${v.label.toLowerCase()} on ${fmtLong(v.start)}`);
  const list = parts.length === 2 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
  return `${hi} Here's your schedule: ${list}. Does that still work for you?`;
}

const crewNameOf = (data, id) => data.crews.find((c) => c.id === id)?.name || "";

// ── data ──────────────────────────────────────────────────────────────

export function useSchedule() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const lastErrorRef = useRef("");

  const reload = useCallback(() => {
    api
      .getSchedule()
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch(() => setError("Couldn't load the schedule. Pull down or try again."));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // every action returns the whole fresh schedule
  const act = useCallback(async (fn) => {
    setBusy(true);
    lastErrorRef.current = "";
    try {
      setData(await fn());
      setError("");
      return true;
    } catch (err) {
      lastErrorRef.current = err.message || "That didn't save. Try again.";
      setError(lastErrorRef.current);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { data, error, busy, reload, act, lastErrorRef };
}

// per-crew lookups the screen needs over and over
function laneInfo(data, crew) {
  const jobs = data.jobs.filter((j) => j.crewId === crew.id).sort((a, b) => a.position - b.position);
  const jobOnDay = {};
  for (const j of jobs) for (const d of j.workdays || []) jobOnDay[d] ||= j;
  return { jobs, jobOnDay };
}

// ── shared bits ───────────────────────────────────────────────────────

function Btn({ children, onClick, tone = "plain", disabled, href, small, type = "button", form }) {
  const tones = {
    primary: { background: C.accent, color: "#fff", border: `1px solid ${C.accent}` },
    plain: { background: C.surface, color: C.ink, border: `1px solid ${C.border}` },
    danger: { background: C.surface, color: C.rust, border: `1px solid ${C.rust}` },
    quiet: { background: "transparent", color: C.muted, border: "1px solid transparent" },
  };
  const style = {
    ...tones[tone],
    fontFamily: FONT_BODY,
    fontWeight: 700,
    fontSize: small ? 12.5 : 14,
    padding: small ? "7px 10px" : "10px 14px",
    borderRadius: 9,
    cursor: disabled ? "default" : "pointer",
    opacity: disabled ? 0.5 : 1,
    textDecoration: "none",
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    whiteSpace: "nowrap",
  };
  if (href) {
    return (
      <a href={href} style={style} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <button type={type} form={form} style={style} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

// One quiet word beside the name, only when it tells you something. Plain
// "projected" jobs say nothing; problems are the only red on the screen.
function StatusNote({ job }) {
  let label = null;
  let color = C.muted;
  if (job.started) {
    label = job.overrun ? "on site · running long" : "on site";
    color = job.overrun ? C.rust : C.accent;
  } else if (job.conflictWith) {
    label = "overlaps";
    color = C.rust;
  } else if (job.late) {
    label = "late start";
    color = C.rust;
  }
  if (!label) return null;
  return <span style={{ fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: 600, color }}>{label}</span>;
}

// ── "Needs you" ───────────────────────────────────────────────────────

const NEED_STYLE = {
  conflict: { label: "Fix this", color: C.rust },
  start: { label: "Check in", color: C.muted },
  confirm: { label: "Next thing to do", color: C.muted },
  materials: { label: "Order", color: C.muted },
  gap: { label: "Heads up", color: C.muted },
};

function NeedActions({ need, data, act, onOpenLead, small }) {
  const job =
    data.jobs.find((j) => j.pieceId === need.pieceId) ||
    data.jobs.filter((j) => j.leadId === need.leadId).sort((a, b) => a.start.localeCompare(b.start))[0];
  const buttons = [];
  if (need.kind === "confirm" && job) {
    if (job.phone) {
      buttons.push(
        <Btn key="text" small={small} href={smsHref(job.phone, startText(job))}>
          Text {firstName(job.name)}
        </Btn>
      );
    }
    buttons.push(
      <Btn key="ok" small={small} tone="primary" onClick={() => act(() => api.confirmJob(job.leadId))}>
        ✓ Confirmed
      </Btn>
    );
  }
  if (need.kind === "start" && job) {
    buttons.push(
      <Btn key="go" small={small} tone="primary" onClick={() => act(() => api.pieceStarted(job.pieceId))}>
        ✓ Started
      </Btn>
    );
    buttons.push(
      <Btn key="flow" small={small} onClick={() => act(() => api.editPiece(job.pieceId, { locked: false }))}>
        Not yet, find the next spot
      </Btn>
    );
  }
  if (need.kind === "conflict" && job) {
    buttons.push(
      <Btn key="unlock" small={small} tone="primary" onClick={() => act(() => api.editPiece(job.pieceId, { locked: false }))}>
        Move it to the next open spot
      </Btn>
    );
  }
  if ((need.kind === "materials" || (need.also || []).some((a) => a.kind === "materials")) && job) {
    buttons.push(
      <Btn key="open" small={small} onClick={() => onOpenLead(job.leadId)}>
        Open job
      </Btn>
    );
  }
  if (need.kind === "gap") {
    buttons.push(
      <span key="days" style={{ fontFamily: FONT_BODY, fontSize: 13, color: C.muted }}>
        Open: {need.days.map((d) => fmtDay(d)).join(", ")}
      </span>
    );
  }
  return <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>{buttons}</div>;
}

function AlsoLines({ need }) {
  if (!need.also || !need.also.length) return null;
  return (
    <div style={{ marginTop: 6 }}>
      {need.also.map((a, i) => (
        <div key={i} style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: C.muted }}>
          Also: {a.title}
        </div>
      ))}
    </div>
  );
}

// One thing at a time. The rest stay folded away until asked for.
function NeedsPanel({ data, act, onOpenLead }) {
  const [showAll, setShowAll] = useState(false);
  const needs = data.needs;

  if (!needs.length) {
    return (
      <div style={{ ...card, display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ color: C.accent, fontSize: 18 }}>✓</span>
        <div style={{ fontFamily: FONT_BODY, fontSize: 15, color: C.ink }}>Nothing needs you right now.</div>
      </div>
    );
  }

  const [first, ...rest] = needs;
  const style = NEED_STYLE[first.kind];
  return (
    <div style={card}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, fontWeight: 600, color: style.color }}>{style.label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 18, color: C.ink, marginTop: 2, lineHeight: 1.3 }}>
        {first.title}
        {first.date && first.kind !== "gap" && !/today|tomorrow/i.test(first.title) ? <span style={{ color: C.muted, fontWeight: 500 }}> · {relDay(first.date, data.today)}</span> : null}
      </div>
      <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: C.muted, marginTop: 4, lineHeight: 1.45 }}>{first.detail}</div>
      <AlsoLines need={first} />
      <NeedActions need={first} data={data} act={act} onOpenLead={onOpenLead} />

      {rest.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <button type="button" onClick={() => setShowAll((v) => !v)} style={linkBtn}>
            {showAll ? "Hide the rest" : `${rest.length} more after this`}
          </button>
          {showAll &&
            rest.map((n, i) => (
              <div key={`${n.kind}-${n.leadId || n.crewId}-${i}`} style={{ padding: "12px 0", borderTop: `1px solid ${C.border}`, marginTop: i ? 0 : 10 }}>
                <div style={{ fontFamily: FONT_BODY, fontSize: 14.5, fontWeight: 600, color: n.kind === "conflict" ? C.rust : C.ink }}>
                  {n.title}
                  {n.date && n.kind !== "gap" && !/today|tomorrow/i.test(n.title) ? <span style={{ color: C.muted, fontWeight: 400 }}> · {relDay(n.date, data.today)}</span> : null}
                </div>
                <AlsoLines need={n} />
                <NeedActions need={n} data={data} act={act} onOpenLead={onOpenLead} small />
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

// ── one crew's lane ───────────────────────────────────────────────────

const BOOKED = "#A9C2B3"; // confirmed / on site
const PENCILED = "#DDE6E0"; // projected, could still move
const EMPTY_INHOUSE = "#F3DCD7"; // your crew with nothing to do: the one warm color

// The next two working weeks as plain blocks: no names, no letters. Solid
// = confirmed, pale = penciled in, warm = your crew has nothing that day.
// Weekends only show if the crew works them. Tap a day to mark it off.
function DayStrip({ crew, data, info, act }) {
  const days = [];
  for (let d = data.today; days.length < 10 && d < addDays(data.today, 28); d = addDays(d, 1)) {
    if (crew.workDays.includes(dayOfWeek(d)) || info.jobOnDay[d]) days.push(d);
  }
  const toggleOff = (d, isOff) => {
    const q = isOff
      ? `Put ${crew.name} back to work on ${fmtDay(d)}?`
      : `Mark ${fmtDay(d)} as a day off for ${crew.name}? Anything not confirmed slides back a day.`;
    if (window.confirm(q)) act(() => api.setCrewDayOff(crew.id, d, !isOff));
  };
  return (
    <div style={{ display: "flex", gap: 4, marginTop: 12 }}>
      {days.map((d, i) => {
        const holiday = holidayName(d);
        const off = crew.offDays.includes(d);
        const job = info.jobOnDay[d];
        const isToday = d === data.today;
        const weekBreak = i > 0 && dayOfWeek(d) < dayOfWeek(days[i - 1]);
        let bg = C.surfaceMuted;
        if (job) bg = job.started || job.locked ? BOOKED : PENCILED;
        else if (!holiday && !off && crew.kind === "inhouse") bg = EMPTY_INHOUSE;
        return (
          <div key={d} style={{ flex: 1, minWidth: 0, marginLeft: weekBreak ? 6 : 0 }}>
            <div style={{ fontFamily: FONT_BODY, fontSize: 10.5, color: isToday ? C.ink : C.muted, fontWeight: isToday ? 700 : 400, textAlign: "center" }}>
              {isToday ? "Today" : WEEKDAY_SHORT[dayOfWeek(d)].slice(0, 2)}
            </div>
            <button
              type="button"
              disabled={!!holiday}
              onClick={() => toggleOff(d, off)}
              title={holiday || (off ? "Day off" : job ? `${job.name} · ${job.label}` : "Open")}
              style={{
                display: "block",
                width: "100%",
                height: 22,
                marginTop: 3,
                borderRadius: 5,
                border: "none",
                padding: 0,
                cursor: holiday ? "default" : "pointer",
                background: off || holiday ? `repeating-linear-gradient(45deg, ${C.surfaceMuted}, ${C.surfaceMuted} 3px, #E4E8E2 3px, #E4E8E2 6px)` : bg,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

// one line, in words, about how full the next two weeks are
function LaneSummary({ crew, data, info }) {
  const open = [];
  if (crew.kind === "inhouse") {
    for (let d = data.today; open.length < 4 && d <= addDays(data.today, 20); d = addDays(d, 1)) {
      if (d > data.today && crew.workDays.includes(dayOfWeek(d)) && !crew.offDays.includes(d) && !holidayName(d) && !info.jobOnDay[d]) open.push(d);
    }
  }
  const through = crew.lane.bookedThrough;
  return (
    <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: C.muted, marginTop: 8 }}>
      {through ? `Booked through ${relDay(through, data.today)}` : "Nothing booked"}
      {open.length > 0 && (
        <span style={{ color: C.rust }}>
          {" "}
          · open {relDay(open[0], data.today)}
          {open.length > 1 ? ` + ${open.length - 1} more` : ""}
        </span>
      )}
    </div>
  );
}

// a combo job's other crew visits, shown only once the job is opened
function ComboLine({ job, data }) {
  if (!job.siblings || !job.siblings.length) return null;
  return (
    <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: C.muted, lineHeight: 1.5 }}>
      {job.siblings.map((s) => (
        <div key={s.pieceId}>
          {s.label} · {crewNameOf(data, s.crewId)} · {s.done ? "done" : s.started ? "on site" : relDay(s.start, data.today)}
        </div>
      ))}
    </div>
  );
}

function partRowsFrom(parts) {
  return (parts || []).map((p) => ({
    id: p.id,
    trade: (p.types || []).length === 1 ? p.types[0] : "",
    types: p.types || [],
    crewId: p.crewId || "",
  }));
}

// Assign each trade on this visit to its own crew or sub. Saving sends
// `parts` and does not ask the scheduler to move anyone.
function SplitEditor({ job, crews, act }) {
  const partsKey = (job.parts || []).map((p) => `${p.id}:${p.crewId}:${(p.types || []).join("+")}`).join("|");
  const [editing, setEditing] = useState((job.parts || []).length > 0);
  const [rows, setRows] = useState(() => partRowsFrom(job.parts));
  useEffect(() => {
    setRows(partRowsFrom(job.parts));
    setEditing((job.parts || []).length > 0);
    // partsKey is the contents; job.parts is read from this render when it changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partsKey]);

  const seed = () => {
    const types = (job.visitTypes || job.types || []).filter((t) => t && t !== "other");
    const crewId = job.visitCrewId || job.crewId;
    setRows(types.length ? types.map((t) => ({ id: null, trade: t, types: [t], crewId })) : [{ id: null, trade: "", types: [], crewId }]);
    setEditing(true);
  };

  const save = () => {
    const parts = rows.map((r) => ({
      id: r.id || undefined,
      types: r.types.length > 1 ? r.types : [r.trade],
      crewId: r.crewId,
    }));
    if (parts.some((p) => !p.types[0] || !p.crewId)) return;
    act(() => api.editPiece(job.pieceId, { parts }));
  };

  if (!editing) {
    return (
      <div>
        <button type="button" style={linkBtn} onClick={seed}>
          Split by trade
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={fieldLabel}>Trades on this visit</div>
      {rows.map((row, i) => (
        <div key={row.id || i} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {row.types.length > 1 ? (
            <span style={{ ...input, display: "inline-flex", alignItems: "center" }}>{workLabel(row.types)}</span>
          ) : (
            <select
              aria-label="Trade"
              value={row.trade}
              onChange={(e) => setRows((list) => list.map((r, j) => (j === i ? { ...r, trade: e.target.value, types: e.target.value ? [e.target.value] : [] } : r)))}
              style={input}
            >
              <option value="">Trade</option>
              {JOB_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Crew or sub"
            value={row.crewId}
            onChange={(e) => setRows((list) => list.map((r, j) => (j === i ? { ...r, crewId: e.target.value } : r)))}
            style={input}
          >
            <option value="">Crew or sub</option>
            {crews.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.kind === "sub" ? " · sub" : ""}
              </option>
            ))}
          </select>
          <Btn small tone="quiet" onClick={() => setRows((list) => list.filter((_, j) => j !== i))}>
            Remove
          </Btn>
        </div>
      ))}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Btn small onClick={() => setRows((list) => [...list, { id: null, trade: "", types: [], crewId: job.visitCrewId || job.crewId || "" }])}>
          Add a trade
        </Btn>
        <Btn small tone="primary" disabled={!rows.length || rows.some((r) => !(r.types.length > 1 || r.trade) || !r.crewId)} onClick={save}>
          Save trades
        </Btn>
        {(job.parts || []).length > 0 && (
          <Btn small tone="quiet" onClick={() => act(() => api.editPiece(job.pieceId, { parts: [] }))}>
            Use one crew
          </Btn>
        )}
      </div>
    </div>
  );
}

function JobRow({ job, crew, crews, data, act, onOpenLead, open, onToggle, canMoveUp, canMoveDown }) {
  const [dateDraft, setDateDraft] = useState(job.start);
  const [daysDraft, setDaysDraft] = useState(String(job.days));
  const [more, setMore] = useState(false);
  useEffect(() => {
    setDateDraft(job.start);
    setDaysDraft(String(job.days));
  }, [job.start, job.days]);
  useEffect(() => {
    if (!open) setMore(false);
  }, [open]);

  const onSite = job.started;
  const inLine = !onSite;
  const split = (job.parts || []).length > 0;
  const canConfirm = inLine && !job.locked;
  const canReorder = canConfirm && !split;
  const startsBy = job.start <= data.today;
  const waitsOn = onSite ? [] : (job.siblings || []).filter((s) => (job.preds || []).includes(s.pieceId) && !s.done);

  return (
    <div style={{ borderTop: `1px solid ${C.border}` }}>
      <button type="button" onClick={onToggle} style={{ display: "flex", alignItems: "baseline", gap: 14, width: "100%", background: "none", border: "none", padding: "13px 0", cursor: "pointer", textAlign: "left" }}>
        <div style={{ flex: "0 0 76px" }}>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 14, color: C.ink }}>{onSite ? "Now" : relDay(job.start, data.today)}</div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 12, color: C.muted }}>{onSite ? `till ${relDay(job.end, data.today)}` : subDate(job.start, data.today)}</div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontFamily: FONT_BODY, fontWeight: 600, fontSize: 15.5, color: C.ink }}>{job.name}</span>
            <StatusNote job={job} />
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: C.muted, marginTop: 1 }}>
            {job.label} · {job.days} day{job.days === 1 ? "" : "s"}
            {(job.parts || []).length > 1 ? ` · ${(job.parts || []).length} trades` : ""}
            {waitsOn.length > 0 && ` · after ${waitsOn.map((s) => s.label.toLowerCase()).join(" & ")}`}
          </div>
        </div>
        {job.locked && !onSite && <span title="Confirmed" style={{ color: C.accent, fontSize: 14 }}>✓</span>}
      </button>

      {open && (
        <div style={{ padding: "0 0 16px 90px", display: "flex", flexDirection: "column", gap: 12 }}>
          <ComboLine job={job} data={data} />
          <SplitEditor job={job} crews={crews} act={act} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {inLine && startsBy && (
              <Btn small tone="primary" onClick={() => act(() => api.pieceStarted(job.pieceId))}>
                Started
              </Btn>
            )}
            {onSite && (
              <Btn small tone="primary" onClick={() => act(() => api.pieceDone(job.pieceId))}>
                {split ? "This visit is done" : `${crew.name} is done`}
              </Btn>
            )}
            {canConfirm && (
              <Btn small tone="primary" onClick={() => act(() => api.confirmJob(job.leadId))}>
                Customer confirmed
              </Btn>
            )}
            {inLine && job.phone && (
              <Btn small href={smsHref(job.phone, startText(job))}>
                Text {firstName(job.name)}
              </Btn>
            )}
          </div>

          {canReorder && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Btn small disabled={!canMoveUp} onClick={() => act(() => api.movePiece(job.pieceId, "up"))}>
                Sooner
              </Btn>
              <Btn small disabled={!canMoveDown} onClick={() => act(() => api.movePiece(job.pieceId, "down"))}>
                Later
              </Btn>
            </div>
          )}

          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <button type="button" style={linkBtn} onClick={() => setMore((v) => !v)}>
              {more ? "Fewer options" : "More options"}
            </button>
            <button type="button" style={linkBtn} onClick={() => onOpenLead(job.leadId)}>
              Open the job
            </button>
          </div>

          {more && (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {canReorder && canMoveUp && (
                <div>
                  <Btn small onClick={() => act(() => api.movePiece(job.pieceId, "front"))}>
                    Move to next up
                  </Btn>
                </div>
              )}
              {inLine && (
                <label style={fieldLabel}>
                  Pick a date (locks it)
                  <span style={{ display: "flex", gap: 6, marginTop: 4 }}>
                    <input type="date" value={dateDraft} onChange={(e) => setDateDraft(e.target.value)} style={input} />
                    <Btn small disabled={!dateDraft || dateDraft === job.start} onClick={() => act(() => api.editPiece(job.pieceId, { startDate: dateDraft }))}>
                      Set
                    </Btn>
                  </span>
                </label>
              )}
              <label style={fieldLabel}>
                Work days{job.daysSetByHand ? "" : " (estimated)"}
                <span style={{ display: "flex", gap: 6, marginTop: 4 }}>
                  <input type="number" inputMode="decimal" min="0.5" step="0.5" value={daysDraft} onChange={(e) => setDaysDraft(e.target.value)} style={{ ...input, width: 70 }} />
                  <Btn small disabled={!(Number(daysDraft) > 0) || Number(daysDraft) === job.days} onClick={() => act(() => api.editPiece(job.pieceId, { days: Number(daysDraft) }))}>
                    Set
                  </Btn>
                  {job.daysSetByHand && (
                    <Btn small tone="quiet" onClick={() => act(() => api.editPiece(job.pieceId, { days: null }))}>
                      Use estimate
                    </Btn>
                  )}
                </span>
              </label>
              {crews.length > 1 && !split && (
                <label style={fieldLabel}>
                  Crew
                  <span style={{ display: "flex", marginTop: 4 }}>
                    <select value={crew.id} onChange={(e) => act(() => api.editPiece(job.pieceId, { crewId: e.target.value }))} style={input}>
                      {crews.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}{c.kind === "sub" ? " · sub" : ""}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
              )}
              {split && (
                <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: C.muted }}>Crews are set per trade above.</div>
              )}
              {inLine && job.locked && (
                <div>
                  <Btn small onClick={() => act(() => api.editPiece(job.pieceId, { locked: false }))}>
                    Unlock, let it move with the line
                  </Btn>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CrewLane({ crew, data, act, onOpenLead }) {
  const info = laneInfo(data, crew);
  const [openId, setOpenId] = useState(null);
  const todayOff = crew.offDays.includes(data.today);
  const movable = info.jobs.filter((j) => !j.started && !j.locked).map((j) => j.pieceId);

  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: C.ink }}>{crew.name}</span>
          <span style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: C.muted }}>{crew.kind === "inhouse" ? "your crew" : "sub"}</span>
        </div>
        {crew.workDays.includes(dayOfWeek(data.today)) && (
          <button
            type="button"
            style={{ ...linkBtn, color: todayOff ? C.rust : C.muted, fontWeight: 600, fontSize: 13 }}
            onClick={() => {
              const q = todayOff ? `Put ${crew.name} back to work today?` : `Rain day / day off for ${crew.name} today? Anything not confirmed slides back a day.`;
              if (window.confirm(q)) act(() => api.setCrewDayOff(crew.id, data.today, !todayOff));
            }}
          >
            {todayOff ? "Off today · undo" : "Rain day"}
          </button>
        )}
      </div>

      <DayStrip crew={crew} data={data} info={info} act={act} />
      <LaneSummary crew={crew} data={data} info={info} />

      <div style={{ marginTop: 10 }}>
        {info.jobs.map((job) => {
          const i = movable.indexOf(job.pieceId);
          return (
            <JobRow
              key={job.partId || job.pieceId}
              job={job}
              crew={crew}
              crews={data.crews}
              data={data}
              act={act}
              onOpenLead={onOpenLead}
              open={openId === job.pieceId}
              onToggle={() => setOpenId((id) => (id === job.pieceId ? null : job.pieceId))}
              canMoveUp={i > 0}
              canMoveDown={i >= 0 && i < movable.length - 1}
            />
          );
        })}
      </div>
    </div>
  );
}

// subs with nothing lined up: one quiet line each instead of a whole card
function IdleCrews({ crews }) {
  if (!crews.length) return null;
  return (
    <div style={{ ...card, padding: "12px 16px" }}>
      {crews.map((crew, i) => (
        <div key={crew.id} style={{ display: "flex", justifyContent: "space-between", fontFamily: FONT_BODY, fontSize: 14, padding: "6px 0", borderTop: i ? `1px solid ${C.border}` : "none" }}>
          <span style={{ color: C.ink }}>{crew.name}</span>
          <span style={{ color: C.muted }}>nothing lined up</span>
        </div>
      ))}
    </div>
  );
}

// ── crews & subs setup (owner) ────────────────────────────────────────

const CREW_FORM_ID = "rhx-crew-form";

const TRADE_OPTIONS = [...JOB_TYPES.map((t) => ({ key: t.key, label: t.label })), { key: "other", label: "Other" }];

function CrewForm({ crew, onSave, saving, formId }) {
  const [name, setName] = useState(crew?.name || "");
  const [kind, setKind] = useState(crew?.kind || "sub");
  const [workDays, setWorkDays] = useState(crew?.workDays || [1, 2, 3, 4, 5]);
  const [trades, setTrades] = useState(crew?.trades || []);
  const [phone, setPhone] = useState(crew?.phone || "");
  const [email, setEmail] = useState(crew?.email || "");
  const formRef = useRef(null);
  // bring the form into view inside the sheet when it opens (it's below the
  // crew list, which grows with every crew added)
  useEffect(() => {
    formRef.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const toggle = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <form
      id={formId}
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        if (!saving && name.trim() && workDays.length) onSave({ name: name.trim(), kind, workDays, trades, phone: phone.trim(), email: email.trim() });
      }}
      style={{ background: C.surfaceMuted, borderRadius: 10, padding: 14, marginTop: 10 }}
    >
      <label style={fieldLabel}>
        Name
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mike's Gutters" style={{ ...input, width: "100%", marginTop: 4 }} />
      </label>

      <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        <label style={{ ...fieldLabel, flex: "1 1 160px" }}>
          Phone <span style={{ color: C.muted, fontWeight: 400 }}>(to text them)</span>
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(801) 555-0123" style={{ ...input, width: "100%", marginTop: 4 }} />
        </label>
        <label style={{ ...fieldLabel, flex: "1 1 160px" }}>
          Email <span style={{ color: C.muted, fontWeight: 400 }}>(optional)</span>
          <input type="text" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" style={{ ...input, width: "100%", marginTop: 4 }} />
        </label>
      </div>

      <div style={{ ...fieldLabel, marginTop: 12 }}>Who is it?</div>
      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
        {[
          ["inhouse", "My crew (keep busy)"],
          ["sub", "A sub"],
        ].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setKind(k)} style={chip(kind === k)}>
            {label}
          </button>
        ))}
      </div>

      <div style={{ ...fieldLabel, marginTop: 12 }}>Days they work</div>
      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
        {WEEKDAY_SHORT.map((label, d) => (
          <button key={d} type="button" onClick={() => toggle(workDays, setWorkDays, d)} style={{ ...chip(workDays.includes(d)), padding: "7px 0", width: 40 }}>
            {label.slice(0, 2)}
          </button>
        ))}
      </div>

      <div style={{ ...fieldLabel, marginTop: 12 }}>Work they get automatically</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
        {TRADE_OPTIONS.map((t) => (
          <button key={t.key} type="button" onClick={() => toggle(trades, setTrades, t.key)} style={chip(trades.includes(t.key))}>
            {t.label}
          </button>
        ))}
      </div>
      <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: C.muted, marginTop: 6 }}>
        {kind === "inhouse"
          ? trades.length
            ? "Gets these first, before any sub. Your first in-house crew also gets any job no crew is set up for."
            : "Nothing picked: takes every job no other crew is set up for."
          : trades.length
          ? "Gets these unless your own crew is set up for them."
          : "Nothing picked: only gets jobs you hand to them."}
      </div>

    </form>
  );
}

function CrewsModal({ data, act, lastErrorRef, onClose }) {
  const [editing, setEditing] = useState(null); // crew id | "new" | null
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const viewport = useVisualViewportBox();
  useEffect(() => {
    window.history.pushState({ rhxModal: true }, "");
    const pop = () => onClose();
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  const editingCrew = editing && editing !== "new" ? data.crews.find((c) => c.id === editing) : null;

  const startEditing = (which) => {
    setFormError("");
    setEditing(which);
  };

  const save = async (body) => {
    if (saving) return;
    setSaving(true);
    setFormError("");
    const ok = await act(() => (editing === "new" ? api.addCrew(body) : api.editCrew(editing, body)));
    setSaving(false);
    if (ok) setEditing(null);
    // the schedule screen's error line sits behind this sheet, so repeat it here
    else setFormError((lastErrorRef && lastErrorRef.current) || "That didn't save. Try again.");
  };

  // Sit inside the part of the screen the iPhone keyboard leaves visible.
  // above the app's own bottom-sheet prompts (notifications, monthly goal,
  // maps), which share z-index 50 and are rendered later, so they used to
  // sit on top of this sheet and swallow taps on it
  const overlayStyle = { ...overlay, zIndex: 65, ...(viewport ? { top: viewport.top, height: viewport.height, bottom: "auto" } : null) };

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={sheet} onClick={(e) => e.stopPropagation()}>
        <div style={{ flexShrink: 0, padding: "22px 20px 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 19, color: C.ink }}>Crews & subs</div>
          <Btn small tone="quiet" onClick={onClose}>
            Done
          </Btn>
        </div>
        {!editing && (
        <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: C.muted, marginTop: 6 }}>
          Each crew gets its own line, so a sub's schedule never moves your crew's. When a job is won it goes to the crew set up for that kind of work, your own crew first.
        </div>
        )}
        </div>

        <div style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", padding: "0 20px 20px", WebkitOverflowScrolling: "touch" }}>

        {data.crews.map((crew) =>
          editing === crew.id ? (
            <CrewForm key={crew.id} formId={CREW_FORM_ID} crew={crew} onSave={save} saving={saving} />
          ) : (
            <button key={crew.id} type="button" onClick={() => startEditing(crew.id)} style={{ ...crewListRow }}>
              <span>
                <b>{crew.name}</b>
                <span style={{ color: C.muted }}>
                  {" "}
                  · {crew.kind === "inhouse" ? "In-house" : "Sub"} · {crew.workDays.map((d) => WEEKDAY_SHORT[d].slice(0, 2)).join(" ")}
                  {crew.phone ? ` · ${crew.phone}` : ""}
                </span>
              </span>
              <span style={{ color: C.accent, fontWeight: 700 }}>Edit</span>
            </button>
          )
        )}

        {editing === "new" ? (
          <CrewForm formId={CREW_FORM_ID} onSave={save} saving={saving} />
        ) : (
          <div style={{ marginTop: 14 }}>
            <Btn tone="primary" onClick={() => startEditing("new")}>
              + Add a crew or sub
            </Btn>
          </div>
        )}
        </div>

        {editing && (
          <div style={sheetFooter}>
            {formError && (
              <div role="alert" style={{ marginBottom: 10, padding: "10px 12px", borderRadius: 8, background: "#fbeaea", border: `1px solid ${C.rust}`, color: C.rust, fontFamily: FONT_BODY, fontSize: 14, fontWeight: 600 }}>
                {formError}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Btn tone="primary" type="submit" form={CREW_FORM_ID} disabled={saving}>
                {saving ? "Saving…" : "Save"}
              </Btn>
              <Btn onClick={() => startEditing(null)}>Cancel</Btn>
              {editingCrew && (
                <Btn
                  tone="danger"
                  onClick={() => {
                    if (window.confirm(`Remove ${editingCrew.name}? Their jobs go back to being assigned automatically.`)) {
                      act(() => api.deleteCrew(editingCrew.id)).then((ok) => ok && setEditing(null));
                    }
                  }}
                >
                  Remove
                </Btn>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── the screen ────────────────────────────────────────────────────────

export function ScheduleView({ editable, onOpenLead }) {
  const { data, error, busy, act, lastErrorRef } = useSchedule();
  const [showCrews, setShowCrews] = useState(false);

  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14, maxWidth: 720, width: "100%", margin: "0 auto", opacity: busy ? 0.7 : 1, transition: "opacity 120ms" }}>
      {editable && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <Btn small onClick={() => setShowCrews(true)} disabled={!data}>
            ⚙ Crews & subs
          </Btn>
        </div>
      )}
      {(error || data?.error) && (
        <div style={{ ...card, color: C.rust, fontFamily: FONT_BODY, fontSize: 14 }}>{error || data.error}</div>
      )}
      {!data ? (
        <div style={{ fontFamily: FONT_BODY, color: C.muted, padding: 20, textAlign: "center" }}>{error ? "" : "Loading the schedule…"}</div>
      ) : (
        <>
          {editable && !data.crews.some((c) => c.kind === "sub") && (
            <div style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: C.ink }}>Set up your crews first</div>
              <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: C.ink, lineHeight: 1.5 }}>
                Add each sub and tick the work they always do. Then every won job goes to the right crew on its own.
              </div>
              <div>
                <Btn tone="primary" onClick={() => setShowCrews(true)}>Set up crews</Btn>
              </div>
            </div>
          )}
          <NeedsPanel data={data} act={act} onOpenLead={onOpenLead} />
          {data.crews
            .filter((crew) => crew.kind === "inhouse" || data.jobs.some((j) => j.crewId === crew.id))
            .map((crew) => (
              <CrewLane key={crew.id} crew={crew} data={data} act={act} onOpenLead={onOpenLead} />
            ))}
          <IdleCrews crews={data.crews.filter((crew) => crew.kind !== "inhouse" && !data.jobs.some((j) => j.crewId === crew.id))} />
          <div style={{ display: "flex", gap: 14, justifyContent: "center", fontFamily: FONT_BODY, fontSize: 12, color: C.muted }}>
            <Legend color={BOOKED} label="Confirmed" />
            <Legend color={PENCILED} label="Penciled in" />
            <Legend color={EMPTY_INHOUSE} label="Open" />
          </div>
          {showCrews && <CrewsModal data={data} act={act} lastErrorRef={lastErrorRef} onClose={() => setShowCrews(false)} />}
        </>
      )}
    </div>
  );
}

function Legend({ color, label }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <span style={{ width: 12, height: 10, borderRadius: 3, background: color }} />
      {label}
    </span>
  );
}

// ── dashboard ticker ──────────────────────────────────────────────────

// The "who's next" ticker for the top of the dashboard: per crew, what's
// on today and who's up next, plus how many decisions are waiting.
export function UpNextTile({ onOpen }) {
  const { data } = useSchedule();
  if (!data) return null;
  const needCount = data.needs.length;
  const lanes = data.crews.map((crew) => ({ crew, ...laneInfo(data, crew) })).filter(({ crew, jobs }) => jobs.length || crew.kind === "inhouse");

  return (
    <button type="button" onClick={onOpen} style={{ ...card, textAlign: "left", cursor: "pointer", width: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 17, color: C.ink }}>Up next</span>
        <span style={{ fontFamily: FONT_BODY, fontSize: 13, color: needCount ? C.ink : C.muted, fontWeight: needCount ? 600 : 400 }}>
          {needCount ? `${needCount} thing${needCount === 1 ? "" : "s"} for you →` : "All set"}
        </span>
      </div>
      {lanes.map(({ crew, jobs, jobOnDay }, i) => {
        const now = jobOnDay[data.today];
        const offToday = crew.offDays.includes(data.today) || !crew.workDays.includes(dayOfWeek(data.today)) || holidayName(data.today);
        const next = jobs.find((j) => !j.started && j.pieceId !== now?.pieceId);
        const idle = !now && !offToday && crew.kind === "inhouse";
        return (
          <div key={crew.id} style={{ display: "flex", gap: 10, alignItems: "baseline", padding: "9px 0", marginTop: i ? 0 : 6, borderTop: i ? `1px solid ${C.border}` : "none", fontFamily: FONT_BODY, fontSize: 14 }}>
            <span style={{ flex: "0 0 38%", minWidth: 0, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{crew.name}</span>
            <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              <span style={{ color: idle ? C.rust : now ? C.ink : C.muted, fontWeight: now || idle ? 600 : 400 }}>
                {now ? now.name : idle ? "Open today" : next ? `${next.name} ${relDay(next.start, data.today)}` : offToday ? "Off today" : "Nothing lined up"}
              </span>
              {next && (now || idle) && (
                <span style={{ color: C.muted }}>
                  {" "}
                  · then {next.name} {relDay(next.start, data.today)}
                </span>
              )}
            </span>
          </div>
        );
      })}
    </button>
  );
}

// ── styles ────────────────────────────────────────────────────────────

const card = {
  background: C.surface,
  border: `1px solid ${C.border}`,
  borderRadius: 12,
  padding: 16,
  boxShadow: "0 1px 3px rgba(36,41,38,0.06)",
};

const cell = {
  width: "100%",
  height: 34,
  borderRadius: 6,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontFamily: FONT_BODY,
  fontSize: 10.5,
  fontWeight: 800,
  overflow: "hidden",
  padding: 0,
};

const linkBtn = {
  background: "none",
  border: "none",
  padding: 0,
  fontFamily: FONT_BODY,
  fontSize: 13.5,
  fontWeight: 700,
  color: C.accent,
  cursor: "pointer",
};

const fieldLabel = {
  display: "block",
  fontFamily: FONT_BODY,
  fontSize: 12.5,
  fontWeight: 700,
  color: C.muted,
};

const input = {
  padding: "8px 10px",
  borderRadius: 8,
  border: `1px solid ${C.border}`,
  background: C.surface,
  color: C.ink,
  fontFamily: FONT_BODY,
  fontSize: 16, // 16px+ keeps iOS from zooming in on focus
};

function chip(on) {
  return {
    fontFamily: FONT_BODY,
    fontSize: 13,
    fontWeight: 700,
    padding: "7px 12px",
    borderRadius: 999,
    border: `1.5px solid ${on ? C.accent : C.border}`,
    background: on ? C.accent : C.surface,
    color: on ? "#fff" : C.ink,
    cursor: "pointer",
  };
}

// Keeps a bottom sheet inside the part of the screen the on-screen keyboard
// leaves visible (iPhone Safari shrinks the visual viewport, not the layout
// one, so a plain inset:0 overlay ends up partly behind the keyboard).
function useVisualViewportBox() {
  const read = () => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    return vv ? { top: vv.offsetTop, height: vv.height } : null;
  };
  const [box, setBox] = useState(read);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const update = () => setBox({ top: vv.offsetTop, height: vv.height });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return box;
}

// Save / Cancel bar fixed at the bottom of the Crews & subs sheet (outside
// the scrolling part), so it's always on screen, keyboard open or not
const sheetFooter = {
  flexShrink: 0,
  padding: "12px 20px calc(16px + env(safe-area-inset-bottom, 0px))",
  borderTop: `1px solid ${C.border}`,
  background: C.surface,
};

const overlay = {
  position: "fixed",
  inset: 0,
  background: "rgba(36,41,38,0.5)",
  display: "flex",
  alignItems: "flex-end",
  justifyContent: "center",
  zIndex: 50,
};

const sheet = {
  background: C.surface,
  borderRadius: "16px 16px 0 0",
  width: "100%",
  maxWidth: 520,
  maxHeight: "88%",
  overflow: "hidden",
  display: "flex",
  flexDirection: "column",
};

const crewListRow = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  width: "100%",
  textAlign: "left",
  background: "none",
  border: "none",
  borderBottom: `1px solid ${C.border}`,
  padding: "12px 0",
  fontFamily: FONT_BODY,
  fontSize: 14,
  color: C.ink,
  cursor: "pointer",
  marginTop: 6,
};
