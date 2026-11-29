import { useMemo, useState } from "react";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import { useStudents } from "../../hooks/useStudents";
import api from "../../utils/api";
import { downloadBlob } from "../../services/report/utils";

interface ReportRow { date: string; studentName: string; registerNo: string; className: string; section: string; subject: string; present: boolean; }
interface ReportBucket { name: string; present: number; recorded: number; percentage: number; }
interface ReportData { rows: ReportRow[]; summary: { recorded: number; present: number; absent: number; percentage: number; bySubject: ReportBucket[]; byClass: ReportBucket[]; }; }
type ExportFormat = "xlsx" | "csv" | "pdf";

const localDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const AttendanceReports = () => {
  const { classes, isLoading: rosterLoading } = useStudents();
  const now = new Date();
  const [fromDate, setFromDate] = useState(localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate())));
  const [toDate, setToDate] = useState(localDate(now));
  const [className, setClassName] = useState("");
  const [section, setSection] = useState("");
  const [subject, setSubject] = useState("");
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [format, setFormat] = useState<ExportFormat>("xlsx");
  const [data, setData] = useState<ReportData | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const filters = useMemo(() => ({ fromDate, toDate, className, section, subject }), [fromDate, toDate, className, section, subject]);
  const availableSections = classes.find((item) => item.class === className)?.sections || [];

  const loadReport = async () => {
    setBusy(true); setError("");
    try {
      const response = await api.get<ReportData>("/teacher/reports/attendance", { params: filters });
      setData(response.data);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load report");
    } finally { setBusy(false); }
  };

  const downloadReport = async () => {
    setBusy(true); setError("");
    try {
      const response = await api.get("/teacher/reports/attendance/export", { params: { ...filters, format }, responseType: "blob" });
      const extension = format;
      const contentType = String(response.headers["content-type"] || "application/octet-stream");
      downloadBlob(new Blob([response.data], { type: contentType }), `attendance-report-${fromDate || "all"}-${toDate || "all"}.${extension}`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not download report");
    } finally { setBusy(false); }
  };

  const chooseDaily = () => { const today = localDate(new Date()); setFromDate(today); setToDate(today); };
  const chooseMonthly = () => {
    const [year, monthNumber] = month.split("-").map(Number);
    if (!year || !monthNumber) return;
    setFromDate(localDate(new Date(year, monthNumber - 1, 1)));
    setToDate(localDate(new Date(year, monthNumber, 0)));
  };
  const percent = (value: number) => `${value.toFixed(1)}%`;

  return <DashboardLayout><main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <header><h1 className="text-2xl font-bold text-gray-900">Attendance Reports</h1><p className="mt-1 text-sm text-gray-600">Percentages use attendance records that have actually been saved. Students without a recorded status are excluded from the denominator.</p></header>
    <section className="grid gap-4 rounded-xl bg-white p-5 shadow sm:grid-cols-2 lg:grid-cols-5">
      <label className="text-sm font-medium">From<input type="date" value={fromDate} max={toDate || undefined} onChange={(event) => setFromDate(event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
      <label className="text-sm font-medium">To<input type="date" value={toDate} min={fromDate || undefined} onChange={(event) => setToDate(event.target.value)} className="mt-1 w-full rounded border p-2" /></label>
      <label className="text-sm font-medium">Class<select value={className} onChange={(event) => { setClassName(event.target.value); setSection(""); }} className="mt-1 w-full rounded border p-2"><option value="">All roster classes</option>{classes.map((item) => <option key={item.class}>{item.class}</option>)}</select></label>
      <label className="text-sm font-medium">Section<select value={section} onChange={(event) => setSection(event.target.value)} className="mt-1 w-full rounded border p-2"><option value="">All sections</option>{availableSections.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="text-sm font-medium">Subject<input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="All subjects" className="mt-1 w-full rounded border p-2" /></label>
      <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-5">
        <button onClick={chooseDaily} className="rounded border px-3 py-2 text-sm">Daily</button>
        <label className="text-sm">Month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="ml-2 rounded border p-2" /></label>
        <button onClick={chooseMonthly} className="rounded border px-3 py-2 text-sm">Apply month</button>
        <button onClick={loadReport} disabled={busy || rosterLoading} className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Working…" : "View report"}</button>
        <select aria-label="Report download format" value={format} onChange={(event) => setFormat(event.target.value as ExportFormat)} className="rounded border p-2 text-sm"><option value="xlsx">Excel</option><option value="pdf">PDF</option><option value="csv">CSV</option></select>
        <button onClick={downloadReport} disabled={busy} className="rounded border px-4 py-2 text-sm disabled:opacity-50">Download</button>
      </div>
    </section>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{error}</p>}
    {data && <>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Recorded statuses", data.summary.recorded], ["Present", data.summary.present], ["Absent", data.summary.absent], ["Present percentage", percent(data.summary.percentage)]].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-white p-4 shadow"><div className="text-sm text-gray-600">{label}</div><div className="text-2xl font-bold">{value}</div></div>)}</section>
      <section className="grid gap-4 md:grid-cols-2"><SummaryTable title="Subject-wise" rows={data.summary.bySubject} /><SummaryTable title="Class-wise" rows={data.summary.byClass} /></section>
      <section className="overflow-x-auto rounded-xl bg-white p-5 shadow"><h2 className="mb-3 text-lg font-semibold">Attendance records</h2><table className="w-full min-w-[760px] text-left text-sm"><thead><tr className="border-b text-gray-600"><th className="py-2">Date</th><th>Student</th><th>Registration</th><th>Class / Section</th><th>Subject</th><th>Status</th></tr></thead><tbody>{data.rows.map((row, index) => <tr key={`${row.date}-${row.registerNo}-${row.subject}-${index}`} className="border-b last:border-0"><td className="py-2">{row.date}</td><td>{row.studentName}</td><td>{row.registerNo}</td><td>{row.className} / {row.section}</td><td>{row.subject}</td><td>{row.present ? "Present" : "Absent"}</td></tr>)}</tbody></table>{!data.rows.length && <p className="py-6 text-center text-gray-500">No recorded attendance matches these filters.</p>}</section>
    </>}
  </main></DashboardLayout>;
};

function SummaryTable({ title, rows }: { title: string; rows: ReportBucket[] }) {
  return <section className="rounded-xl bg-white p-5 shadow"><h2 className="mb-3 text-lg font-semibold">{title} summary</h2>{rows.length ? <div className="space-y-2">{rows.map((row) => <div key={row.name} className="flex items-center justify-between gap-3 border-b pb-2 text-sm last:border-0"><span>{row.name}</span><span>{row.present}/{row.recorded} present · {row.percentage.toFixed(1)}%</span></div>)}</div> : <p className="text-sm text-gray-500">No saved records.</p>}</section>;
}

export default AttendanceReports;
