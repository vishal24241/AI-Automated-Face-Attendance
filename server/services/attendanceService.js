import Student from "../models/Student.js";
import { query } from "../utils/db.js";

export const attendanceService = {
  async getStudentAttendance(studentId) {
    const studentExists = await query("select 1 from public.students where id=$1 limit 1", [studentId]);
    if (!studentExists.length) throw new Error("Student not found");
    const history = await query(
      "select date::text as date,subject,present from public.attendance where student_id=$1 order by date desc,subject",
      [studentId]
    );
    const subjectAttendance = new Map();
    for (const row of history) {
      const stats = subjectAttendance.get(row.subject) || { present: 0, total: 0 };
      stats.total += 1;
      if (row.present === true) stats.present += 1;
      subjectAttendance.set(row.subject, stats);
    }
    const records = [...subjectAttendance.entries()].map(([subject, stats]) => ({
      subject,
      present: stats.present,
      total: stats.total,
      percentage: stats.total ? (stats.present / stats.total) * 100 : 0,
    }));

    const totalPresent = records.reduce(
      (sum, record) => sum + record.present,
      0
    );
    const totalClasses = records.reduce((sum, record) => sum + record.total, 0);

    return {
      records,
      totalPresent,
      totalClasses,
      overallPercentage:
        totalClasses > 0 ? (totalPresent / totalClasses) * 100 : 0,
      history,
    };
  },

  async getClassAttendance(teacherId, classId, sectionId) {
    const students = await Student.find({
      teachers: teacherId,
      class: classId,
      section: sectionId,
    });

    return Promise.all(
      students.map(async (student) => {
        const stats = await this.getStudentAttendance(student._id);
        return {
          studentId: student._id,
          name: student.name,
          registerNo: student.registerNo,
          ...stats,
        };
      })
    );
  },

  // async markAttendance(studentId, subject, present) {
  //   await Student.findByIdAndUpdate(studentId, {
  //     $push: {
  //       attendance: {
  //         date: new Date(),
  //         subject,
  //         present,
  //       },
  //     },
  //   });
  // },
};
