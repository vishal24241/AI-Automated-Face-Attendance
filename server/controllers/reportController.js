import { query } from "../utils/db.js";
import { buildFilteredAttendanceWorkbook } from "../services/excelService.js";
import { attendanceCsv, attendancePdf, attendanceSummary } from "../services/reportFormatters.js";

const validDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())
  && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

export function parseReportFilters(params) {
  const fromDate = params.fromDate || "";
  const toDate = params.toDate || "";
  if ((fromDate && !validDate(fromDate)) || (toDate && !validDate(toDate))) {
    throw Object.assign(new Error("Report dates must be valid YYYY-MM-DD values"), { status: 400 });
  }
  if (fromDate && toDate && fromDate > toDate) {
    throw Object.assign(new Error("Start date cannot be after end date"), { status: 400 });
  }
  return {
    fromDate,
    toDate,
    className: typeof params.className === "string" ? params.className.trim() : "",
    section: typeof params.section === "string" ? params.section.trim() : "",
    subject: typeof params.subject === "string" ? params.subject.trim() : "",
  };
}

export async function loadTeacherAttendanceReport(teacherId, filters) {
  const values = [teacherId];
  const conditions = ["ts.teacher_id=$1"];
  const add = (sql, value) => { values.push(value); conditions.push(sql.replace("?", `$${values.length}`)); };
  if (filters.fromDate) add("a.date >= ?::date", filters.fromDate);
  if (filters.toDate) add("a.date <= ?::date", filters.toDate);
  if (filters.className) add("s.class_name = ?", filters.className);
  if (filters.section) add("s.section = ?", filters.section);
  if (filters.subject) add("a.subject = ?", filters.subject);
  const rows = await query(
    `select a.date::text as date,s.name as "studentName",s.register_no as "registerNo",
            s.class_name as "className",s.section,a.subject,a.present
     from public.attendance a
     join public.students s on s.id=a.student_id
     join public.teacher_students ts on ts.student_id=s.id
     where ${conditions.join(" and ")}
     order by a.date desc,s.class_name,s.section,a.subject,s.name`,
    values
  );
  return rows;
}

export async function getTeacherAttendanceReport(req, res) {
  try {
    const filters = parseReportFilters(req.query);
    const rows = await loadTeacherAttendanceReport(req.user.id, filters);
    return res.json({ filters, summary: attendanceSummary(rows), rows });
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message || "Failed to load attendance report" });
  }
}

export async function downloadTeacherAttendanceReport(req, res) {
  try {
    const filters = parseReportFilters(req.query);
    const format = String(req.query.format || "xlsx").toLowerCase();
    if (!["xlsx", "csv", "pdf"].includes(format)) return res.status(400).json({ message: "Format must be xlsx, csv, or pdf" });
    const rows = await loadTeacherAttendanceReport(req.user.id, filters);
    let buffer;
    let contentType;
    if (format === "csv") {
      buffer = Buffer.from(attendanceCsv(rows), "utf8");
      contentType = "text/csv; charset=utf-8";
    } else if (format === "pdf") {
      buffer = attendancePdf(rows, filters);
      contentType = "application/pdf";
    } else {
      buffer = await buildFilteredAttendanceWorkbook(rows, filters);
      contentType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    }
    const start = filters.fromDate || "all";
    const end = filters.toDate || "dates";
    res.set({ "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    return res.attachment(`attendance-report-${start}-${end}.${format}`).send(buffer);
  } catch (error) {
    return res.status(error.status || 500).json({ message: error.message || "Failed to generate attendance report" });
  }
}
