import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import test from "node:test";
import { disconnectDB, getPool } from "../server/utils/db.js";
import { persistAttendanceApproval } from "../server/services/attendanceApproval.js";

dotenv.config();

const enabled = process.env.RUN_SUPABASE_INTEGRATION === "true" && Boolean(process.env.DATABASE_URL);

test("Supabase teacher-approved attendance inserts record and audit atomically, then rolls back test data", { skip: !enabled }, async () => {
  const pool = getPool();
  const client = await pool.connect();
  const sessionId = randomUUID();
  let transactionStarted = false;
  try {
    const fixture = await client.query(
      `select t.id as teacher_id,t.subject,s.id as student_id,s.class_name,s.section
       from public.teachers t join public.teacher_students ts on ts.teacher_id=t.id
       join public.students s on s.id=ts.student_id
       order by t.created_at,s.name limit 1`
    );
    assert.ok(fixture.rows.length, "Supabase needs one teacher-linked student to run this test");
    const { teacher_id: teacherId, subject, student_id: studentId, class_name: className, section } = fixture.rows[0];

    await client.query("begin");
    transactionStarted = true;
    const count = await persistAttendanceApproval(client, {
      teacherId,
      className,
      section,
      subject,
      date: "2099-12-31",
      records: [{ studentId, present: true }],
      review: [],
      source: "manual",
      sessionId,
    });
    assert.equal(count, 1);
    const retried = await persistAttendanceApproval(client, {
      teacherId,
      className,
      section,
      subject,
      date: "2099-12-31",
      records: [{ studentId, present: true }],
      review: [],
      source: "manual",
      sessionId,
    });
    assert.equal(retried, 1, "retries with the same approval session should remain idempotent");
    const written = await client.query(
      "select (select count(*)::int from public.attendance where student_id=$1 and date='2099-12-31' and subject=$2) as attendance_count,(select count(*)::int from public.class_photo_attendance_reviews where session_id=$3) as approval_count",
      [studentId, subject, sessionId]
    );
    assert.deepEqual(written.rows[0], { attendance_count: 1, approval_count: 1 });
    await client.query("rollback");
    transactionStarted = false;
    const persisted = await pool.query(
      "select count(*)::int as count from public.attendance where student_id=$1 and date='2099-12-31' and subject=$2",
      [studentId, subject]
    );
    assert.equal(persisted.rows[0].count, 0, "integration fixture must not remain in Supabase");
  } finally {
    if (transactionStarted) await client.query("rollback").catch(() => undefined);
    client.release();
    await disconnectDB();
  }
});
