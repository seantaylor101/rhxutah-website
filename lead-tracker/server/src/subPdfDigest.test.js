import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";

// keep the test off the real database
process.env.DB_PATH = path.join(os.tmpdir(), `subPdfDigest-test-${process.pid}.db`);
const { buildSubPdfReport, nextWeekRange } = await import("./subPdfDigest.js");

const lead = (over = {}) => ({
  name: "Bell",
  job: "Siding replacement",
  startDate: "2026-12-08",
  payees: "[]",
  jobDetails: "",
  ...over,
});

test("next week runs Monday through Sunday after the Friday", () => {
  assert.deepEqual(nextWeekRange("2026-12-04"), { from: "2026-12-07", to: "2026-12-13" });
});

test("lists what each sub still needs and skips ones that are done", () => {
  const payees = [
    { id: "a", name: "Fredy", instructions: "" },
    { id: "b", name: "Alex", instructions: "Tear off north wall", pdfSentAt: "2026-12-01T10:00:00Z", pdfSentForDate: "2026-12-08" },
    { id: "c", name: "Dave", instructions: "Gutters", pdfSentAt: "2026-12-01T10:00:00Z", pdfSentForDate: "2026-12-03" },
  ];
  const jobDetails = JSON.stringify({ materialsByPayee: { b: { ordered: true, supplier: "ABC" }, c: { subProviding: true } } });
  const { lines, open } = buildSubPdfReport([lead({ payees: JSON.stringify(payees), jobDetails })]);
  assert.equal(open, 2);
  assert.equal(lines[0], "• Tuesday, Dec 8 — Bell - Siding replacement → Fredy: write instructions, order materials, send PDF");
  assert.equal(lines[1], "• Tuesday, Dec 8 — Bell - Siding replacement → Dave: resend PDF (job was rescheduled)");
});

test("flags a scheduled job with nobody assigned", () => {
  const { lines, noPayees } = buildSubPdfReport([lead()]);
  assert.equal(noPayees, 1);
  assert.match(lines[0], /no sub\/PM assigned yet/);
});
