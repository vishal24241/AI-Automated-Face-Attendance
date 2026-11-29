import ExcelJS from "exceljs";
import nodemailer from "nodemailer";
import { query } from "../utils/db.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let transporter;

export const isValidEmail = (email) => typeof email === "string" && email.length <= 254 && emailPattern.test(email.trim());

const getTransporter = () => {
  if (transporter) return transporter;
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD || !process.env.EMAIL_FROM) {
    throw new Error("SMTP is not configured (SMTP_HOST, SMTP_USER, SMTP_PASSWORD and EMAIL_FROM are required)");
  }
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  return transporter;
};

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
const safeFilenamePart = (value) => String(value || "class").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "class";

export const summarizeAttendance = (students) => {
  const total = students.length;
  const present = students.filter((student) => student.present === true).length;
  const absent = students.filter((student) => student.present === false).length;
  const pending = total - present - absent;
  const reviewed = present + absent;
  return { total, present, absent, pending, reviewed, percentage: reviewed ? Number(((present / reviewed) * 100).toFixed(1)) : null };
};

export const buildAttendanceEmailHtml = ({ teacherName, date, className, section, subject, summary }) => {
  const percentage = summary.percentage == null ? "N/A" : `${summary.percentage}%`;
  return `<p>Dear ${escapeHtml(teacherName)},</p><p>Please find attached the daily attendance report for your assigned class.</p><h3>Attendance Summary</h3><ul><li>Date: ${escapeHtml(date)}</li><li>Class: ${escapeHtml(className)}</li><li>Section: ${escapeHtml(section)}</li><li>Subject: ${escapeHtml(subject)}</li><li>Total Students: ${summary.total}</li><li>Present: ${summary.present}</li><li>Absent: ${summary.absent}</li><li>Pending: ${summary.pending}</li><li>Attendance Percentage: ${percentage}</li></ul><p>The detailed attendance sheet is attached to this email in Excel format.</p><p>Please review the report and contact the administrator if you notice any discrepancies.</p><p>Regards,<br><strong>AI Automated Attendance System</strong><br>Automated Daily Attendance Notification</p>`;
};

export const buildAttendanceWorkbook = async ({ date, className, section, subject, students, summary }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AI Automated Attendance System";
  const sheet = workbook.addWorksheet("Daily Attendance");
  sheet.addRow(["Daily Attendance Report"]);
  sheet.addRow(["Date", date]);
  sheet.addRow(["Class", className]);
  sheet.addRow(["Section", section]);
  sheet.addRow(["Subject", subject]);
  sheet.addRow(["Total Students", summary.total]);
  sheet.addRow(["Present", summary.present]);
  sheet.addRow(["Absent", summary.absent]);
  sheet.addRow(["Pending", summary.pending]);
  sheet.addRow(["Attendance Percentage", summary.percentage == null ? "N/A" : `${summary.percentage}%`]);
  sheet.addRow([]);
  sheet.addRow(["Student", "Registration Number", "Attendance Status"]);
  for (const student of students) sheet.addRow([student.name, student.registerNo, student.present == null ? "Pending" : student.present ? "Present" : "Absent"]);
  sheet.columns = [{ width: 32 }, { width: 24 }, { width: 24 }];
  sheet.getRow(12).font = { bold: true };
  return workbook.xlsx.writeBuffer();
};

const listApprovedGroups = async (date, queryFn) => queryFn(
  `select distinct r.teacher_id as "teacherId",r.class_name as "className",r.section,r.subject,
          t.email,t.username,t.display_name as "displayName"
   from public.class_photo_attendance_reviews r
   join public.teachers t on t.id=r.teacher_id
   where r.date=$1::date and r.source in ('manual','webcam','class_photo')
   order by r.teacher_id,r.class_name,r.section,r.subject`, [date]);

const getRosterWithAttendance = async ({ teacherId, className, section, subject, date }, queryFn) => queryFn(
  `select s.name,s.register_no as "registerNo",a.present
   from public.students s
   join public.teacher_students ts on ts.student_id=s.id and ts.teacher_id=$1
   left join public.attendance a on a.student_id=s.id and a.date=$4::date and a.subject=$5
   where s.class_name=$2 and s.section=$3
   order by s.name,s.register_no`, [teacherId, className, section, date, subject]);

export const deliverDailyAttendanceReports = async (date, options = {}) => {
  const queryFn = options.queryFn || query;
  const transportFactory = options.transportFactory || getTransporter;
  const from = options.from || process.env.EMAIL_FROM;
  const groups = await listApprovedGroups(date, queryFn);
  const results = [];

  for (const group of groups) {
    const key = [group.teacherId, group.className, group.section, group.subject, date];
    const claimed = await queryFn(
      `insert into public.attendance_email_deliveries(teacher_id,class_name,section,subject,attendance_date,recipient,status,error_text)
       values($1,$2,$3,$4,$5::date,$6,'sending',null)
       on conflict(teacher_id,class_name,section,subject,attendance_date) do nothing returning id`,
      [...key, group.email || null]);
    if (!claimed.length) {
      results.push({ status: "duplicate", className: group.className, section: group.section, subject: group.subject });
      continue;
    }
    const deliveryId = claimed[0].id;
    const finish = async (status, details = {}) => queryFn(
      `update public.attendance_email_deliveries
       set status=$2,provider_message_id=$3,provider_response=$4::jsonb,error_text=$5,sent_at=case when $2='sent' then now() else null end
       where id=$1`,
      [deliveryId, status, details.messageId || null, JSON.stringify(details.response ?? null), details.error || null]);

    if (!isValidEmail(group.email)) {
      const reason = group.email ? "Teacher email address is invalid" : "Teacher email address is not configured";
      await finish("skipped", { error: reason });
      results.push({ status: "skipped", className: group.className, section: group.section, subject: group.subject, error: reason });
      continue;
    }

    try {
      const roster = await getRosterWithAttendance({ ...group, date }, queryFn);
      const summary = summarizeAttendance(roster);
      const teacherName = group.displayName || group.username || "Teacher";
      const attachment = await buildAttendanceWorkbook({ date, className: group.className, section: group.section, subject: group.subject, students: roster, summary });
      const filename = `Daily_Attendance_${safeFilenamePart(group.className)}_${safeFilenamePart(group.section)}_${date}.xlsx`;
      const info = await transportFactory().sendMail({
        from,
        to: group.email.trim(),
        subject: `Daily Attendance Report – ${date} | ${group.className} - ${group.section}`,
        html: buildAttendanceEmailHtml({ teacherName, date, className: group.className, section: group.section, subject: group.subject, summary }),
        attachments: [{ filename, content: Buffer.from(attachment), contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }],
      });
      if (!Array.isArray(info.accepted) || !info.accepted.some((recipient) => String(recipient).toLowerCase() === group.email.trim().toLowerCase()) || (info.rejected || []).some((recipient) => String(recipient).toLowerCase() === group.email.trim().toLowerCase())) {
        throw new Error("Email provider did not accept the teacher recipient");
      }
      const response = { accepted: info.accepted, rejected: info.rejected, response: info.response };
      await finish("sent", { messageId: info.messageId, response });
      results.push({ status: "sent", className: group.className, section: group.section, subject: group.subject, messageId: info.messageId });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Email provider error";
      await finish("failed", { error: reason });
      results.push({ status: "failed", className: group.className, section: group.section, subject: group.subject, error: reason });
    }
  }
  return results;
};
