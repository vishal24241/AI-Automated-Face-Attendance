import test from "node:test";
import assert from "node:assert/strict";
import { buildAttendanceEmailHtml, buildAttendanceWorkbook, deliverDailyAttendanceReports, isValidEmail, summarizeAttendance } from "../server/services/attendanceEmailService.js";

test("attendance summary leaves unrecorded students pending and excludes them from denominator", () => {
  const summary = summarizeAttendance([{ present: true }, { present: false }, { present: null }]);
  assert.deepEqual(summary, { total: 3, present: 1, absent: 1, pending: 1, reviewed: 2, percentage: 50 });
  assert.equal(summarizeAttendance([{ present: null }]).percentage, null);
});

test("email helpers validate address and escape teacher controlled content", async () => {
  assert.equal(isValidEmail("staff@example.edu"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  const html = buildAttendanceEmailHtml({ teacherName: "<Teacher>", date: "2026-11-28", className: "A", section: "1", subject: "Math", summary: { total: 0, present: 0, absent: 0, pending: 0, percentage: null } });
  assert.match(html, /&lt;Teacher&gt;/);
  assert.match(html, /Attendance Percentage: N\/A/);
  const buffer = await buildAttendanceWorkbook({ date: "2026-11-28", className: "A", section: "1", subject: "Math", students: [{ name: "Student", registerNo: "REG-1", present: null }], summary: { total: 1, present: 0, absent: 0, pending: 1, percentage: null } });
  assert.ok(Buffer.from(buffer).byteLength > 1000);
});

test("approved report workflow sends once, attaches XLSX and logs provider response", async () => {
  const calls = [];
  const sent = [];
  const queryFn = async (sql, values = []) => {
    calls.push({ sql, values });
    if (sql.includes("select distinct r.teacher_id")) return [{ teacherId: "teacher-1", className: "MCA", section: "A", subject: "AI", email: "teacher@example.edu", username: "teacher", displayName: "Teacher Name" }];
    if (sql.includes("insert into public.attendance_email_deliveries")) return [{ id: "delivery-1" }];
    if (sql.includes("from public.students s")) return [{ name: "Present", registerNo: "R-1", present: true }, { name: "Pending", registerNo: "R-2", present: null }];
    if (sql.includes("update public.attendance_email_deliveries")) return [];
    throw new Error(`Unexpected query: ${sql}`);
  };
  const results = await deliverDailyAttendanceReports("2026-11-28", {
    queryFn,
    from: "reports@example.edu",
    transportFactory: () => ({ sendMail: async (message) => { sent.push(message); return { messageId: "provider-1", accepted: [message.to], rejected: [], response: "250 queued" }; } }),
  });
  assert.equal(results[0].status, "sent");
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /2026-11-28 \| MCA - A/);
  assert.match(sent[0].html, /Pending: 1/);
  assert.match(sent[0].attachments[0].filename, /Daily_Attendance_MCA_A_2026-11-28\.xlsx/);
  assert.equal(sent[0].attachments[0].contentType, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.ok(calls.some(({ sql }) => sql.includes("class_photo_attendance_reviews")));
  assert.ok(calls.some(({ sql, values }) => sql.includes("status=$2") && values[1] === "sent"));
});

test("delivery uniqueness suppresses a duplicate send", async () => {
  let sends = 0;
  const queryFn = async (sql) => {
    if (sql.includes("select distinct r.teacher_id")) return [{ teacherId: "teacher-1", className: "MCA", section: "A", subject: "AI", email: "teacher@example.edu" }];
    if (sql.includes("insert into public.attendance_email_deliveries")) return [];
    throw new Error("A duplicate report should not request its roster");
  };
  const result = await deliverDailyAttendanceReports("2026-11-28", { queryFn, transportFactory: () => ({ sendMail: async () => { sends += 1; } }) });
  assert.equal(result[0].status, "duplicate");
  assert.equal(sends, 0);
});

test("missing teacher email is logged as skipped without sending", async () => {
  const updates = [];
  const queryFn = async (sql) => {
    if (sql.includes("select distinct r.teacher_id")) return [{ teacherId: "teacher-1", className: "MCA", section: "A", subject: "AI", email: null }];
    if (sql.includes("insert into public.attendance_email_deliveries")) return [{ id: "delivery-1" }];
    if (sql.includes("update public.attendance_email_deliveries")) { updates.push(sql); return []; }
    throw new Error("No roster should be loaded for a missing email");
  };
  const result = await deliverDailyAttendanceReports("2026-11-28", { queryFn, transportFactory: () => { throw new Error("Must not send"); } });
  assert.equal(result[0].status, "skipped");
  assert.equal(updates.length, 1);
});

test("provider delivery failures are recorded and do not silently count as sent", async () => {
  const statuses = [];
  const queryFn = async (sql, values = []) => {
    if (sql.includes("select distinct r.teacher_id")) return [{ teacherId: "teacher-1", className: "MCA", section: "A", subject: "AI", email: "teacher@example.edu" }];
    if (sql.includes("insert into public.attendance_email_deliveries")) return [{ id: "delivery-1" }];
    if (sql.includes("from public.students s")) return [{ name: "Present", registerNo: "R-1", present: true }];
    if (sql.includes("update public.attendance_email_deliveries")) { statuses.push(values[1]); return []; }
    throw new Error(`Unexpected query: ${sql}`);
  };
  const result = await deliverDailyAttendanceReports("2026-11-28", {
    queryFn,
    from: "reports@example.edu",
    transportFactory: () => ({ sendMail: async () => { throw new Error("SMTP connection refused"); } }),
  });
  assert.equal(result[0].status, "failed");
  assert.deepEqual(statuses, ["failed"]);
});
