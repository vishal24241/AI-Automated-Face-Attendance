import { query } from "../utils/db.js";

const mapTeacher = (row) => row && ({
  ...row,
  _id: row.id,
  className: row.class_name,
  displayName: row.display_name || row.username,
  subjects: Array.isArray(row.subjects) && row.subjects.length ? row.subjects : (row.subject ? [row.subject] : []),
  async save() {
    const rows = await query(
      "update public.teachers set username=$2,password=$3,subject=$4,class_name=$5,section=$6,subjects=$7::jsonb,email=$8,display_name=$9 where id=$1 returning *",
      [this.id, this.username, this.password, this.subject, this.className, this.section, JSON.stringify(this.subjects || []), this.email || null, this.displayName || null]
    );
    Object.assign(this, mapTeacher(rows[0]));
    return this;
  },
});

const Teacher = {
  async findOne({ username }) {
    const rows = await query("select * from public.teachers where username=$1 limit 1", [username]);
    return mapTeacher(rows[0]);
  },
  async findById(id) {
    const rows = await query("select * from public.teachers where id=$1 limit 1", [id]);
    return mapTeacher(rows[0]);
  },
  async find() {
    return (await query("select * from public.teachers order by created_at")).map(mapTeacher);
  },
  async exists({ username }) {
    const rows = await query("select 1 from public.teachers where username=$1 limit 1", [username]);
    return rows.length > 0;
  },
  async create(values) {
    const rows = await query(
      "insert into public.teachers(username,password,subject,class_name,section,subjects,email,display_name) values($1,$2,$3,$4,$5,$6::jsonb,$7,$8) returning *",
      [values.username, values.password, values.subject, values.className, values.section, JSON.stringify(values.subjects || (values.subject ? [values.subject] : [])), values.email || null, values.displayName || null]
    );
    return mapTeacher(rows[0]);
  },
  async updateSubjects(id, subjects) {
    const defaultSubject = subjects[0] || "";
    const rows = await query(
      "update public.teachers set subjects=$2::jsonb,subject=$3 where id=$1 returning *",
      [id, JSON.stringify(subjects), defaultSubject]
    );
    return mapTeacher(rows[0]);
  },
  async updateProfile(id, { email, displayName }) {
    const rows = await query("update public.teachers set email=$2,display_name=$3 where id=$1 returning *", [id, email || null, displayName || null]);
    return mapTeacher(rows[0]);
  },
  async findByIdAndUpdate(id, update) {
    const additions = update.$addToSet?.students ?? update.$push?.students;
    if (additions) {
      await query("insert into public.teacher_students(teacher_id,student_id) values($1,$2) on conflict do nothing", [id, additions]);
    }
    return this.findById(id);
  },
  async getStudents(id) {
    const rows = await query(
      "select s.* from public.students s join public.teacher_students ts on ts.student_id=s.id where ts.teacher_id=$1 order by s.name",
      [id]
    );
    return rows;
  },
};

export default Teacher;
