import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, CheckCircle2, Circle, ClipboardCheck, Search, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-hot-toast";
import { v4 as uuidv4 } from "uuid";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import { useStudents } from "../../hooks/useStudents";
import api from "../../utils/api";

type Mark = "present" | "absent";
type AttendanceMarks = Record<string, Mark>;

const localDate = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const MarkAttendance = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();
  const { students, isLoading, error } = useStudents();
  const [className, setClassName] = useState("");
  const [section, setSection] = useState("");
  const [subject, setSubject] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [date, setDate] = useState(localDate);
  const [search, setSearch] = useState("");
  const [marks, setMarks] = useState<AttendanceMarks>({});
  const [modal, setModal] = useState<"approve" | "cancel" | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [requestId, setRequestId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    api.get("/teacher/profile").then(({ data }) => {
      const configured = Array.isArray(data.subjects) ? data.subjects : data.subject ? [data.subject] : [];
      setSubjects(configured);
      setSubject(data.subject || configured[0] || "");
    }).catch(() => setErrorMessage("Could not load teacher subjects. You can enter a subject manually."));
  }, []);

  const classes = [...new Set(students.map((student) => student.class).filter(Boolean))].sort();
  const sections = [...new Set(students.filter((student) => student.class === className).map((student) => student.section).filter(Boolean))].sort();
  const roster = students.filter((student) => student.class === className && student.section === section);
  const visibleStudents = roster.filter((student) => `${student.name} ${student.registerNo}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const presentCount = roster.filter((student) => marks[student._id] === "present").length;
  const absentCount = roster.filter((student) => marks[student._id] === "absent").length;
  const pendingCount = roster.length - presentCount - absentCount;
  const statusCount = presentCount + absentCount;
  const hasEdits = statusCount > 0;

  const updateMark = (studentId: string, mark: Mark) => {
    setErrorMessage("");
    setSavedCount(null);
    setRequestId("");
    setMarks((current) => ({ ...current, [studentId]: mark }));
  };

  const approve = async () => {
    const records = roster.filter((student) => marks[student._id]).map((student) => ({
      studentId: student._id,
      present: marks[student._id] === "present",
    }));
    if (!records.length) {
      setModal(null);
      setErrorMessage("Mark at least one student Present or Absent before approval. Pending students will not be saved.");
      return;
    }
    if (!className || !section || !subject.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setModal(null);
      setErrorMessage("Choose a class, section, configured subject, and valid attendance date.");
      return;
    }
    setSaving(true);
    setErrorMessage("");
    const id = requestId || uuidv4();
    setRequestId(id);
    try {
      const { data } = await api.post("/attendance/approve", {
        className, section, subject: subject.trim(), date, records, review: [], source: "manual", sessionId: id,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["attendance"] }),
        queryClient.invalidateQueries({ queryKey: ["reports"] }),
      ]);
      setSavedCount(data.savedCount ?? records.length);
      setMarks({});
      setRequestId("");
      setModal(null);
      toast.success(`Approved attendance saved for ${data.savedCount ?? records.length} students.`);
    } catch (requestError: unknown) {
      const responseMessage = (requestError as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setErrorMessage(responseMessage || "Attendance could not be saved. Your selections are still here so you can retry safely.");
      toast.error(responseMessage || "Attendance could not be saved.");
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => {
    if (hasEdits || className || section || subject) setModal("cancel");
    else navigate("/teacher/dashboard");
  };

  const buttonMotion = reducedMotion ? {} : { whileHover: { y: -1 }, whileTap: { scale: 0.97 } };
  const transition = { duration: reducedMotion ? 0 : 0.25 };

  return <DashboardLayout>
    <motion.div className="mx-auto max-w-6xl p-4 sm:p-6" initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={transition}>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div><div className="flex items-center gap-3"><span className="rounded-xl bg-indigo-100 p-2.5 text-indigo-700"><ClipboardCheck size={23} /></span><h1 className="text-2xl font-bold text-gray-900">Manual Attendance</h1></div><p className="mt-2 text-sm text-gray-600">Review each status, then approve the selected records. Unmarked students remain pending.</p></div>
        <motion.button {...buttonMotion} type="button" onClick={cancel} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-indigo-500">Cancel</motion.button>
      </header>

      <section className="mb-5 rounded-xl bg-white p-5 shadow" aria-label="Attendance details">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-gray-700">Class<select value={className} onChange={(event) => { setClassName(event.target.value); setSection(""); setMarks({}); setSavedCount(null); setRequestId(""); }} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5"><option value="">Select class</option>{classes.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="text-sm font-medium text-gray-700">Section<select value={section} disabled={!className} onChange={(event) => { setSection(event.target.value); setMarks({}); setSavedCount(null); setRequestId(""); }} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 disabled:opacity-60"><option value="">Select section</option>{sections.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="text-sm font-medium text-gray-700">Subject{subjects.length ? <select value={subject} onChange={(event) => { setSubject(event.target.value); setRequestId(""); }} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5"><option value="">Select subject</option>{subjects.map((item) => <option key={item} value={item}>{item}</option>)}</select> : <input value={subject} maxLength={100} onChange={(event) => { setSubject(event.target.value); setRequestId(""); }} placeholder="Enter subject" className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5" />}</label>
          <label className="text-sm font-medium text-gray-700">Attendance date<input type="date" value={date} max={localDate()} onChange={(event) => { setDate(event.target.value); setRequestId(""); }} className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5" /></label>
        </div>
      </section>

      <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-live="polite">
        {[["Roster", roster.length, "text-gray-900"], ["Present", presentCount, "text-green-700"], ["Absent", absentCount, "text-red-700"], ["Pending", pendingCount, "text-amber-700"]].map(([label, count, color]) => <motion.div key={label} layout transition={transition} className="rounded-xl bg-white p-4 shadow"><div className="text-sm text-gray-500">{label}</div><motion.div key={`${label}-${count}`} initial={reducedMotion ? false : { y: 4, opacity: 0.5 }} animate={{ y: 0, opacity: 1 }} transition={transition} className={`mt-1 text-2xl font-bold ${color}`}>{count}</motion.div></motion.div>)}
      </section>

      <section className="overflow-hidden rounded-xl bg-white shadow">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-5"><div><h2 className="text-lg font-semibold text-gray-900">Student roster</h2><p className="mt-1 text-sm text-gray-500">Search by student name or registration number.</p></div><label className="relative block w-full sm:w-72"><Search className="absolute left-3 top-2.5 text-gray-400" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search students" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm" /></label></div>
        {isLoading ? <p className="p-8 text-center text-sm text-gray-500">Loading student roster…</p> : error ? <p role="alert" className="p-8 text-center text-sm text-red-700">Could not load the student roster. Refresh and try again.</p> : !className || !section ? <p className="p-8 text-center text-sm text-gray-500">Choose a class and section to load its current registered students.</p> : !visibleStudents.length ? <p className="p-8 text-center text-sm text-gray-500">{roster.length ? "No students match this search." : "No students are registered for this class and section."}</p> : <div className="divide-y divide-gray-100">
          <AnimatePresence initial={false}>{visibleStudents.map((student, index) => {
            const mark = marks[student._id];
            return <motion.article key={student._id} layout initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ ...transition, delay: reducedMotion ? 0 : Math.min(index * 0.025, 0.2) }} className="group flex flex-wrap items-center gap-3 px-5 py-4 transition hover:-translate-y-px hover:bg-indigo-50/50">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${mark === "present" ? "bg-green-100 text-green-700" : mark === "absent" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-400"}`}>{mark === "present" ? <CheckCircle2 size={20} /> : mark === "absent" ? <X size={20} /> : <Circle size={18} />}</span>
              <div className="min-w-40 flex-1"><div className="font-semibold text-gray-900">{student.name}</div><div className="text-sm text-gray-500">Registration: {student.registerNo}</div></div>
              <span className={`mr-2 rounded-full px-2.5 py-1 text-xs font-medium ${mark === "present" ? "bg-green-100 text-green-800" : mark === "absent" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>{mark ? mark[0].toUpperCase() + mark.slice(1) : "Pending"}</span>
              <div className="flex gap-2"><motion.button {...buttonMotion} type="button" aria-pressed={mark === "present"} onClick={() => updateMark(student._id, "present")} className={`rounded-lg px-3 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-green-500 ${mark === "present" ? "bg-green-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-green-100"}`}><Check className="mr-1 inline" size={15} />Present</motion.button><motion.button {...buttonMotion} type="button" aria-pressed={mark === "absent"} onClick={() => updateMark(student._id, "absent")} className={`rounded-lg px-3 py-2 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-red-500 ${mark === "absent" ? "bg-red-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-red-100"}`}>Absent</motion.button><button type="button" disabled={!mark} onClick={() => { setMarks((current) => { const next = { ...current }; delete next[student._id]; return next; }); setRequestId(""); }} className="rounded-lg border border-gray-300 px-2.5 py-2 text-sm text-gray-600 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40">Clear</button></div>
            </motion.article>;
          })}</AnimatePresence>
        </div>}
      </section>

      {errorMessage && <motion.p initial={reducedMotion ? false : { x: 0 }} animate={reducedMotion ? { x: 0 } : { x: [0, -5, 5, -4, 4, 0] }} role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorMessage}</motion.p>}
      {savedCount !== null && <motion.p initial={reducedMotion ? false : { opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} role="status" className="mt-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"><CheckCircle2 size={18} />Approved and saved {savedCount} attendance {savedCount === 1 ? "record" : "records"}. Pending students were left unchanged.</motion.p>}

      <footer className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 shadow"><p className="text-sm text-gray-600">{statusCount} reviewed · {pendingCount} pending · Pending rows are excluded from approval.</p><motion.button {...buttonMotion} type="button" disabled={saving || statusCount === 0 || !className || !section || !subject.trim()} onClick={() => setModal("approve")} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-indigo-700 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">{saving && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{saving ? "Saving approved attendance…" : "Review and approve"}</motion.button></footer>
    </motion.div>

    <AnimatePresence>{modal && <motion.div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setModal(null); }}><motion.div role="dialog" aria-modal="true" aria-labelledby="attendance-modal-title" initial={reducedMotion ? false : { scale: 0.96, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, opacity: 0 }} transition={transition} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
      {modal === "approve" ? <><h2 id="attendance-modal-title" className="text-xl font-bold text-gray-900">Approve attendance?</h2><p className="mt-2 text-sm text-gray-600">You are about to save {statusCount} reviewed records for {className} / {section} · {subject} on {date}.</p><div className="mt-4 grid grid-cols-3 gap-2 text-center text-sm"><div className="rounded-lg bg-green-50 p-3 text-green-800">Present<strong className="block text-lg">{presentCount}</strong></div><div className="rounded-lg bg-red-50 p-3 text-red-800">Absent<strong className="block text-lg">{absentCount}</strong></div><div className="rounded-lg bg-amber-50 p-3 text-amber-800">Pending<strong className="block text-lg">{pendingCount}</strong></div></div><p className="mt-3 text-xs text-gray-500">Pending students will not be written or marked absent. Approval is recorded for the teacher.</p><div className="mt-6 flex justify-end gap-2"><button type="button" disabled={saving} onClick={() => setModal(null)} className="rounded-lg border px-4 py-2 text-sm font-medium">Continue editing</button><button type="button" disabled={saving} onClick={() => void approve()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving…" : "Confirm and save"}</button></div></> : <><h2 id="attendance-modal-title" className="text-xl font-bold text-gray-900">Discard changes?</h2><p className="mt-2 text-sm text-gray-600">Unsaved selections will be discarded. No attendance will be saved.</p><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setModal(null)} className="rounded-lg border px-4 py-2 text-sm font-medium">Continue editing</button><button type="button" onClick={() => { setModal(null); navigate("/teacher/dashboard"); }} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">Discard changes</button></div></>}
    </motion.div></motion.div>}</AnimatePresence>
  </DashboardLayout>;
};

export default MarkAttendance;
