import { attendanceService } from "../services/attendanceService.js";
import { handleAsync } from "../utils/asyncHandler.js";

export const attendanceController = {
  getStudentAttendance: handleAsync(async (req, res) => {
    const studentId = req.user.id;
    const stats = await attendanceService.getStudentAttendance(studentId);
    res.json(stats);
  }),

  getClassAttendance: handleAsync(async (req, res) => {
    const { classId, sectionId } = req.params;
    const teacherId = req.user.id;

    const stats = await attendanceService.getClassAttendance(
      teacherId,
      classId,
      sectionId
    );
    res.json(stats);
  }),

  markAttendance: handleAsync(async (req, res) => {
    return res.status(410).json({ message: "Direct attendance writes are disabled. Submit a reviewed attendance set to /api/attendance/approve." });
  }),
};
