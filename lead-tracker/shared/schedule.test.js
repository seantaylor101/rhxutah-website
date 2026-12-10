import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSchedule as build, pickCrew, estimateJobDays, jobTypeOf, workTypesOf, addDays, holidayName, planPieces, crewForType } from "./schedule.js";

// single-piece jobs: each lead is its own one piece (same id)
function buildSchedule({ leads, ...rest }) {
  const pieces = leads.map((l) => ({
    id: l.id,
    leadId: l.id,
    types: workTypesOf(l),
    crewId: l.crewId,
    queuePos: l.queuePos,
    startDate: l.startDate,
    locked: l.scheduleLocked,
    days: null,
    startedAt: l.stage === "progress" ? "x" : null,
  }));
  return build({ leads, pieces, ...rest });
}

// 2026-12-07 is a Monday
const MON = "2026-12-07";
const crew = { id: "mine", name: "My Crew", kind: "inhouse", workDays: [1, 2, 3, 4, 5], offDays: [], trades: [] };
const gutterSub = { id: "gsub", name: "Gutter Sub", kind: "sub", workDays: [1, 2, 3, 4, 5, 6], offDays: [], trades: ["gutters"] };

let n = 0;
function job(over) {
  n++;
  return { id: `j${n}`, name: `Job ${n}`, stage: "won", crewId: "mine", queuePos: n, scheduleLocked: 0, startDate: null, job: "Stucco", actualWorkDays: 2, ...over };
}

test("jobs in line run back to back on work days only", () => {
  const a = job({ actualWorkDays: 3 });
  const b = job({ actualWorkDays: 3 });
  const { slots } = buildSchedule({ crews: [crew], leads: [a, b], today: MON });
  assert.equal(slots[a.id].start, MON);
  assert.equal(slots[a.id].end, "2026-12-09");
  // Thu, Fri, then skips the weekend to Mon
  assert.equal(slots[b.id].start, "2026-12-10");
  assert.equal(slots[b.id].end, "2026-12-14");
  assert.equal(slots[b.id].position, 2);
});

test("a locked job keeps its date and others flow around it, small jobs filling the gap", () => {
  const locked = job({ scheduleLocked: 1, startDate: "2026-12-09", actualWorkDays: 2 }); // Wed-Thu
  const big = job({ actualWorkDays: 3 }); // can't fit Mon-Tue
  const small = job({ actualWorkDays: 1 }); // fits Mon
  const { slots, crews } = buildSchedule({ crews: [crew], leads: [locked, big, small], today: MON });
  assert.equal(slots[locked.id].start, "2026-12-09");
  assert.equal(slots[big.id].start, "2026-12-11"); // Fri, Mon, Tue
  assert.equal(slots[small.id].start, MON);
  assert.deepEqual(crews.mine.openDays.slice(0, 1), ["2026-12-08"]);
});

test("a day off pushes unlocked work back a day", () => {
  const a = job({ actualWorkDays: 2 });
  const rainy = { ...crew, offDays: [MON] };
  const { slots } = buildSchedule({ crews: [rainy], leads: [a], today: MON });
  assert.equal(slots[a.id].start, "2026-12-08");
});

test("a job in progress past its estimate keeps holding today", () => {
  const a = job({ stage: "progress", startDate: "2026-12-01", actualWorkDays: 2 });
  const b = job({ actualWorkDays: 1 });
  const { slots } = buildSchedule({ crews: [crew], leads: [a, b], today: MON });
  assert.equal(slots[a.id].overrun, true);
  assert.equal(slots[a.id].end, MON);
  assert.equal(slots[b.id].start, "2026-12-08");
});

test("a locked date that passed without starting is flagged late", () => {
  const a = job({ scheduleLocked: 1, startDate: "2026-12-02" });
  const { slots } = buildSchedule({ crews: [crew], leads: [a], today: MON });
  assert.equal(slots[a.id].late, true);
  assert.equal(slots[a.id].start, MON);
});

test("two locked jobs on the same days are reported as a conflict", () => {
  const a = job({ scheduleLocked: 1, startDate: MON, actualWorkDays: 2 });
  const b = job({ scheduleLocked: 1, startDate: "2026-12-08", actualWorkDays: 1 });
  const { slots } = buildSchedule({ crews: [crew], leads: [a, b], today: MON });
  assert.equal(slots[b.id].conflictWith, a.id);
});

test("a sub's lane never moves the in-house crew", () => {
  const mineJob = job({ actualWorkDays: 2 });
  const subJob = job({ crewId: "gsub", job: "Gutters", actualWorkDays: 1 });
  const { slots, crews } = buildSchedule({ crews: [crew, gutterSub], leads: [mineJob, subJob], today: MON });
  assert.equal(slots[mineJob.id].start, MON);
  assert.equal(slots[subJob.id].start, MON);
  assert.equal(crews.gsub.order.length, 1);
});

test("unlocked jobs never start before `earliest`", () => {
  const a = job({ actualWorkDays: 1 });
  const { slots } = buildSchedule({ crews: [crew], leads: [a], today: MON, earliest: addDays(MON, 1) });
  assert.equal(slots[a.id].start, "2026-12-08");
});

test("pickCrew: named in-house trade, then a sub's trade, then the catch-all crew", () => {
  const sidingOnly = { ...crew, trades: ["sidingFull", "stucco"] };
  assert.equal(pickCrew({ job: "Stucco patch" }, [sidingOnly, gutterSub]), "mine");
  assert.equal(pickCrew({ job: "Seamless gutters" }, [sidingOnly, gutterSub]), "gsub");
  // nobody does decks: falls back to in-house
  assert.equal(pickCrew({ job: "Deck rebuild" }, [sidingOnly, gutterSub]), "mine");
  // a crew that takes anything still loses gutters to the sub you gave them to
  assert.equal(pickCrew({ job: "Gutters" }, [crew, gutterSub]), "gsub");
  assert.equal(pickCrew({ job: "Siding" }, [crew, gutterSub]), "mine");
});

test("holidays are skipped", () => {
  const a = job({ actualWorkDays: 2 });
  const { slots } = buildSchedule({ crews: [crew], leads: [a], today: "2026-12-24" });
  // Thu 24th, skip Christmas Friday and the weekend, Mon 28th
  assert.equal(slots[a.id].start, "2026-12-24");
  assert.equal(slots[a.id].end, "2026-12-28");
  assert.equal(holidayName("2026-11-26"), "Thanksgiving");
  assert.equal(holidayName("2026-05-25"), "Memorial Day");
  assert.equal(holidayName("2026-09-07"), "Labor Day");
});

test("estimateJobDays uses an explicit number, then pace, then the default", () => {
  assert.equal(estimateJobDays({ job: "Siding", actualWorkDays: 4 }), 4);
  assert.equal(estimateJobDays({ job: "Siding", revenue: 20000 }, { sidingFull: { value: 0.5, sample: 3 } }), 10);
  assert.equal(estimateJobDays({ job: "Gutters" }), 1);
  assert.equal(jobTypeOf("Hardie siding, Lehi"), "sidingFull");
});

// Sean's real setup (crew names are placeholders: the real ones live in the app)
const myCrew = { id: "my", name: "My Crew", kind: "inhouse", workDays: [1, 2, 3, 4, 5], trades: ["gutters", "drainage", "sidingRepairVinyl"] };
const fredy = { id: "fredy", name: "Siding sub", kind: "sub", workDays: [1, 2, 3, 4, 5], trades: ["sidingFull", "sidingRepairHardie"] };
const painter = { id: "paint", name: "Paint sub", kind: "sub", workDays: [1, 2, 3, 4, 5], trades: ["paint"] };
const plaster = { id: "plaster", name: "Stucco sub", kind: "sub", workDays: [1, 2, 3, 4, 5], trades: ["stucco"] };
const realCrews = [myCrew, fredy, painter, plaster];
const crewFor = (lead) => pickCrew(typeof lead === "string" ? { job: lead } : lead, realCrews);

test("Sean's routing: gutters, guards and in-ground drains go to the in-house crew", () => {
  assert.equal(crewFor("Seamless gutters"), "my");
  assert.equal(crewFor("Gutter guards, Draper"), "my");
  assert.equal(crewFor("In-ground drains"), "my");
  assert.equal(crewFor("French drain + downspout extensions"), "my");
});

test("Sean's routing: full siding and Hardie repairs to the siding sub, vinyl/aluminum repairs in-house", () => {
  assert.equal(crewFor("Hardie siding, Lehi"), "fredy");
  assert.equal(crewFor("Full re-side, vinyl"), "fredy");
  assert.equal(crewFor("Hardie repair"), "fredy");
  assert.equal(crewFor("Vinyl siding repair"), "my");
  assert.equal(crewFor("Aluminum siding repair - hail"), "my");
  // from the estimate answers instead of the title
  assert.equal(crewFor({ job: "Smith siding", estimateBasics: { trades: ["siding", "repair"], existingExterior: ["fiberCement"] } }), "fredy");
  assert.equal(crewFor({ job: "Smith siding", estimateBasics: { trades: ["siding", "repair"], existingExterior: ["vinyl"] } }), "my");
  assert.equal(crewFor({ job: "Smith", estimateBasics: JSON.stringify({ trades: ["siding"], existingExterior: ["vinyl"] }) }), "fredy");
});

test("Sean's routing: painting and stucco/stone/foundation plaster to their subs", () => {
  assert.equal(crewFor("Exterior paint"), "paint");
  assert.equal(crewFor("Painting - trim"), "paint");
  assert.equal(crewFor("Stucco repair"), "plaster");
  assert.equal(crewFor("Stone veneer"), "plaster");
  assert.equal(crewFor("Foundation plaster"), "plaster");
  assert.equal(crewFor({ job: "Jones", estimateBasics: { trades: ["stucco"] } }), "plaster");
});

test("a job nobody's set up for, or a mixed job, lands somewhere sensible", () => {
  // no crew does lighting: the in-house crew catches it
  assert.equal(crewFor("Permanent lighting"), "my");
  // biggest piece of work decides: siding + gutters is a siding job
  assert.deepEqual(workTypesOf({ job: "Hardie siding + gutters" }), ["sidingFull", "gutters"]);
  assert.equal(crewFor("Hardie siding + gutters"), "fredy");
});

// ── combo jobs ────────────────────────────────────────────────────────
const crewOfReal = (t) => crewForType(t, realCrews);
const plan = (job) => planPieces(workTypesOf({ job }), crewOfReal).map((p) => `${p.crewId}:${p.types.join("+")}`);

test("combo jobs split into one visit per crew, in house order", () => {
  assert.deepEqual(plan("Hardie siding + gutters"), ["fredy:sidingFull", "my:gutters"]);
  assert.deepEqual(plan("Stucco repair, paint, gutters"), ["plaster:stucco", "paint:paint", "my:gutters"]);
  // same crew, nobody in between: one trip
  assert.deepEqual(plan("Gutters + in-ground drains"), ["my:gutters+drainage"]);
  assert.deepEqual(plan("Vinyl siding repair and new gutters"), ["my:sidingRepairVinyl+gutters"]);
  // same crew but the painter has to go in between: two trips
  assert.deepEqual(plan("Vinyl siding repair, paint, gutters"), ["my:sidingRepairVinyl", "paint:paint", "my:gutters"]);
  // drains don't wait on anything: they join a visit that can happen right
  // away, but don't wait around with gutters that are waiting on siding
  assert.deepEqual(plan("Vinyl repair, gutters, french drain"), ["my:sidingRepairVinyl+gutters+drainage"]);
  assert.deepEqual(plan("Hardie siding, gutters, french drain"), ["fredy:sidingFull", "my:gutters", "my:drainage"]);
});

test("a combo's later piece waits for the earlier one, in another crew's line", () => {
  const lead = { id: "L", stage: "won", job: "Hardie siding + gutters" };
  const pieces = [
    { id: "a", leadId: "L", types: ["sidingFull"], crewId: "fredy", queuePos: 1 },
    { id: "b", leadId: "L", types: ["gutters"], crewId: "my", queuePos: 1 },
  ];
  const { slots } = build({ crews: realCrews, leads: [lead], pieces, today: MON });
  assert.equal(slots.a.start, MON);
  assert.equal(slots.a.end, "2026-12-15"); // 7 days
  assert.equal(slots.b.start, "2026-12-16"); // the day after siding wraps
  assert.deepEqual(slots.b.preds, ["a"]);
});

test("the in-house crew fills the wait with other work", () => {
  const combo = { id: "L", stage: "won", job: "Hardie siding + gutters" };
  const other = { id: "M", stage: "won", job: "Gutters" };
  const pieces = [
    { id: "a", leadId: "L", types: ["sidingFull"], crewId: "fredy", queuePos: 1 },
    { id: "b", leadId: "L", types: ["gutters"], crewId: "my", queuePos: 1 },
    { id: "c", leadId: "M", types: ["gutters"], crewId: "my", queuePos: 2 },
  ];
  const { slots } = build({ crews: realCrews, leads: [combo, other], pieces, today: MON });
  // M is later in line but the crew would otherwise sit idle waiting on siding
  assert.equal(slots.c.start, MON);
  assert.equal(slots.b.start, "2026-12-16");
});

test("a locked piece booked before the work it waits on is flagged", () => {
  const lead = { id: "L", stage: "scheduled", job: "Hardie siding + gutters" };
  const pieces = [
    { id: "a", leadId: "L", types: ["sidingFull"], crewId: "fredy", queuePos: 1 },
    { id: "b", leadId: "L", types: ["gutters"], crewId: "my", queuePos: 1, locked: 1, startDate: "2026-12-09" },
  ];
  const { slots } = build({ crews: realCrews, leads: [lead], pieces, today: MON });
  assert.equal(slots.b.orderProblem, "a");
});

test("finished pieces drop out; the rest of the job keeps its place", () => {
  const lead = { id: "L", stage: "progress", job: "Hardie siding + gutters" };
  const pieces = [
    { id: "a", leadId: "L", types: ["sidingFull"], crewId: "fredy", queuePos: 1, startedAt: "x", doneAt: "y", startDate: "2026-11-30" },
    { id: "b", leadId: "L", types: ["gutters"], crewId: "my", queuePos: 1 },
  ];
  const { slots, crews } = build({ crews: realCrews, leads: [lead], pieces, today: MON });
  assert.equal(slots.a, undefined);
  assert.equal(slots.b.start, MON);
  assert.equal(crews.fredy.order.length, 0);
});

test("older timestamp-style start dates don't break the schedule", () => {
  const crews = [{ id: "c", name: "My Crew", kind: "inhouse", workDays: [1, 2, 3, 4, 5], offDays: [], trades: [] }];
  const pieces = [
    { id: "p1", leadId: "A", types: ["gutters"], crewId: "c", queuePos: 1, startedAt: "x", startDate: "2026-12-07T00:00:00.000Z" },
    { id: "p2", leadId: "B", types: ["gutters"], crewId: "c", queuePos: 2, locked: 1, startDate: "2026-12-15T07:00:00.000Z" },
  ];
  const leads = [
    { id: "A", stage: "progress", job: "Gutters" },
    { id: "B", stage: "scheduled", job: "Gutters" },
  ];
  const { slots } = build({ crews, pieces, leads, today: "2026-12-09", earliest: "2026-12-10" });
  assert.equal(slots.p1.start, "2026-12-07");
  assert.equal(slots.p2.start, "2026-12-15");
});

// Dec 28 2026 is a Monday. Kauer's one visit is roof + siding, split onto
// two subs, while Schuelke's gutters stay on the in-house crew those same days.
test("a visit split by trade occupies each sub's lane and does not conflict with another crew", () => {
  const dave = { id: "dave", name: "Dave & Taylor", kind: "inhouse", workDays: [1, 2, 3, 4, 5], offDays: [], trades: ["gutters"] };
  const erick = { id: "erick", name: "Erick Funn", kind: "sub", workDays: [1, 2, 3, 4, 5], offDays: [], trades: ["roof"] };
  const fredy = { id: "fredy", name: "Fredy", kind: "sub", workDays: [1, 2, 3, 4, 5], offDays: [], trades: ["sidingFull", "soffitFascia"] };
  const leads = [
    { id: "kauer", stage: "scheduled", job: "Roof siding soffit" },
    { id: "schuelke", stage: "scheduled", job: "Gutters" },
    { id: "other-roof", stage: "scheduled", job: "Roof" },
  ];
  const pieces = [
    { id: "erick-other", leadId: "other-roof", types: ["roof"], crewId: "erick", queuePos: 3, locked: 1, startDate: "2026-12-28", days: 1 },
    { id: "schuelke-gutters", leadId: "schuelke", types: ["gutters"], crewId: "dave", queuePos: 2, locked: 1, startDate: "2026-12-28", days: 1 },
    {
      id: "kauer-work",
      leadId: "kauer",
      types: ["roof", "sidingFull", "soffitFascia"],
      crewId: "dave",
      queuePos: 1,
      locked: 1,
      startDate: "2026-12-28",
      days: 2,
      parts: [
        { id: "part-roof", crewId: "erick", types: ["roof"] },
        { id: "part-side", crewId: "fredy", types: ["sidingFull", "soffitFascia"] },
      ],
    },
  ];
  const { slots, crews } = build({ crews: [dave, erick, fredy], leads, pieces, today: "2026-12-10" });

  assert.equal(slots["part-roof"].crewId, "erick");
  assert.equal(slots["part-roof"].start, "2026-12-28");
  assert.equal(slots["part-side"].crewId, "fredy");
  assert.equal(slots["part-side"].start, "2026-12-28");
  assert.equal(slots["part-side"].label, "Siding + Soffit & fascia");
  // same days as Schuelke, different lane: not a conflict
  assert.equal(slots["schuelke-gutters"].conflictWith, null);
  assert.equal(slots["part-side"].conflictWith, null);
  assert.deepEqual(crews.dave.order, ["schuelke-gutters"]);
  assert.ok(!crews.dave.order.includes("kauer-work"));
  // Erick's own lane still reports a real overlap with his other roof job.
  // Conflict is recorded on the visit placed second (same as any other lane).
  assert.equal(slots["part-roof"].conflictWith, "erick-other");
  assert.equal(slots["erick-other"].conflictWith, null);
  assert.deepEqual(crews.erick.order, ["kauer-work", "erick-other"]);
  assert.deepEqual(crews.fredy.order, ["kauer-work"]);
});

test("two trades on the same sub share that lane without conflicting with each other", () => {
  const fredy = { id: "fredy", name: "Fredy", kind: "sub", workDays: [1, 2, 3, 4, 5], offDays: [], trades: [] };
  const lead = { id: "L", stage: "scheduled", job: "Siding and soffit" };
  const pieces = [
    {
      id: "visit",
      leadId: "L",
      types: ["sidingFull", "soffitFascia"],
      crewId: "fredy",
      queuePos: 1,
      locked: 1,
      startDate: "2026-12-28",
      days: 2,
      parts: [
        { id: "a", crewId: "fredy", types: ["sidingFull"] },
        { id: "b", crewId: "fredy", types: ["soffitFascia"] },
      ],
    },
  ];
  const { slots, crews } = build({ crews: [fredy], leads: [lead], pieces, today: "2026-12-10" });
  assert.equal(slots.a.conflictWith, null);
  assert.equal(slots.b, undefined);
  assert.equal(slots.a.label, "Siding + Soffit & fascia");
  assert.deepEqual(crews.fredy.order, ["visit"]);
});
