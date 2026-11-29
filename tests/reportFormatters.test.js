import assert from "node:assert/strict";
import test from "node:test";
import { attendanceCsv, attendancePdf, attendanceSummary } from "../server/services/reportFormatters.js";

const rows = [
  { date: "2026-11-28", studentName: 'Doe, "Jane"', registerNo: "A-1", className: "MCA", section: "A", subject: "AI", present: true },
  { date: "2026-11-28", studentName: "John", registerNo: "A-2", className: "MCA", section: "A", subject: "AI", present: false },
  { date: "2026-11-28", studentName: "Jane", registerNo: "B-1", className: "BCA", section: "B", subject: "Math", present: true },
];

test("attendance summaries use only persisted statuses as the denominator", () => {
  const summary = attendanceSummary(rows);
  assert.equal(summary.recorded, 3);
  assert.equal(summary.present, 2);
  assert.equal(summary.absent, 1);
  assert.ok(Math.abs(summary.percentage - 200 / 3) < 1e-10);
  assert.deepEqual(summary.bySubject.map(({ name, recorded, present }) => [name, recorded, present]), [["AI", 2, 1], ["Math", 1, 1]]);
});

test("CSV quotes values and escapes embedded quotes", () => {
  const csv = attendanceCsv(rows);
  assert.ok(csv.startsWith("\uFEFF\"Date\""));
  assert.ok(csv.includes('"Doe, ""Jane"""'));
  assert.ok(attendanceCsv([{ ...rows[0], studentName: "=HYPERLINK(\"x\")" }]).includes("'=HYPERLINK"));
});

test("PDF export includes a valid header, xref and empty-result explanation", () => {
  const pdf = attendancePdf([], { fromDate: "2026-11-28", toDate: "2026-11-28" }).toString("ascii");
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.includes("No attendance records match these filters."));
  assert.ok(pdf.includes("xref\n"));
  assert.ok(pdf.endsWith("%%EOF"));
});
