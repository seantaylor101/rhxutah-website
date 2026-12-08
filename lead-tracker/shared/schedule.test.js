import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSchedule, pickCrew, estimateJobDays, jobTypeOf, workTypesOf, addDays, holidayName } from "./schedule.js";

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
