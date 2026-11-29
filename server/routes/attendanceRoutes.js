import express from "express";
import { attendanceController } from "../controllers/attendanceController.js";
import { authMiddleware, roleCheck } from "../middleware/auth.js";
import multer from "multer";
import { analyzeClassPhoto, approveClassPhotoAttendance } from "../controllers/classPhotoController.js";
import { withTransaction } from "../utils/db.js";
import { randomUUID } from "node:crypto";
import { persistAttendanceApproval } from "../services/attendanceApproval.js";

const router = express.Router();

router.use(authMiddleware);
const classPhotoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, cb) => cb(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) });

// Student routes
router.get(
  "/student/stats",
  roleCheck(["student"]),
  attendanceController.getStudentAttendance
);

// Teacher routes
router.post("/class-photo/analyze", roleCheck(["teacher"]), classPhotoUpload.single("photo"), analyzeClassPhoto);
router.post("/class-photo/approve", roleCheck(["teacher"]), approveClassPhotoAttendance);
router.post("/approve", roleCheck(["teacher"]), async (req, res) => {
  const { className, section, subject, date, records, review = [], source = "manual", sessionId } = req.body;
  const dateOk = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(new Date(`${date}T00:00:00Z`).getTime()) && new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) === date;
  const todayInIndia = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  if (typeof className !== "string" || !className.trim() || className.length > 100 || typeof section !== "string" || !section.trim() || section.length > 100 || typeof subject !== "string" || !subject.trim() || subject.trim().length > 100 || !dateOk || date > todayInIndia || !Array.isArray(records) || !records.length || records.length > 500 || source !== "manual") return res.status(400).json({ message: "Invalid attendance approval payload" });
  if (records.some((item) => !item || typeof item.studentId !== "string" || typeof item.present !== "boolean") || new Set(records.map((item) => item.studentId)).size !== records.length || !Array.isArray(review) || review.length > 300) return res.status(400).json({ message: "Attendance records must contain unique student IDs and explicit statuses" });
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (records.some((item) => !uuid.test(item.studentId)) || (sessionId != null && !uuid.test(sessionId))) return res.status(400).json({ message: "Invalid student or session identifier" });
  if (review.some((face) => !face || typeof face !== "object" || typeof face.faceId !== "string" || face.faceId.length > 80 || !["recognized", "uncertain", "unknown"].includes(face.status) || (face.assignedStudentId != null && !uuid.test(face.assignedStudentId)) || (face.suggestedStudentId != null && !uuid.test(face.suggestedStudentId)) || (face.distance != null && !Number.isFinite(face.distance))) || new Set(review.map((face) => face.assignedStudentId).filter(Boolean)).size !== review.map((face) => face.assignedStudentId).filter(Boolean).length) return res.status(400).json({ message: "Invalid or duplicate face-to-student review assignments" });
  const id = sessionId || randomUUID();
  try {
    const saved = await withTransaction((client) => persistAttendanceApproval(client, { teacherId: req.user.id, className, section, subject: subject.trim(), date, records, review, source, sessionId: id }));
    return res.json({ message: "Teacher-approved attendance saved", savedCount: saved, sessionId: id });
  } catch (error) { return res.status(error.status || 500).json({ message: error.message || "Attendance approval failed" }); }
});
router.get(
  "/class/:classId/:sectionId",
  roleCheck(["teacher"]),
  attendanceController.getClassAttendance
);

router.post(
  "/mark",
  roleCheck(["teacher"]),
  attendanceController.markAttendance
);

export default router;
