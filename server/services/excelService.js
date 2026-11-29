import ExcelJS from "exceljs";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORTS_DIR = path.join(__dirname, "..", "reports");

// Ensure reports directory exists
if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

export const generateAttendanceReport = async (attendanceData, teacherId) => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Attendance Report");

  // Add headers
  worksheet.columns = [
    { header: "Date", key: "date", width: 15 },
    { header: "Student Name", key: "studentName", width: 20 },
    { header: "Class", key: "class", width: 10 },
    { header: "Section", key: "section", width: 10 },
    { header: "Register No", key: "registerNo", width: 15 },
    { header: "Subject", key: "subject", width: 15 },
    { header: "Status", key: "status", width: 10 },
  ];

  // Style the header row
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE0E0E0" },
  };

  // Add data
  attendanceData.forEach((record) => {
    worksheet.addRow({
      date: new Date(record.attendance.date).toLocaleDateString(),
      studentName: record.name,
      class: record.class,
      section: record.section,
      registerNo: record.registerNo,
      subject: record.attendance.subject,
      status: record.attendance.present ? "Present" : "Absent",
    });
  });

  // Generate filename with date
  const date = new Date().toISOString().split("T")[0];
  const filename = `attendance_report_${teacherId}_${date}.xlsx`;
  const filepath = path.join(REPORTS_DIR, filename);

  // Save the workbook
  await workbook.xlsx.writeFile(filepath);
  return filepath;
};

export const buildFilteredAttendanceWorkbook = async (rows, filters = {}) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "AI Attendance System";
  workbook.created = new Date();
  const worksheet = workbook.addWorksheet("Attendance");
  worksheet.columns = [
    { header: "Date", key: "date", width: 14 },
    { header: "Student", key: "studentName", width: 26 },
    { header: "Registration number", key: "registerNo", width: 20 },
    { header: "Class", key: "className", width: 16 },
    { header: "Section", key: "section", width: 12 },
    { header: "Subject", key: "subject", width: 24 },
    { header: "Status", key: "status", width: 12 },
  ];
  worksheet.addRow([`Attendance report: ${filters.fromDate || "all dates"} to ${filters.toDate || "all dates"}`]);
  worksheet.mergeCells(1, 1, 1, worksheet.columns.length);
  worksheet.getRow(1).font = { bold: true, size: 14 };
  worksheet.addRow(worksheet.columns.map((column) => column.header));
  worksheet.getRow(2).font = { bold: true };
  for (const row of rows) worksheet.addRow({ ...row, status: row.present ? "Present" : "Absent" });
  worksheet.autoFilter = { from: "A2", to: `G${Math.max(2, rows.length + 2)}` };
  worksheet.views = [{ state: "frozen", ySplit: 2 }];
  return Buffer.from(await workbook.xlsx.writeBuffer());
};
