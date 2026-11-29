import express from 'express';
import { verifyToken } from '../middleware/auth.js';
import { login, getAttendance, getProfile } from '../controllers/student.controller.js';
import { query } from '../utils/db.js';
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveExistingUploadPhotoPath } from "../services/classPhotoReferences.js";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const uploadsDirectory = path.join(projectRoot, "uploads");

const router = express.Router();

// Public routes
router.post('/login', login);

// Protected routes
router.get('/attendance', verifyToken, getAttendance);
router.get('/profile', verifyToken, getProfile);
router.get('/photo', verifyToken, async (req, res) => {
  if (req.user.role !== "student") return res.status(403).json({ message: "Student access required" });
  try {
    const rows = await query("select photo from public.students where id=$1 limit 1", [req.user.id]);
    const photoPath = rows[0] && await resolveExistingUploadPhotoPath(rows[0].photo, uploadsDirectory);
    if (!photoPath) return res.status(404).json({ message: "Photo not found" });
    res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    return res.sendFile(photoPath, { headers: { "Content-Type": path.extname(photoPath).toLowerCase() === ".png" ? "image/png" : "image/jpeg" } });
  } catch {
    return res.status(404).json({ message: "Photo not found" });
  }
});

export default router;
