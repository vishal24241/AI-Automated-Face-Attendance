import { query, withTransaction } from "../utils/db.js";
import { normalizeFaceReferencePhotos } from "../utils/faceReferences.js";

const mapStudent = (row, attendance = [], teachers = []) => {
  if (!row) return null;
  const { face_reference_photos: storedReferences, ...studentRow } = row;
  return {
  ...studentRow,
  _id: row.id,
  class: row.class_name,
  registerNo: row.register_no,
  faceRecognitionConsent: row.face_recognition_consent === true,
  faceReferencePhotos: normalizeFaceReferencePhotos(storedReferences),
  attendance,
  teachers,
  async save() {
    await withTransaction(async (client) => {
      await client.query(
        "update public.students set name=$2,class_name=$3,section=$4,register_no=$5,username=$6,password=$7,photo=$8,face_recognition_consent=$9,face_reference_photos=$10::jsonb where id=$1",
        [this.id, this.name, this.class, this.section, this.registerNo, this.username, this.password, this.photo, this.faceRecognitionConsent === true, JSON.stringify(normalizeFaceReferencePhotos(this.faceReferencePhotos))]
      );
      await client.query("delete from public.teacher_students where student_id=$1", [this.id]);
      for (const teacherId of this.teachers || []) {
        await client.query("insert into public.teacher_students(teacher_id,student_id) values($1,$2) on conflict do nothing", [teacherId, this.id]);
      }
      for (const record of this.attendance || []) {
        await client.query(
          "insert into public.attendance(student_id,date,subject,present) values($1,$2,$3,$4) on conflict(student_id,date,subject) do update set present=excluded.present",
          [this.id, record.date, record.subject, record.present]
        );
      }
    });
    return this;
  },
  };
};

const load = async (row) => {
  if (!row) return null;
  const [attendanceRows, teacherRows] = await Promise.all([
    query("select date::text as date,subject,present from public.attendance where student_id=$1 order by date", [row.id]),
    query("select teacher_id from public.teacher_students where student_id=$1", [row.id]),
  ]);
  return mapStudent(row, attendanceRows, teacherRows.map((item) => item.teacher_id));
};

const Student = {
  async findOne(filter = {}) {
    const params = [];
    const where = [];
    const add = (column, value) => { params.push(value); where.push(`${column}=$${params.length}`); };
    if (filter._id) add("s.id", filter._id);
    if (filter.username) add("s.username", filter.username);
    if (filter.registerNo) add("s.register_no", filter.registerNo);
    if (filter.class) add("s.class_name", filter.class);
    if (filter.section) add("s.section", filter.section);
    let sql = "select s.* from public.students s";
    if (filter.teachers) {
      params.push(filter.teachers);
      sql += ` join public.teacher_students ts on ts.student_id=s.id and ts.teacher_id=$${params.length}`;
    }
    sql += where.length ? ` where ${where.join(" and ")}` : "";
    sql += " limit 1";
    return load((await query(sql, params))[0]);
  },
  async findById(id) { return load((await query("select * from public.students where id=$1 limit 1", [id]))[0]); },
  async find(filter = {}) {
    const params = [filter.class, filter.section, filter.teachers];
    const rows = await query(
      "select s.* from public.students s join public.teacher_students ts on ts.student_id=s.id where s.class_name=$1 and s.section=$2 and ts.teacher_id=$3 order by s.name",
      params
    );
    return Promise.all(rows.map(load));
  },
  async getAttendanceReport(teacherId, date) {
    return query(
      "select s.name,s.class_name as class,s.section,s.register_no as \"registerNo\",json_build_object('date',a.date::text,'subject',a.subject,'present',a.present) as attendance from public.students s join public.teacher_students ts on ts.student_id=s.id join public.attendance a on a.student_id=s.id where ts.teacher_id=$1 and a.date=$2 order by s.name,a.subject",
      [teacherId, date]
    );
  },
  async getRoster(teacherId) {
    const rows = await query(
      "select s.* from public.students s join public.teacher_students ts on ts.student_id=s.id where ts.teacher_id=$1 order by s.name",
      [teacherId]
    );
    return Promise.all(rows.map(load));
  },
  async create(values) {
    return withTransaction(async (client) => {
      const { rows } = await client.query(
        "insert into public.students(name,class_name,section,register_no,username,password,photo,face_recognition_consent,face_reference_photos) values($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) returning *",
        [values.name, values.class, values.section, values.registerNo, values.username, values.password, typeof values.photo === "string" ? values.photo : "", values.faceRecognitionConsent === true, JSON.stringify(normalizeFaceReferencePhotos(values.faceReferencePhotos))]
      );
      for (const teacherId of values.teachers || []) {
        await client.query("insert into public.teacher_students(teacher_id,student_id) values($1,$2) on conflict do nothing", [teacherId, rows[0].id]);
      }
      return mapStudent(rows[0], [], values.teachers || []);
    });
  },
  async exists(filter = {}) { return Boolean(await this.findOne(filter)); },
  async findOneAndUpdate(filter, values) {
    const student = await this.findOne(filter);
    if (!student) return null;
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined) student[key] = value;
    }
    await student.save();
    return student;
  },
  async findOneAndDelete(filter) {
    const student = await this.findOne(filter);
    if (!student) return null;
    await query("delete from public.students where id=$1", [student.id]);
    return student;
  },
};

export default Student;
