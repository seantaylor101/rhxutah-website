import React, { useState, useEffect, useCallback } from "react";
import { api } from "../api.js";
import { JOB_TYPES, addDays, dayOfWeek, holidayName } from "../../../shared/schedule.js";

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

// the app's validated categorical palette (App.jsx LANE_COLORS): adjacent
// slots stay distinct, which is what matters for jobs side by side in a strip
const JOB_COLORS = [
  { bg: "#2a78d6", text: C.ink },
  { bg: "#eb6834", text: C.ink },
  { bg: "#1baf7a", text: C.ink },
  { bg: "#eda100", text: C.ink },
  { bg: "#e87ba4", text: C.ink },
  { bg: "#008300", text: "#fff" },
  { bg: "#4a3aa7", text: "#fff" },
  { bg: "#e34948", text: C.ink },
];

const WEEKDAY_LETTER = ["S", "M", "T", "W", "T", "F", "S"];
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
    try {
      setData(await fn());
      setError("");
      return true;
    } catch (err) {
      setError(err.message || "That didn't save. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  return { data, error, busy, reload, act };
}

// per-crew lookups the screen needs over and over
function laneInfo(data, crew) {
  const jobs = data.jobs.filter((j) => j.crewId === crew.id).sort((a, b) => a.position - b.position);
  const colorOf = {};
  let n = 0;
  for (const j of jobs) if (!colorOf[j.leadId]) colorOf[j.leadId] = JOB_COLORS[n++ % JOB_COLORS.length];
  const jobOnDay = {};
  for (const j of jobs) for (const d of j.workdays || []) jobOnDay[d] ||= j;
  return { jobs, colorOf, jobOnDay };
}

// ── shared bits ───────────────────────────────────────────────────────

function Btn({ children, onClick, tone = "plain", disabled, href, small }) {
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
    <button type="button" style={style} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function StatusPill({ job }) {
  let label = "Projected";
  let color = C.muted;
  let bg = C.surfaceMuted;
  if (job.started) {
    label = job.overrun ? "On site · running long" : "On site";
    color = "#fff";
    bg = job.overrun ? C.rust : C.progress;
  } else if (job.conflictWith) {
    label = "Overlaps";
    color = "#fff";
    bg = C.rust;
  } else if (job.late) {
    label = "Late start";
    color = "#fff";
    bg = C.rust;
  } else if (job.locked) {
    label = "Confirmed";
    color = "#fff";
    bg = C.scheduled;
  }
  return (
    <span
      style={{
        fontFamily: FONT_BODY,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: 0.3,
        textTransform: "uppercase",
        color,
        background: bg,
        borderRadius: 999,
        padding: "2px 8px",
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </span>
  );
}

// ── "Needs you" ───────────────────────────────────────────────────────

const NEED_STYLE = {
  conflict: { label: "Fix this", color: C.rust },
  start: { label: "Check in", color: C.progress },
  confirm: { label: "Do this next", color: C.accent },
  materials: { label: "Order", color: C.amber },
  gap: { label: "Heads up", color: C.info },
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
        <div key={i} style={{ fontFamily: FONT_BODY, fontSize: 13.5, fontWeight: 600, color: NEED_STYLE[a.kind].color }}>
          + {a.title}
        </div>
      ))}
    </div>
  );
}

function NeedsPanel({ data, act, onOpenLead }) {
  const [showAll, setShowAll] = useState(false);
  const needs = data.needs;

  if (!needs.length) {
    return (
      <div style={{ ...card, borderLeft: `6px solid ${C.accent}` }}>
        <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 18, color: C.ink }}>You're clear.</div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: C.muted, marginTop: 4 }}>
          Nothing needs a decision right now. The line keeps itself in order.
        </div>
      </div>
    );
  }

  const [first, ...rest] = needs;
  const style = NEED_STYLE[first.kind];
  return (
    <div style={{ ...card, borderLeft: `6px solid ${style.color}` }}>
      <div style={{ fontFamily: FONT_BODY, fontSize: 11.5, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: style.color }}>
        {style.label}
      </div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 19, color: C.ink, marginTop: 4 }}>
        {first.title}
        {first.date && first.kind !== "gap" ? <span style={{ color: C.muted, fontWeight: 600 }}> · {relDay(first.date, data.today)}</span> : null}
      </div>
      <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: C.muted, marginTop: 4 }}>{first.detail}</div>
      <AlsoLines need={first} />
      <NeedActions need={first} data={data} act={act} onOpenLead={onOpenLead} />

      {rest.length > 0 && (
        <div style={{ marginTop: 14, borderTop: `1px solid ${C.border}`, paddingTop: 10 }}>
          <button type="button" onClick={() => setShowAll((v) => !v)} style={linkBtn}>
            {showAll ? "Hide the rest" : `${rest.length} more after this`}
          </button>
          {showAll &&
            rest.map((n, i) => (
              <div key={`${n.kind}-${n.leadId || n.crewId}-${i}`} style={{ padding: "10px 0", borderBottom: i < rest.length - 1 ? `1px solid ${C.border}` : "none" }}>
                <div style={{ fontFamily: FONT_BODY, fontSize: 14, fontWeight: 700, color: C.ink }}>
                  <span style={{ color: NEED_STYLE[n.kind].color }}>●</span> {n.title}
                  {n.date && n.kind !== "gap" ? <span style={{ color: C.muted, fontWeight: 600 }}> · {relDay(n.date, data.today)}</span> : null}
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

// how far out the in-house crew is booked: the "will they have work next
// week" answer, as one bar
function Runway({ crew, today }) {
  const lane = crew.lane;
  const days = lane.daysBooked;
  const color = days < 5 ? C.rust : days < 10 ? C.amber : C.accent;
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: FONT_BODY, fontSize: 13, color: C.ink }}>
        <span>
          <b style={{ color }}>{days}</b> work day{days === 1 ? "" : "s"} lined up
        </span>
        <span style={{ color: C.muted }}>{lane.bookedThrough ? `booked through ${relDay(lane.bookedThrough, today)}` : "nothing booked"}</span>
      </div>
      <div style={{ height: 8, borderRadius: 4, background: C.surfaceMuted, marginTop: 5, overflow: "hidden" }}>
        <div style={{ width: `${Math.min(100, (days / 20) * 100)}%`, height: "100%", background: color, borderRadius: 4 }} />
      </div>
    </div>
  );
}

// the next two weeks, one cell per day. Weekends shrink, days off show as
// "Off", and an empty day for the in-house crew is red so it can't hide.
// Tapping a day toggles it as a day off (rain, holiday, sub busy elsewhere).
function DayStrip({ crew, data, info, act }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(data.today, i));
  const toggleOff = (d, isOff) => {
    const q = isOff
      ? `Put ${crew.name} back to work on ${fmtDay(d)}?`
      : `Mark ${fmtDay(d)} as a day off for ${crew.name}? Anything not confirmed slides back a day.`;
    if (window.confirm(q)) act(() => api.setCrewDayOff(crew.id, d, !isOff));
  };
  return (
    <div style={{ display: "flex", gap: 3, overflowX: "auto", marginTop: 12, paddingBottom: 2 }}>
      {days.map((d) => {
        const dow = dayOfWeek(d);
        const working = crew.workDays.includes(dow);
        const holiday = holidayName(d);
        const off = crew.offDays.includes(d);
        const job = info.jobOnDay[d];
        const isToday = d === data.today;
        const head = (
          <div style={{ fontFamily: FONT_BODY, fontSize: 10, fontWeight: 700, color: isToday ? C.ink : C.muted, textAlign: "center" }}>
            {WEEKDAY_LETTER[dow]}
            <br />
            {Number(d.slice(8))}
          </div>
        );
        if (!working && !job) {
          return (
            <div key={d} style={{ flex: "0 0 16px" }}>
              {head}
              <div style={{ height: 34, borderRadius: 5, background: C.surfaceMuted, marginTop: 3 }} />
            </div>
          );
        }
        let body;
        if (holiday) {
          body = <div style={{ ...cell, background: C.surfaceMuted, color: C.muted }} title={holiday}>Hol</div>;
        } else if (off) {
          body = (
            <button
              type="button"
              onClick={() => toggleOff(d, true)}
              style={{ ...cell, background: `repeating-linear-gradient(45deg, ${C.surfaceMuted}, ${C.surfaceMuted} 4px, #dfe3dc 4px, #dfe3dc 8px)`, color: C.muted, border: "none", cursor: "pointer" }}
            >
              Off
            </button>
          );
        } else if (job) {
          const col = info.colorOf[job.leadId];
          body = (
            <button
              type="button"
              onClick={() => toggleOff(d, false)}
              style={{ ...cell, background: col.bg, color: col.text, border: "none", cursor: "pointer", opacity: job.started || job.locked ? 1 : 0.6 }}
              title={`${job.name} · ${job.label}`}
            >
              {job.name.slice(0, 3)}
            </button>
          );
        } else {
          const inhouse = crew.kind === "inhouse";
          body = (
            <button
              type="button"
              onClick={() => toggleOff(d, false)}
              style={{
                ...cell,
                background: inhouse ? "#fbeceb" : C.surface,
                color: inhouse ? C.rust : C.muted,
                border: `1.5px dashed ${inhouse ? C.rust : C.border}`,
                cursor: "pointer",
              }}
            >
              {inhouse ? "Open" : ""}
            </button>
          );
        }
        return (
          <div key={d} style={{ flex: "1 0 36px", minWidth: 36 }}>
            {head}
            <div style={{ marginTop: 3, borderRadius: 6, outline: isToday ? `2px solid ${C.ink}` : "none", outlineOffset: 1 }}>{body}</div>
          </div>
        );
      })}
    </div>
  );
}

// for a combo job: the job's other crew visits, and what this one waits on
function ComboLine({ job, data }) {
  if (!job.siblings || !job.siblings.length) return null;
  const waitsOn = job.started ? [] : job.siblings.filter((s) => job.preds.includes(s.pieceId) && !s.done);
  return (
    <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: C.muted, marginTop: 3, lineHeight: 1.45 }}>
      {waitsOn.length > 0 && (
        <div style={{ color: C.scheduled, fontWeight: 700 }}>
          ⏳ After {waitsOn.map((s) => `${crewNameOf(data, s.crewId)}'s ${s.label.toLowerCase()}`).join(" and ")}
        </div>
      )}
      <div>
        Also:{" "}
        {job.siblings
          .map((s) => `${s.label} (${crewNameOf(data, s.crewId)}) ${s.done ? "✓ done" : s.started ? "on site" : relDay(s.start, data.today)}`)
          .join(" · ")}
      </div>
    </div>
  );
}

function JobRow({ job, color, crew, crews, data, act, onOpenLead, open, onToggle, canMoveUp, canMoveDown }) {
  const [dateDraft, setDateDraft] = useState(job.start);
  const [daysDraft, setDaysDraft] = useState(String(job.days));
  useEffect(() => {
    setDateDraft(job.start);
    setDaysDraft(String(job.days));
  }, [job.start, job.days]);

  const onSite = job.started;
  const inLine = !onSite;
  const movable = inLine && !job.locked;
  const startsBy = job.start <= data.today;

  return (
    <div style={{ borderTop: `1px solid ${C.border}` }}>
      <button type="button" onClick={onToggle} style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", background: "none", border: "none", padding: "12px 0", cursor: "pointer", textAlign: "left" }}>
        <div
          style={{
            flex: "0 0 38px",
            height: 38,
            borderRadius: 19,
            background: color.bg,
            color: color.text,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: FONT_DISPLAY,
            fontWeight: 800,
            fontSize: onSite ? 11 : 16,
            opacity: onSite || job.locked ? 1 : 0.75,
          }}
        >
          {onSite ? "NOW" : job.position}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 16, color: C.ink }}>{job.name}</span>
            <StatusPill job={job} />
          </div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 13, color: C.muted, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {job.label} · {job.days} day{job.days === 1 ? "" : "s"}
          </div>
          <ComboLine job={job} data={data} />
        </div>
        <div style={{ textAlign: "right", flex: "0 0 auto" }}>
          <div style={{ fontFamily: FONT_BODY, fontWeight: 700, fontSize: 14, color: C.ink }}>{onSite ? `till ${relDay(job.end, data.today)}` : relDay(job.start, data.today)}</div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 12, color: C.muted }}>{subDate(onSite ? job.end : job.start, data.today)}</div>
        </div>
      </button>

      {open && (
        <div style={{ padding: "0 0 14px 50px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {inLine && startsBy && (
              <Btn small tone="primary" onClick={() => act(() => api.pieceStarted(job.pieceId))}>
                ✓ Started
              </Btn>
            )}
            {onSite && (
              <Btn small tone="primary" onClick={() => act(() => api.pieceDone(job.pieceId))}>
                ✓ {crew.name} is done
              </Btn>
            )}
            {inLine && job.phone && (
              <Btn small href={smsHref(job.phone, startText(job))}>
                Text {firstName(job.name)} the date
              </Btn>
            )}
            {movable && (
              <Btn small tone="primary" onClick={() => act(() => api.confirmJob(job.leadId))}>
                ✓ Customer confirmed
              </Btn>
            )}
            {inLine && job.locked && (
              <Btn small onClick={() => act(() => api.editPiece(job.pieceId, { locked: false }))}>
                Unlock, let it move with the line
              </Btn>
            )}
          </div>

          {movable && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Btn small disabled={!canMoveUp} onClick={() => act(() => api.movePiece(job.pieceId, "up"))}>
                ▲ Sooner
              </Btn>
              <Btn small disabled={!canMoveDown} onClick={() => act(() => api.movePiece(job.pieceId, "down"))}>
                ▼ Later
              </Btn>
              <Btn small disabled={!canMoveUp} onClick={() => act(() => api.movePiece(job.pieceId, "front"))}>
                Next up
              </Btn>
            </div>
          )}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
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
            {crews.length > 1 && (
              <label style={fieldLabel}>
                Crew
                <span style={{ display: "flex", marginTop: 4 }}>
                  <select value={crew.id} onChange={(e) => act(() => api.editPiece(job.pieceId, { crewId: e.target.value }))} style={input}>
                    {crews.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            )}
          </div>

          <div>
            <Btn small tone="quiet" onClick={() => onOpenLead(job.leadId)}>
              Open the full job →
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
}

function CrewLane({ crew, data, act, onOpenLead }) {
  // the first in-house crew also catches any work no crew is set up for
  const catchAll = data.crews.find((c) => c.kind === "inhouse")?.id === crew.id;
  const info = laneInfo(data, crew);
  const [openId, setOpenId] = useState(null);
  const inhouse = crew.kind === "inhouse";
  const todayOff = crew.offDays.includes(data.today);
  const movable = info.jobs.filter((j) => !j.started && !j.locked).map((j) => j.pieceId);

  return (
    <div style={{ ...card, borderTop: `5px solid ${inhouse ? C.accent : C.info}` }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 18, color: C.ink }}>{crew.name}</div>
          <div style={{ fontFamily: FONT_BODY, fontSize: 12, fontWeight: 700, letterSpacing: 0.5, textTransform: "uppercase", color: inhouse ? C.accent : C.info }}>
            {inhouse ? "In-house" : "Sub"}
            {crew.trades.length ? ` · ${crew.trades.map((t) => JOB_TYPES.find((x) => x.key === t)?.label || "Other").join(", ")}` : ""}
            {catchAll ? (crew.trades.length ? " + anything unassigned" : " · everything") : ""}
          </div>
        </div>
        {crew.workDays.includes(dayOfWeek(data.today)) && (
          <Btn
            small
            tone={todayOff ? "danger" : "plain"}
            onClick={() => {
              const q = todayOff ? `Put ${crew.name} back to work today?` : `Rain day / day off for ${crew.name} today? Anything not confirmed slides back a day.`;
              if (window.confirm(q)) act(() => api.setCrewDayOff(crew.id, data.today, !todayOff));
            }}
          >
            {todayOff ? "Off today · undo" : "☂ Rain day"}
          </Btn>
        )}
      </div>

      {inhouse && <Runway crew={crew} today={data.today} />}
      <DayStrip crew={crew} data={data} info={info} act={act} />

      <div style={{ marginTop: 12 }}>
        {info.jobs.length === 0 ? (
          <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: C.muted, padding: "10px 0", borderTop: `1px solid ${C.border}` }}>
            Nobody in line. Won jobs land here on their own.
          </div>
        ) : (
          info.jobs.map((job) => {
            const i = movable.indexOf(job.pieceId);
            return (
              <JobRow
                key={job.pieceId}
                job={job}
                color={info.colorOf[job.leadId]}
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
          })
        )}
      </div>
    </div>
  );
}

// ── crews & subs setup (owner) ────────────────────────────────────────

const TRADE_OPTIONS = [...JOB_TYPES.map((t) => ({ key: t.key, label: t.label })), { key: "other", label: "Other" }];

function CrewForm({ crew, onSave, onDelete, onCancel }) {
  const [name, setName] = useState(crew?.name || "");
  const [kind, setKind] = useState(crew?.kind || "sub");
  const [workDays, setWorkDays] = useState(crew?.workDays || [1, 2, 3, 4, 5]);
  const [trades, setTrades] = useState(crew?.trades || []);
  const toggle = (list, set, v) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div style={{ background: C.surfaceMuted, borderRadius: 10, padding: 14, marginTop: 10 }}>
      <label style={fieldLabel}>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mike's Gutters" style={{ ...input, width: "100%", marginTop: 4 }} />
      </label>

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

      <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        <Btn tone="primary" disabled={!name.trim() || !workDays.length} onClick={() => onSave({ name: name.trim(), kind, workDays, trades })}>
          Save
        </Btn>
        <Btn onClick={onCancel}>Cancel</Btn>
        {onDelete && (
          <Btn tone="danger" onClick={onDelete}>
            Remove
          </Btn>
        )}
      </div>
    </div>
  );
}

function CrewsModal({ data, act, onClose }) {
  const [editing, setEditing] = useState(null); // crew id | "new" | null
  useEffect(() => {
    window.history.pushState({ rhxModal: true }, "");
    const pop = () => onClose();
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  const save = (body) =>
    act(() => (editing === "new" ? api.addCrew(body) : api.editCrew(editing, body))).then((ok) => ok && setEditing(null));

  return (
    <div style={overlay} onClick={onClose}>
      <div style={sheet} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 19, color: C.ink }}>Crews & subs</div>
          <Btn small tone="quiet" onClick={onClose}>
            Done
          </Btn>
        </div>
        <div style={{ fontFamily: FONT_BODY, fontSize: 13.5, color: C.muted, marginTop: 6 }}>
          Each crew gets its own line, so a sub's schedule never moves your crew's. When a job is won it goes to the crew set up for that kind of work, your own crew first.
        </div>

        {data.crews.map((crew) =>
          editing === crew.id ? (
            <CrewForm
              key={crew.id}
              crew={crew}
              onSave={save}
              onCancel={() => setEditing(null)}
              onDelete={() => {
                if (window.confirm(`Remove ${crew.name}? Their jobs go back to being assigned automatically.`)) {
                  act(() => api.deleteCrew(crew.id)).then((ok) => ok && setEditing(null));
                }
              }}
            />
          ) : (
            <button key={crew.id} type="button" onClick={() => setEditing(crew.id)} style={{ ...crewListRow }}>
              <span>
                <b>{crew.name}</b>
                <span style={{ color: C.muted }}>
                  {" "}
                  · {crew.kind === "inhouse" ? "In-house" : "Sub"} · {crew.workDays.map((d) => WEEKDAY_SHORT[d].slice(0, 2)).join(" ")}
                </span>
              </span>
              <span style={{ color: C.accent, fontWeight: 700 }}>Edit</span>
            </button>
          )
        )}

        {editing === "new" ? (
          <CrewForm onSave={save} onCancel={() => setEditing(null)} />
        ) : (
          <div style={{ marginTop: 14 }}>
            <Btn tone="primary" onClick={() => setEditing("new")}>
              + Add a crew or sub
            </Btn>
          </div>
        )}
      </div>
    </div>
  );
}

// ── the screen ────────────────────────────────────────────────────────

export function ScheduleView({ editable, onOpenLead }) {
  const { data, error, busy, act } = useSchedule();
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
        <div style={{ ...card, borderLeft: `6px solid ${C.rust}`, color: C.rust, fontFamily: FONT_BODY, fontSize: 14 }}>{error || data.error}</div>
      )}
      {!data ? (
        <div style={{ fontFamily: FONT_BODY, color: C.muted, padding: 20, textAlign: "center" }}>{error ? "" : "Loading the schedule…"}</div>
      ) : (
        <>
          {editable && !data.crews.some((c) => c.kind === "sub") && (
            <div style={{ ...card, borderLeft: `6px solid ${C.accent}`, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 17, color: C.ink }}>Set up your crews first</div>
              <div style={{ fontFamily: FONT_BODY, fontSize: 14, color: C.ink, lineHeight: 1.5 }}>
                Add each sub and tick the work they always do. Then every won job goes to the right crew on its own.
              </div>
              <div>
                <Btn tone="primary" onClick={() => setShowCrews(true)}>Set up crews</Btn>
              </div>
            </div>
          )}
          <NeedsPanel data={data} act={act} onOpenLead={onOpenLead} />
          {data.crews.map((crew) => (
            <CrewLane key={crew.id} crew={crew} data={data} act={act} onOpenLead={onOpenLead} />
          ))}
          <div style={{ fontFamily: FONT_BODY, fontSize: 12.5, color: C.muted, lineHeight: 1.5 }}>
            Won jobs line up here on their own and start dates flow back to back. Faded = projected, solid = confirmed or on site.
            Tap a job for options, or tap a day to mark it off.
          </div>
          {showCrews && <CrewsModal data={data} act={act} onClose={() => setShowCrews(false)} />}
        </>
      )}
    </div>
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
    <button type="button" onClick={onOpen} style={{ ...card, textAlign: "left", cursor: "pointer", width: "100%", borderTop: `5px solid ${C.accent}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 17, color: C.ink }}>Up Next</span>
        {needCount > 0 ? (
          <span style={{ fontFamily: FONT_BODY, fontSize: 12, fontWeight: 800, color: "#fff", background: C.rust, borderRadius: 999, padding: "3px 10px" }}>
            {needCount} need{needCount === 1 ? "s" : ""} you
          </span>
        ) : (
          <span style={{ fontFamily: FONT_BODY, fontSize: 12, fontWeight: 700, color: C.accent }}>All set</span>
        )}
      </div>
      {lanes.map(({ crew, jobs, colorOf, jobOnDay }) => {
        const now = jobOnDay[data.today];
        const offToday = crew.offDays.includes(data.today) || !crew.workDays.includes(dayOfWeek(data.today)) || holidayName(data.today);
        const next = jobs.find((j) => !j.started && j.pieceId !== now?.pieceId);
        return (
          <div key={crew.id} style={{ marginTop: 12 }}>
            <div style={{ fontFamily: FONT_BODY, fontSize: 11.5, fontWeight: 800, letterSpacing: 0.6, textTransform: "uppercase", color: crew.kind === "inhouse" ? C.accent : C.info }}>
              {crew.name}
            </div>
            <div style={{ display: "flex", alignItems: "stretch", gap: 6, marginTop: 4 }}>
              <TickerChip
                label="Today"
                text={now ? now.name : offToday ? "Off" : crew.kind === "inhouse" ? "Open!" : "Nothing"}
                color={now ? colorOf[now.leadId] : null}
                alarm={!now && !offToday && crew.kind === "inhouse"}
              />
              <div style={{ alignSelf: "center", color: C.muted, fontSize: 16 }}>›</div>
              <TickerChip label={next ? `Next · ${relDay(next.start, data.today)}` : "Next"} text={next ? next.name : "Nobody yet"} color={next ? colorOf[next.leadId] : null} faded={next && !next.locked} />
              {jobs.length > (now ? 1 : 0) + (next ? 1 : 0) && (
                <div style={{ alignSelf: "center", fontFamily: FONT_BODY, fontSize: 12, color: C.muted, whiteSpace: "nowrap" }}>
                  +{jobs.length - (now ? 1 : 0) - (next ? 1 : 0)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </button>
  );
}

function TickerChip({ label, text, color, alarm, faded }) {
  return (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        borderRadius: 8,
        padding: "6px 10px",
        background: color ? color.bg : alarm ? "#fbeceb" : C.surfaceMuted,
        color: color ? color.text : alarm ? C.rust : C.muted,
        border: alarm ? `1.5px dashed ${C.rust}` : "1.5px solid transparent",
        opacity: faded ? 0.75 : 1,
      }}
    >
      <div style={{ fontFamily: FONT_BODY, fontSize: 10.5, fontWeight: 700, opacity: 0.85 }}>{label}</div>
      <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 800, fontSize: 14.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</div>
    </div>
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
  padding: "22px 20px 30px",
  width: "100%",
  maxWidth: 520,
  maxHeight: "88vh",
  overflowY: "auto",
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
