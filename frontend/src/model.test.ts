import { expect, it } from "vitest";
import { group, cents, preview, totals, type Row } from "./model";
it("groups calendar dates across years", () => {
  expect(
    ["2026-12-26", "2026-12-27", "2027-01-03", "2027-01-04"].map((d) =>
      group(d, "2026-12-27"),
    ),
  ).toEqual(["Overdue", "Today", "Upcoming", ""]);
});
it("validates dollar precision before conversion", () => {
  expect(["0", "0.01", "12.34", "-1", "1.234", ""].map(cents)).toEqual([
    0,
    1,
    1234,
    null,
    null,
    null,
  ]);
});
it("keeps the previous board intact for rollback", () => {
  const saved = [
    { id: 1, stage: "New", value: 10000, probability: "33", position: 0 },
  ] as Row[];
  const draft = preview(saved, 1, "Proposal", 0, "2026-12-27");
  expect(totals(draft).expected).toBe(5000);
  expect(totals(saved).expected).toBe(3300);
  expect(saved[0].stage).toBe("New");
});
