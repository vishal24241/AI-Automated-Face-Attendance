import assert from "node:assert/strict";
import test from "node:test";
import { persistAttendanceApproval } from "../server/services/attendanceApproval.js";

const teacherId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const studentId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function fakeClient(rows, subjects = ["AI"]) {
  const calls = [];
  return { calls, async query(sql, values) {
    calls.push({ sql, values });
    if (sql.startsWith("select t.subject,to_jsonb(t)")) return { rows: [{ subject: "AI", subjects }] };
    if (sql.startsWith("select s.id")) return { rows };
    return { rows: [] };
  } };
}

const input = (extra = {}) => ({
  teacherId, className: "MCA", section: "A", subject: "AI", date: "2026-11-27",
  records: [{ studentId, present: true }], review: [], source: "manual",
  sessionId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", ...extra,
});

test("attendance writes and approval history are issued only after roster authorization", async () => {
  const client = fakeClient([{ id: studentId, face_recognition_consent: true }]);
  assert.equal(await persistAttendanceApproval(client, input()), 1);
  assert.equal(client.calls.filter((call) => call.sql.startsWith("insert into public.attendance")).length, 1);
  const audit = client.calls.find((call) => call.sql.includes("class_photo_attendance_reviews"));
  assert.ok(audit);
  assert.equal(audit.values[0], teacherId);
  assert.equal(audit.values[7], "manual");
  assert.equal(audit.values[8], "cccccccc-cccc-4ccc-8ccc-cccccccccccc");
});

test("an unauthorized student causes no attendance writes", async () => {
  const client = fakeClient([]);
  await assert.rejects(() => persistAttendanceApproval(client, input()), { status: 403 });
  assert.equal(client.calls.some((call) => call.sql.startsWith("insert into public.attendance")), false);
});

test("approval rejects a subject outside the teacher's configured list", async () => {
  const client = fakeClient([{ id: studentId, face_recognition_consent: false }]);
  await assert.rejects(() => persistAttendanceApproval(client, input({ subject: "Math" })), { status: 400 });
  assert.equal(client.calls.some((call) => call.sql.startsWith("insert into public.attendance")), false);
});
