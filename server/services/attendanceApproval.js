export async function persistAttendanceApproval(client, { teacherId, className, section, subject, date, records, review, source, sessionId }) {
  const teacher = await client.query("select t.subject,to_jsonb(t)->'subjects' as subjects from public.teachers t where t.id=$1 for share", [teacherId]);
  const storedSubjects = teacher.rows[0]?.subjects;
  const configuredSubjects = Array.isArray(storedSubjects) && storedSubjects.length
    ? storedSubjects
    : (teacher.rows[0]?.subject ? [teacher.rows[0].subject] : []);
  if (!configuredSubjects.some((value) => value.toLocaleLowerCase() === subject.trim().toLocaleLowerCase())) {
    throw Object.assign(new Error("Select a subject configured for this teacher"), { status: 400 });
  }
  const ids = records.map((record) => record.studentId);
  const allowed = await client.query(
    "select s.id from public.students s join public.teacher_students ts on ts.student_id=s.id where ts.teacher_id=$1 and s.class_name=$2 and s.section=$3 and s.id=any($4::uuid[]) for update",
    [teacherId, className, section, ids]
  );
  if (allowed.rows.length !== ids.length) throw Object.assign(new Error("One or more students are outside your authorized class roster"), { status: 403 });
  for (const record of records) {
    await client.query("insert into public.attendance(student_id,date,subject,present) values($1,$2::date,$3,$4) on conflict(student_id,date,subject) do update set present=excluded.present", [record.studentId, date, subject, record.present]);
  }
  await client.query("insert into public.class_photo_attendance_reviews(teacher_id,class_name,section,subject,date,review,approved_student_ids,source,session_id) values($1,$2,$3,$4,$5::date,$6::jsonb,$7::uuid[],$8,$9::uuid) on conflict (session_id) where session_id is not null do nothing", [teacherId, className, section, subject, date, JSON.stringify({ records, faces: review }), records.filter((record) => record.present).map((record) => record.studentId), source, sessionId]);
  return ids.length;
}
