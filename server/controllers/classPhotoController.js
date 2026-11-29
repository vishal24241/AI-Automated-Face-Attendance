import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { query, withTransaction } from "../utils/db.js";
import { loadConsentScopedPhotoPaths } from "../services/classPhotoReferences.js";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const UPLOADS = path.join(PROJECT_ROOT, "uploads");
const SCRIPT = path.join(PROJECT_ROOT, "ai", "class_photo_recognition.py");

function runRecognition(input) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.PYTHON_EXECUTABLE || "python", [SCRIPT], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      const referenceDiagnostics = [];
      for (const line of stderr.split(/\r?\n/)) {
        if (!line.startsWith("REFERENCE_DIAGNOSTIC ")) continue;
        try {
          const diagnostic = JSON.parse(line.slice("REFERENCE_DIAGNOSTIC ".length));
          referenceDiagnostics.push(diagnostic);
          console.info("[face-recognition] reference load", diagnostic);
        } catch { /* ignore malformed diagnostic */ }
      }
      try {
        const result = JSON.parse(stdout);
        if (result.error) return resolve(result);
        if (code === 0) return resolve({ ...result, referenceDiagnostics });
      } catch { /* handled below */ }
      reject(new Error(code !== 0 ? "Face recognition could not process the photo. Check that the uploaded photo is a valid JPG, PNG or WebP." : "Recognition service returned invalid data"));
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export async function analyzeClassPhoto(req, res) {
  let tempPath;
  try {
    const { className, section } = req.body;
    if (!req.file || !className || !section) return res.status(400).json({ message: "Class, section and photo are required" });
    const students = await query(
      `select s.id,s.name,s.register_no,
              case when s.face_recognition_consent then s.photo else null end as photo,
              case when s.face_recognition_consent then s.face_reference_photos else '[]'::jsonb end as "faceReferencePhotos",
              s.face_recognition_consent as "faceRecognitionConsent"
       from public.students s join public.teacher_students ts on ts.student_id=s.id
       where ts.teacher_id=$1 and s.class_name=$2 and s.section=$3 order by s.name`,
      [req.user.id, className, section]
    );
    if (!students.length) return res.status(404).json({ message: "No registered students found for this class and section" });
    const consented = students.filter((student) => student.faceRecognitionConsent === true);
    if (!consented.length) return res.status(400).json({ message: "No students in this class have recorded face recognition consent. Record consent in Edit Student first." });

    await fs.mkdir(os.tmpdir(), { recursive: true });
    tempPath = path.join(os.tmpdir(), `class-photo-${process.pid}-${Date.now()}.jpg`);
    await fs.writeFile(tempPath, req.file.buffer);
    const references = [];
    let missingPhotoCount = 0;
    for (const student of consented) {
      const { photoPaths, missingCount } = await loadConsentScopedPhotoPaths(student, UPLOADS);
      missingPhotoCount += missingCount;
      if (!photoPaths.length) missingPhotoCount += 1;
      // Keep each consented roster member in the session input, even when
      // their references are missing, so the matcher can report zero counts.
      references.push({ ...student, photoPaths, missingPhotoCount: missingCount, referencePhotoCount: photoPaths.length + missingCount });
    }
    if (!references.some((student) => student.photoPaths.length)) {
      return res.status(422).json({ message: `${consented.length} student(s) have recorded consent, but ${missingPhotoCount} reference photo file(s) are missing or have invalid paths. Re-upload a clear JPG or PNG from Edit Student. No consent was changed.` });
    }
    const result = await runRecognition({ photoPath: tempPath, students: references.map((student) => ({
      id: student.id,
      consent: true,
      photoPaths: student.photoPaths,
      missingPhotoCount: student.missingPhotoCount,
      referencePhotoCount: student.referencePhotoCount,
    })) });
    if (result.error) return res.status(422).json({ message: `${result.error}${missingPhotoCount ? ` ${missingPhotoCount} other consented photo file(s) are missing; re-upload them in Edit Student.` : ""}` });
    const roster = students.map((student) => ({ id: student.id, name: student.name, registerNo: student.register_no, consented: student.faceRecognitionConsent }));
    const rosterById = new Map(roster.map((student) => [student.id, student]));
    const faces = result.faces.map((face) => {
      const candidate = face.studentId ? rosterById.get(face.studentId) : undefined;
      const nearest = face.nearestStudentId ? rosterById.get(face.nearestStudentId) : undefined;
      return {
        ...face,
        name: candidate?.name || null,
        registerNo: candidate?.registerNo || null,
        nearestStudentName: nearest?.name || null,
        nearestRegisterNo: nearest?.registerNo || null,
      };
    });
    const referenceDiagnostics = (result.referenceDiagnostics || []).map((diagnostic) => ({
      studentId: diagnostic.studentId,
      name: rosterById.get(diagnostic.studentId)?.name || "Registered student",
      registerNo: rosterById.get(diagnostic.studentId)?.registerNo || "",
      referencePhotos: diagnostic.referencePhotos,
      usableEncodings: diagnostic.usableEncodings,
      skipped: diagnostic.skipped,
    }));
    const candidateIds = new Set(faces.filter((face) => face.studentId).map((face) => face.studentId));
    return res.json({ faces, roster, referenceDiagnostics, categories: {
      recognized: faces.filter((f) => f.status === "recognized").length,
      uncertain: faces.filter((f) => f.status === "uncertain").length,
      unknown: faces.filter((f) => f.status === "unknown").length,
      notDetected: roster.filter((student) => !candidateIds.has(student.id)).length,
    }});
  } catch (error) {
    console.error("Class photo recognition failed:", error);
    res.status(503).json({ message: error.message || "Class photo recognition is unavailable. Check the Python AI dependencies." });
  } finally {
    if (tempPath) await fs.rm(tempPath, { force: true }).catch(() => undefined);
  }
}

export async function approveClassPhotoAttendance(req, res) {
  const { className, section, subject, date, studentIds, review = [] } = req.body;
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const parsedDate = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!className || !section || !subject?.trim() || !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date || !Array.isArray(studentIds) || studentIds.some((id) => typeof id !== "string" || !uuidPattern.test(id))) {
    return res.status(400).json({ message: "Class, section, subject, date and confirmed student IDs are required" });
  }
  const ids = [...new Set(studentIds)];
  if (!ids.length) return res.status(400).json({ message: "Select at least one student as present" });
  if (!Array.isArray(review) || review.length > 300 || review.some((face) => !face || typeof face.faceId !== "string" || face.faceId.length > 40 || !["recognized", "uncertain", "unknown"].includes(face.status) || (face.assignedStudentId != null && (typeof face.assignedStudentId !== "string" || !uuidPattern.test(face.assignedStudentId))) || (face.suggestedStudentId != null && (typeof face.suggestedStudentId !== "string" || !uuidPattern.test(face.suggestedStudentId))) || (face.distance != null && !Number.isFinite(face.distance)))) {
    return res.status(400).json({ message: "Invalid face review details" });
  }
  const reviewedAssignments = review.map((face) => face.assignedStudentId).filter(Boolean);
  if (new Set(reviewedAssignments).size !== reviewedAssignments.length) {
    return res.status(400).json({ message: "A student can only be assigned to one detected face" });
  }
  try {
    const sessionId = randomUUID();
    const inserted = await withTransaction(async (client) => {
      const teacher = await client.query("select t.subject,to_jsonb(t)->'subjects' as subjects from public.teachers t where t.id=$1 for share", [req.user.id]);
      const storedSubjects = teacher.rows[0]?.subjects;
      const configuredSubjects = Array.isArray(storedSubjects) && storedSubjects.length
        ? storedSubjects
        : (teacher.rows[0]?.subject ? [teacher.rows[0].subject] : []);
      if (!configuredSubjects.some((value) => value.toLocaleLowerCase() === subject.trim().toLocaleLowerCase())) {
        throw Object.assign(new Error("Select a subject configured for this teacher"), { status: 400 });
      }
      const authorizedIds = [...new Set([...ids, ...reviewedAssignments])];
      const allowed = await client.query(
        `select s.id from public.students s join public.teacher_students ts on ts.student_id=s.id
         where ts.teacher_id=$1 and s.class_name=$2 and s.section=$3 and s.id=any($4::uuid[]) for update`,
        [req.user.id, className, section, authorizedIds]
      );
      if (allowed.rows.length !== authorizedIds.length) throw Object.assign(new Error("One or more selected students are outside your class roster"), { status: 403 });
      const result = await client.query(
        `insert into public.attendance(student_id,date,subject,present)
         select unnest($1::uuid[]),$2::date,$3,true
         on conflict(student_id,date,subject) do nothing returning student_id`,
        [ids, date, subject.trim()]
      );
      await client.query(
        `insert into public.class_photo_attendance_reviews(teacher_id,class_name,section,subject,date,review,approved_student_ids,source,session_id)
         values($1,$2,$3,$4,$5::date,$6::jsonb,$7::uuid[],'class_photo',$8::uuid)`,
        [req.user.id, className, section, subject.trim(), date, JSON.stringify(review), ids, sessionId]
      );
      return result.rows.map((row) => row.student_id);
    });
    res.json({ message: "Approved attendance saved", savedCount: inserted.length, duplicateCount: ids.length - inserted.length, sessionId });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || "Failed to save approved attendance" });
  }
}
