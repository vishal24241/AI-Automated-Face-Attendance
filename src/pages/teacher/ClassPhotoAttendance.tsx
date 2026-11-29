import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import api from "../../utils/api";
import { useStudents } from "../../hooks/useStudents";

type RosterStudent = { id: string; name: string; registerNo: string; consented: boolean };
type Face = { faceId: string; thumbnail: string | null; status: "recognized" | "uncertain" | "unknown"; studentId: string | null; name?: string | null; registerNo?: string | null; nearestStudentName?: string | null; nearestRegisterNo?: string | null; confidence: number | null; distance: number; qualityIssue?: string | null };
type ReferenceDiagnostic = { studentId: string; name: string; registerNo: string; referencePhotos: number; usableEncodings: number; skipped: { missing?: number; unreadable?: number; no_face?: number; multiple_faces?: number; low_quality?: number; no_embedding?: number } };
type Analysis = { faces: Face[]; roster: RosterStudent[]; referenceDiagnostics?: ReferenceDiagnostic[]; categories: { recognized: number; uncertain: number; unknown: number; notDetected: number } };

const ClassPhotoAttendance = () => {
  const navigate = useNavigate();
  const { students, isLoading } = useStudents();
  const [teacher, setTeacher] = useState<{subject: string; subjects?: string[]; class: string; section: string} | null>(null);
  const [className, setClassName] = useState("");
  const [section, setSection] = useState("");
  const [subject, setSubject] = useState("");
  const [date, setDate] = useState(() => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10); });
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [present, setPresent] = useState<string[]>([]);
  const [faceStudents, setFaceStudents] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => { api.get("/teacher/profile").then(({data}) => { setTeacher(data); setSubject(data.subject || ""); setClassName(data.class || ""); setSection(data.section || ""); }).catch(() => setError("Could not load teacher class details.")); }, []);
  const classes = useMemo(() => [...new Set(students.map((s) => s.class))], [students]);
  const sections = useMemo(() => [...new Set(students.filter((s) => s.class === className).map((s) => s.section))], [students, className]);

  const choosePhoto = (file?: File) => {
    if (!file) return;
    setPhoto(file); setAnalysis(null); setPresent([]); setError(""); setMessage("");
    setPreview(URL.createObjectURL(file));
  };
  const analyze = async () => {
    if (!photo || !className || !section || !subject.trim() || !date) { setError("Choose a class, section, subject, date, and group photo."); return; }
    setBusy(true); setError(""); setAnalysis(null); setPresent([]);
    const form = new FormData(); form.append("photo", photo); form.append("className", className); form.append("section", section);
    try {
      const {data} = await api.post<Analysis>("/attendance/class-photo/analyze", form, { headers: { "Content-Type": "multipart/form-data" } });
      setAnalysis(data);
      const assignments: Record<string, string> = {};
      const initiallyPresent: string[] = [];
      for (const face of data.faces) if (face.studentId) { assignments[face.faceId] = face.studentId; if (face.status === "recognized") initiallyPresent.push(face.studentId); }
      setFaceStudents(assignments); setPresent([...new Set(initiallyPresent)]);
    } catch (e: unknown) { setError(axios.isAxiosError<{ message?: string }>(e) ? e.response?.data?.message || "Could not analyze this photo." : "Could not analyze this photo."); }
    finally { setBusy(false); }
  };

  const roster = analysis?.roster || [];
  const assignments = new Map<string, Face>();
  if (analysis) for (const face of analysis.faces) { const id = faceStudents[face.faceId] || ""; if (id) assignments.set(id, face); }
  const categorized = (status: Face["status"]) => analysis?.faces.filter((face) => face.status === status) || [];
  const toggleStudent = (id: string, checked: boolean) => setPresent((current) => checked ? [...new Set([...current, id])] : current.filter((item) => item !== id));

  const approve = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      const review = analysis?.faces.map((face) => ({ faceId: face.faceId, suggestedStudentId: face.studentId, assignedStudentId: faceStudents[face.faceId] || null, status: face.status, distance: face.distance, qualityIssue: face.qualityIssue || null })) || [];
      const {data} = await api.post("/attendance/class-photo/approve", { className, section, subject, date, studentIds: present, review });
      setMessage(`${data.savedCount} attendance record(s) saved. ${data.duplicateCount} duplicate record(s) were skipped.`);
    } catch (e: unknown) { setError(axios.isAxiosError<{ message?: string }>(e) ? e.response?.data?.message || "Could not save attendance." : "Could not save attendance."); }
    finally { setBusy(false); }
  };

  const faceCard = (face: Face) => {
    const assigned = faceStudents[face.faceId] || "";
    const student = roster.find((item) => item.id === assigned);
    return <div key={face.faceId} className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center">
      {face.thumbnail ? <img src={face.thumbnail} className="h-20 w-20 rounded object-cover" alt="Detected face crop" /> : <div className="h-20 w-20 rounded bg-gray-100" />}
      <div className="flex-1"><div className="font-medium">{student ? `${student.name} · ${student.registerNo}` : "Unknown / unassigned face"}</div><div className="text-sm text-gray-600">{face.status === "recognized" ? "Recognized" : face.status === "uncertain" ? "Uncertain match" : "Unknown"} · Confidence not calibrated{(face.studentId || face.nearestStudentName) ? ` · dlib distance ${face.distance.toFixed(3)} (lower is closer)` : ""}</div>{!student && face.nearestStudentName && <div className="text-xs text-gray-500">Closest candidate only, not assigned: {face.nearestStudentName}{face.nearestRegisterNo ? ` · ${face.nearestRegisterNo}` : ""}</div>}{face.qualityIssue && <div className="text-sm text-amber-700">Review required: {face.qualityIssue}</div>}
        <select aria-label="Assign detected face to a student" className="mt-2 w-full rounded border px-2 py-1 text-sm" value={assigned} onChange={(e) => { const next = e.target.value; const previous = assigned; setFaceStudents((old) => ({...old, [face.faceId]: next})); if (previous && previous !== next && !Object.entries(faceStudents).some(([key, value]) => key !== face.faceId && value === previous)) toggleStudent(previous, false); if (next) toggleStudent(next, true); }}><option value="">Unassigned / unknown</option>{roster.filter((item) => !Object.entries(faceStudents).some(([key, value]) => key !== face.faceId && value === item.id)).map((item) => <option key={item.id} value={item.id}>{item.name} · {item.registerNo}{item.consented ? "" : " (no biometric consent)"}</option>)}</select>
      </div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={student ? present.includes(student.id) : false} disabled={!student} onChange={(e) => student && toggleStudent(student.id, e.target.checked)} />Present</label>
    </div>;
  };

  return <DashboardLayout><div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
    <header><h1 className="text-2xl font-bold text-gray-900">Class Photo Attendance</h1><p className="mt-1 text-sm text-gray-600">Recognition suggests identities. Review every result and confirm present students before saving. Students not detected are never marked absent automatically.</p></header>
    <section className="grid gap-4 rounded-xl bg-white p-5 shadow sm:grid-cols-2 lg:grid-cols-4">
      <label className="text-sm font-medium">Class<select value={className} onChange={(e) => { setClassName(e.target.value); setSection(""); setAnalysis(null); }} className="mt-1 w-full rounded border p-2">{classes.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="text-sm font-medium">Section<select value={section} onChange={(e) => { setSection(e.target.value); setAnalysis(null); }} className="mt-1 w-full rounded border p-2">{sections.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="text-sm font-medium">Subject<select value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 w-full rounded border p-2"><option value="">Select subject</option>{(teacher?.subjects?.length ? teacher.subjects : teacher?.subject ? [teacher.subject] : []).map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="text-sm font-medium">Attendance date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded border p-2" /></label>
      <label className="text-sm font-medium sm:col-span-2 lg:col-span-4">Group photograph<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => choosePhoto(e.target.files?.[0])} className="mt-2 block w-full rounded border p-2" /><span className="mt-1 block text-xs font-normal text-gray-500">JPG, PNG or WebP, up to 10 MB. The uploaded photo is processed temporarily and deleted after analysis.</span></label>
      {preview && <img src={preview} alt="Selected group photo preview" className="max-h-72 rounded-lg object-contain sm:col-span-2 lg:col-span-4" />}
      <div className="flex gap-3 sm:col-span-2 lg:col-span-4"><button onClick={analyze} disabled={busy || isLoading} className="rounded bg-indigo-600 px-4 py-2 font-medium text-white disabled:opacity-50">{busy ? "Processing…" : "Analyze Photo"}</button><button onClick={() => navigate("/teacher/dashboard")} className="rounded border px-4 py-2">Cancel</button></div>
    </section>
    {error && <p role="alert" className="rounded bg-red-50 p-3 text-red-700">{error}</p>}{message && <p role="status" className="rounded bg-green-50 p-3 text-green-800">{message}</p>}
    {analysis && <>
      {!!analysis.referenceDiagnostics?.length && <section className="rounded-xl bg-white p-5 shadow"><h2 className="text-lg font-semibold">Reference photo processing</h2><p className="mb-3 text-sm text-gray-600">Only consented photos were processed. A student with zero usable encodings cannot be matched in this session.</p><div className="space-y-2">{analysis.referenceDiagnostics.map((item) => {
        const skipped = Object.entries(item.skipped || {}).filter(([, count]) => typeof count === "number" && count > 0).map(([reason, count]) => `${reason.replace(/_/g, " ")}: ${count}`).join(", ");
        return <div key={item.studentId} className="flex flex-wrap justify-between gap-2 border-b pb-2 text-sm last:border-0"><span>{item.name} {item.registerNo && `· ${item.registerNo}`}</span><span>{item.usableEncodings}/{item.referencePhotos} usable</span>{item.usableEncodings === 0 && <span className="w-full text-amber-700">No usable reference encoding. {item.referencePhotos === 0 ? "No reference photo paths were provided." : skipped ? `Skipped: ${skipped}.` : "Check the consented photo files and image quality."}</span>}</div>;
      })}</div></section>}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Recognized Students", analysis.categories.recognized], ["Uncertain Matches", analysis.categories.uncertain], ["Unknown Faces", analysis.categories.unknown], ["Registered Students Not Detected", roster.filter((student) => !assignments.has(student.id)).length]].map(([label, count]) => <div key={label} className="rounded-lg bg-white p-4 shadow"><div className="text-sm text-gray-600">{label}</div><div className="text-2xl font-bold">{count}</div></div>)}</section>
      {["recognized", "uncertain", "unknown"].map((category) => <section key={category} className="space-y-3 rounded-xl bg-white p-5 shadow"><h2 className="text-lg font-semibold">{category === "recognized" ? "Recognized Students" : category === "uncertain" ? "Uncertain Matches" : "Unknown Faces"}</h2>{categorized(category as Face["status"]).length ? categorized(category as Face["status"]).map(faceCard) : <p className="text-sm text-gray-500">None</p>}</section>)}
      <section className="space-y-3 rounded-xl bg-white p-5 shadow"><h2 className="text-lg font-semibold">Registered Students Not Detected</h2><p className="text-sm text-gray-600">No absent status is recorded for these students. You may manually confirm a student as present after review.</p>{roster.filter((student) => !assignments.has(student.id)).map((student) => <label key={student.id} className="flex items-center justify-between border-b py-2"><span>{student.name} · {student.registerNo}</span><span className="flex items-center gap-2 text-sm"><input type="checkbox" checked={present.includes(student.id)} onChange={(e) => toggleStudent(student.id, e.target.checked)} />Manually verified present</span></label>)}</section>
      <div className="flex justify-end gap-3"><button onClick={() => navigate("/teacher/dashboard")} className="rounded border px-4 py-2">Cancel</button><button onClick={approve} disabled={busy || !present.length} className="rounded bg-green-700 px-5 py-2 font-medium text-white disabled:opacity-50">Approve &amp; Save Attendance</button></div>
    </>}
  </div></DashboardLayout>;
};

export default ClassPhotoAttendance;
