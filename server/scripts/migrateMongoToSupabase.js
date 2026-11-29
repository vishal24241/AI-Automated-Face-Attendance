import { createHash } from "node:crypto";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import { connectDB, disconnectDB, withTransaction } from "../utils/db.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "../..");
dotenv.config({ path: path.join(projectRoot, ".env") });

const legacyUri = process.env.LEGACY_MONGODB_URI;
const legacyDatabase = process.env.LEGACY_MONGODB_DATABASE;

const toUuid = (value) => {
  const hex = createHash("md5").update(String(value)).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};

// Older Mongo records can contain a photo metadata object. Never persist that
// object as the literal text "[object Object]" or "{}" in the text column.
const normalizePhotoPath = (photo) => {
  if (typeof photo === "string") return photo.trim();
  if (!photo || typeof photo !== "object" || Buffer.isBuffer(photo)) return "";
  for (const key of ["url", "path", "src", "filename"]) {
    if (typeof photo[key] === "string" && photo[key].trim()) return photo[key].trim();
  }
  return "";
};

if (!legacyUri) {
  console.error("Set LEGACY_MONGODB_URI to the existing MongoDB connection string before migrating.");
  process.exit(1);
}

const mongo = new MongoClient(legacyUri);
try {
  await connectDB();
  await mongo.connect();
  const db = mongo.db(legacyDatabase || undefined);
  const [teachers, students, messages] = await Promise.all([
    db.collection("teachers").find({}).toArray(),
    db.collection("students").find({}).toArray(),
    db.collection("chats").find({}).toArray(),
  ]);
  const teacherIds = new Set(teachers.map((teacher) => String(teacher._id)));
  const studentIds = new Set(students.map((student) => String(student._id)));

  await withTransaction(async (client) => {
    for (const teacher of teachers) {
      await client.query(
        "insert into public.teachers(id,username,password,subject,class_name,section) values($1,$2,$3,$4,$5,$6) on conflict(id) do update set username=excluded.username,password=excluded.password,subject=excluded.subject,class_name=excluded.class_name,section=excluded.section",
        [toUuid(teacher._id), teacher.username, teacher.password, teacher.subject || "", teacher.className || "", teacher.section || ""]
      );
    }
    for (const student of students) {
      await client.query(
        "insert into public.students(id,name,class_name,section,register_no,username,password,photo) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(id) do update set name=excluded.name,class_name=excluded.class_name,section=excluded.section,register_no=excluded.register_no,username=excluded.username,password=excluded.password,photo=excluded.photo",
        [toUuid(student._id), student.name || "", student.class || "", student.section || "", student.registerNo || `legacy-${student._id}`, student.username || `legacy-${student._id}`, student.password || "", normalizePhotoPath(student.photo)]
      );
      const linkedTeachers = new Set((student.teachers || []).map(String));
      for (const teacher of teachers) {
        if ((teacher.students || []).some((id) => String(id) === String(student._id))) linkedTeachers.add(String(teacher._id));
      }
      for (const teacherId of linkedTeachers) {
        if (!teacherIds.has(teacherId)) continue;
        await client.query(
          "insert into public.teacher_students(teacher_id,student_id) values($1,$2) on conflict do nothing",
          [toUuid(teacherId), toUuid(student._id)]
        );
      }
      for (const record of student.attendance || []) {
        const date = String(record.date).slice(0, 10);
        await client.query(
          "insert into public.attendance(student_id,date,subject,present) values($1,$2,$3,$4) on conflict(student_id,date,subject) do update set present=excluded.present",
          [toUuid(student._id), date, record.subject || "", Boolean(record.present)]
        );
      }
    }
    for (const message of messages) {
      const senderRole = message.senderModel === "Student" ? "student" : "teacher";
      const receiverRole = message.receiverModel === "Student" ? "student" : "teacher";
      const senderExists = senderRole === "student" ? studentIds.has(String(message.sender)) : teacherIds.has(String(message.sender));
      const receiverExists = receiverRole === "student" ? studentIds.has(String(message.receiver)) : teacherIds.has(String(message.receiver));
      if (!senderExists || !receiverExists) continue;
      const stableId = toUuid(message._id);
      await client.query(
        "insert into public.chat_messages(id,sender_id,sender_role,receiver_id,receiver_role,content,timestamp,read) values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(id) do nothing",
        [stableId, toUuid(message.sender), senderRole, toUuid(message.receiver), receiverRole, message.content || "", message.timestamp || new Date(), Boolean(message.read)]
      );
    }
  });

  console.log(`Migrated ${teachers.length} teachers, ${students.length} students, and ${messages.length} chat messages.`);
  console.log("MongoDB was read only and was not modified.");
} catch (error) {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongo.close();
  await disconnectDB();
}
