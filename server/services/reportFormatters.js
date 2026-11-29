const csvCell = (value) => {
  const raw = value == null ? "" : String(value);
  const text = /^[\t\r ]*[=+@-]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
};

export function attendanceCsv(rows) {
  const headers = ["Date", "Student", "Registration number", "Class", "Section", "Subject", "Status"];
  const body = rows.map((row) => [row.date, row.studentName, row.registerNo, row.className, row.section, row.subject, row.present ? "Present" : "Absent"]);
  return `\uFEFF${[headers, ...body].map((line) => line.map(csvCell).join(",")).join("\r\n")}`;
}

const pdfText = (value) => String(value ?? "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[^\x20-\x7E]/g, "?")
  .replace(/([\\()])/g, "\\$1");

export function attendancePdf(rows, filters = {}) {
  const pageSize = 44;
  const pages = [];
  const lines = [
    `AI Attendance Report | ${filters.fromDate || "All dates"} to ${filters.toDate || "All dates"}`,
    `Class: ${filters.className || "All"}   Section: ${filters.section || "All"}   Subject: ${filters.subject || "All"}`,
    "Date | Student | Registration | Class | Section | Subject | Status",
    "-".repeat(110),
    ...(rows.length ? rows.map((row) => `${row.date} | ${row.studentName} | ${row.registerNo} | ${row.className} | ${row.section} | ${row.subject} | ${row.present ? "Present" : "Absent"}`) : ["No attendance records match these filters."]),
  ];
  for (let start = 0; start < lines.length; start += pageSize) {
    const chunk = lines.slice(start, start + pageSize);
    const commands = chunk.map((line, index) => `BT /F1 ${index < 4 ? 9 : 8} Tf 36 ${756 - index * 16} Td (${pdfText(line).slice(0, 140)}) Tj ET`).join("\n");
    pages.push(commands);
  }
  if (!pages.length) pages.push("BT /F1 10 Tf 36 756 Td (No attendance records match these filters.) Tj ET");

  const objects = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  const pageIds = pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ");
  objects[2] = `<< /Type /Pages /Kids [${pageIds}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  pages.forEach((content, index) => {
    const pageId = 4 + index * 2;
    const streamId = pageId + 1;
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`;
    objects[streamId] = `<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}\nendstream`;
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = Buffer.byteLength(pdf, "ascii");
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}

export function attendanceSummary(rows) {
  const recorded = rows.length;
  const present = rows.filter((row) => row.present).length;
  const absent = recorded - present;
  const bySubject = new Map();
  const byClass = new Map();
  const add = (map, key, row) => {
    const stat = map.get(key) || { present: 0, recorded: 0 };
    stat.recorded += 1;
    if (row.present) stat.present += 1;
    map.set(key, stat);
  };
  for (const row of rows) {
    add(bySubject, row.subject, row);
    add(byClass, `${row.className} / ${row.section}`, row);
  }
  const percentages = (map) => [...map.entries()].map(([name, stats]) => ({
    name, ...stats, percentage: stats.recorded ? (stats.present / stats.recorded) * 100 : 0,
  }));
  return {
    recorded, present, absent,
    percentage: recorded ? (present / recorded) * 100 : 0,
    bySubject: percentages(bySubject),
    byClass: percentages(byClass),
  };
}
