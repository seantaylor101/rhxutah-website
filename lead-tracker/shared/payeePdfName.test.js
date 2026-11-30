import { test } from "node:test";
import assert from "node:assert/strict";
import { jobTitle, scheduledDayLabel, payeePdfFilename } from "./payeePdfName.js";

test("job title is customer + job, falling back to what exists", () => {
  assert.equal(jobTitle({ name: "Bell", job: "Siding replacement" }), "Bell - Siding replacement");
  assert.equal(jobTitle({ name: "Bell" }), "Bell");
  assert.equal(jobTitle({ address: "113 E 475 S" }), "113 E 475 S");
  assert.equal(jobTitle({}), "Job");
});

test("scheduled day reads the plain date without time zone drift", () => {
  assert.equal(scheduledDayLabel("2026-12-01"), "Tuesday, Dec 1");
  assert.equal(scheduledDayLabel(""), "");
  assert.equal(scheduledDayLabel("not a date"), "");
});

test("file name is the job and the day, never the payee", () => {
  assert.equal(
    payeePdfFilename({ name: "Bell", job: "Siding replacement", startDate: "2026-12-01" }),
    "Bell - Siding replacement - Tue Dec 1.pdf"
  );
  assert.equal(payeePdfFilename({ name: "Cindy & Layne's" }), "Cindy & Layne s.pdf");
  assert.equal(payeePdfFilename({}), "Job.pdf");
});
