import express from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyToken, roleCheck } from "../middleware/auth.js";
import {
  login,
  addStudent,
  downloadAttendanceReport,
} from "../controllers/teacher.controller.js";
import Teacher from "../models/Teacher.js";
import Student from "../models/Student.js";
import { query } from "../utils/db.js";
import { getStudentStatistics } from "../controllers/statisticsController.js";
import { subjectDatabaseFailure, validateTeacherSubjects } from "../utils/teacherSubjects.js";
import { getTeacherAttendanceReport, downloadTeacherAttendanceReport } from "../controllers/reportController.js";
import {
  getStudentById,
  updateStudent,
  deleteStudent,
} from "../controllers/teacher.controller.js";

const SERVER_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SERVER_DIRECTORY, "../..");
const UPLOADS_DIRECTORY = path.join(PROJECT_ROOT, "uploads");
fs.mkdirSync(UPLOADS_DIRECTORY, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOADS_DIRECTORY,
  filename: (req, file, cb) => {
    const customName = req.body.registerNo?.trim();
    if (!customName || !/^[A-Za-z0-9_-]+$/.test(customName)) {
      return cb(new Error("Register number may contain only letters, numbers, hyphens, and underscores"));
    }
    const extension = path.extname(file.originalname).toLowerCase();
    const suffix = file.fieldname === "referencePhotos" ? "-ref" : "-photo";
    cb(null, `${customName}${suffix}-${randomUUID()}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
      return cb(new Error("Student photo must be a JPG or PNG image"));
    }
    cb(null, true);
  },
});

const uploadStudentPhotos = (req, res, next) => {
  upload.fields([{ name: "photo", maxCount: 1 }, { name: "referencePhotos", maxCount: 5 }])(req, res, (error) => {
    if (error) return res.status(400).json({ message: error.message });
    req.file = req.files?.photo?.[0];
    req.referenceFiles = req.files?.referencePhotos || [];
    next();
  });
};

const teacherAuth = [verifyToken, roleCheck(["teacher"])];

const router = express.Router();

router.post("/login", login);
router.post("/add-student", ...teacherAuth, uploadStudentPhotos, addStudent);
router.get("/attendance-report", ...teacherAuth, downloadAttendanceReport);
router.get("/reports/attendance", ...teacherAuth, getTeacherAttendanceReport);
router.get("/reports/attendance/export", ...teacherAuth, downloadTeacherAttendanceReport);
router.get("/students/:id/photo", ...teacherAuth, async (req, res) => {
  try {
    const student = await Student.findOne({ _id: req.params.id, teachers: req.user.id });
    if (!student) return res.status(404).json({ message: "Student not found" });
    const { resolveExistingUploadPhotoPath } = await import("../services/classPhotoReferences.js");
    const photoPath = await resolveExistingUploadPhotoPath(student.photo, UPLOADS_DIRECTORY);
    if (!photoPath) return res.status(404).json({ message: "Photo not found" });
    res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    return res.sendFile(photoPath, { headers: { "Content-Type": path.extname(photoPath).toLowerCase() === ".png" ? "image/png" : "image/jpeg" } });
  } catch {
    return res.status(404).json({ message: "Photo not found" });
  }
});
router.get("/students", ...teacherAuth, async (req, res) => {
  try {
    const teacher = await Teacher.findById(req.user.id);
    if (!teacher) {
      return res.status(404).json({ message: "Teacher account not found" });
    }
    const students = await Student.getRoster(req.user.id);
    res.json({ students: students.map((student) => {
      const safeStudent = { ...student };
      delete safeStudent.password;
      delete safeStudent.faceReferencePhotos;
      return safeStudent;
    }) });
  } catch (error) {
    res.status(500).json({ message: "Error fetching students" });
  }
});

router.get("/profile", ...teacherAuth, async (req, res) => {
  const teacher = await Teacher.findById(req.user.id);
  if (!teacher) return res.status(404).json({ message: "Teacher account not found" });
  res.json({ subject: teacher.subject, subjects: teacher.subjects, class: teacher.className, section: teacher.section, email: teacher.email || "", displayName: teacher.displayName || teacher.username, username: teacher.username });
});

router.put("/profile", ...teacherAuth, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim() : "";
  if (email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return res.status(400).json({ message: "Enter a valid email address or leave it blank." });
  if (displayName.length > 120) return res.status(400).json({ message: "Teacher name must be 120 characters or fewer." });
  try {
    const teacher = await Teacher.updateProfile(req.user.id, { email, displayName });
    if (!teacher) return res.status(404).json({ message: "Teacher account not found" });
    return res.json({ email: teacher.email || "", displayName: teacher.displayName || teacher.username });
  } catch {
    return res.status(500).json({ message: "Could not save teacher contact settings. Ensure the attendance email migration has been applied." });
  }
});

router.get("/academic-structure", ...teacherAuth, async (req, res) => {
  try {
    const teacher = await Teacher.findById(req.user.id);
    if (!teacher) return res.status(404).json({ message: "Teacher account not found" });
    const groups = await query(
      `select s.class_name as class,s.section,count(*)::int as "studentCount"
       from public.students s join public.teacher_students ts on ts.student_id=s.id
       where ts.teacher_id=$1 group by s.class_name,s.section order by s.class_name,s.section`,
      [req.user.id]
    );
    return res.json({ classes: groups, subjects: teacher.subjects });
  } catch (error) {
    return res.status(500).json({ message: "Could not load class and subject management data" });
  }
});

router.put("/subjects", ...teacherAuth, async (req, res) => {
  const validation = validateTeacherSubjects(req.body?.subjects);
  if (!validation.ok) return res.status(validation.status).json({ message: validation.message });
  try {
    const teacher = await Teacher.updateSubjects(req.user.id, validation.subjects);
    if (!teacher) return res.status(404).json({ message: "Teacher account not found" });
    return res.json({ subjects: teacher.subjects, subject: teacher.subject });
  } catch (error) {
    console.error("Teacher subject update failed", { code: error?.code || null, message: error?.message || String(error) });
    const failure = subjectDatabaseFailure(error);
    return res.status(failure.status).json({ message: failure.message });
  }
});

router.get("/get-statistics/:studentId", ...teacherAuth, getStudentStatistics);
router.get("/edit-student/:id", ...teacherAuth, getStudentById);
router.put(
  "/edit-student/:id",
  ...teacherAuth,
  uploadStudentPhotos,
  updateStudent
);
router.delete("/edit-student/:id", ...teacherAuth, deleteStudent);

export default router;
