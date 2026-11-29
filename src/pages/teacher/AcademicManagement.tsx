import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { CheckCircle2, Loader2, Plus, RotateCw, X } from "lucide-react";
import { toast } from "react-hot-toast";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import api from "../../utils/api";
import { useTheme } from "../../hooks/useTheme";
import "./AcademicManagement.css";

interface AcademicStructure {
  classes: Array<{ class: string; section: string; studentCount: number }>;
  subjects: string[];
}

const emptyStructure: AcademicStructure = { classes: [], subjects: [] };
const requestMessage = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export default function AcademicManagement() {
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const [data, setData] = useState<AcademicStructure>(emptyStructure);
  const [subject, setSubject] = useState("");
  const [loadingStructure, setLoadingStructure] = useState(true);
  const [structureError, setStructureError] = useState("");
  const [savingSubjects, setSavingSubjects] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [subjectToRemove, setSubjectToRemove] = useState<string | null>(null);
  const subjectRequestInFlight = useRef(false);
  const darkToastStyle = theme === "dark"
    ? { background: "#1f2937", color: "#f9fafb", border: "1px solid #4b5563" }
    : undefined;

  const refresh = async () => {
    setLoadingStructure(true);
    setStructureError("");
    try {
      const { data: structure } = await api.get<AcademicStructure>("/teacher/academic-structure");
      setData({
        classes: Array.isArray(structure.classes) ? structure.classes : [],
        subjects: Array.isArray(structure.subjects) ? structure.subjects : [],
      });
    } catch (requestError) {
      setStructureError(requestMessage(requestError, "Could not load subjects and class groups."));
    } finally {
      setLoadingStructure(false);
    }
  };

  useEffect(() => {
    void refresh();
    api.get("/teacher/profile")
      .then(({ data: profile }) => { setEmail(profile.email || ""); setDisplayName(profile.displayName || ""); })
      .catch((requestError) => setError(requestMessage(requestError, "Could not load teacher notification settings.")));
  }, []);

  const saveEmailSettings = async () => {
    if (savingProfile) return;
    setSavingProfile(true); setError(""); setMessage("");
    try {
      await api.put("/teacher/profile", { email, displayName });
      const success = email.trim() ? "Teacher contact and daily report email saved." : "Teacher name saved. Daily email reports are paused until an email is added.";
      setMessage(success);
      toast.success(success, { style: darkToastStyle });
    } catch (requestError) {
      const failure = requestMessage(requestError, "Could not save teacher email settings.");
      setError(failure); toast.error(failure, { style: darkToastStyle });
    } finally { setSavingProfile(false); }
  };

  const saveSubjects = async (subjects: string[], successMessage: string) => {
    if (subjectRequestInFlight.current) return false;
    subjectRequestInFlight.current = true;
    setSavingSubjects(true); setError(""); setMessage("");
    try {
      // Keep the existing API contract. The server confirms the complete list
      // before the UI replaces its current copy.
      const { data: saved } = await api.put<{ subjects: string[] }>("/teacher/subjects", { subjects });
      if (!Array.isArray(saved.subjects)) throw new Error("The server returned an invalid subject list.");
      setData((current) => ({ ...current, subjects: saved.subjects }));
      setMessage(successMessage);
      toast.success(successMessage, { style: darkToastStyle });
      return true;
    } catch (requestError) {
      const failure = requestMessage(requestError, requestError instanceof Error ? requestError.message : "Could not save subjects.");
      setError(failure);
      toast.error(failure, { style: darkToastStyle });
      return false;
    } finally {
      subjectRequestInFlight.current = false;
      setSavingSubjects(false);
    }
  };

  const addSubject = async () => {
    const value = subject.trim();
    if (!value) {
      const failure = "Enter a subject name before adding it.";
      setError(failure); setMessage(""); toast.error(failure, { style: darkToastStyle });
      return;
    }
    if (value.length > 100) {
      const failure = "Subject names must be 100 characters or fewer.";
      setError(failure); setMessage(""); toast.error(failure, { style: darkToastStyle });
      return;
    }
    if (data.subjects.some((item) => item.trim().toLocaleLowerCase() === value.toLocaleLowerCase())) {
      const failure = `"${value}" is already configured.`;
      setError(failure); setMessage(""); toast.error(failure, { style: darkToastStyle });
      return;
    }
    if (await saveSubjects([...data.subjects, value], `Added "${value}".`)) setSubject("");
  };

  const removeSubject = async () => {
    if (!subjectToRemove) return;
    const selected = subjectToRemove;
    const saved = await saveSubjects(
      data.subjects.filter((item) => item !== selected),
      `Removed "${selected}". Existing attendance history was preserved.`,
    );
    if (saved) setSubjectToRemove(null);
  };

  const transition = { duration: reducedMotion ? 0 : 0.2 };

  return <DashboardLayout>
    <main className="academic-management mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="academic-heading">
        <h1 className="text-2xl font-bold">Class, Section &amp; Subject Management</h1>
        <p>Class and section groups use the existing student roster. Configured subjects are shared with manual and class-photo attendance.</p>
      </header>

      {error && <motion.p key={error} initial={reducedMotion ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="alert" className="academic-feedback academic-feedback-error">{error}</motion.p>}
      {message && <motion.p key={message} initial={reducedMotion ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} role="status" className="academic-feedback academic-feedback-success"><CheckCircle2 size={18} />{message}</motion.p>}

      <section className="academic-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-semibold">Class and section groups</h2><p className="academic-muted">Groups come from teacher-linked student records; no duplicate class tables are used.</p></div>
          <Link to="/teacher/add-student" className="academic-primary-button">Add student / group</Link>
        </div>
        {loadingStructure ? <div className="academic-loading" role="status"><Loader2 className="animate-spin" size={18} />Loading class groups and subjects…</div>
          : structureError ? <div className="academic-empty"><p>{structureError}</p><button type="button" onClick={() => void refresh()} className="academic-secondary-button"><RotateCw size={15} />Retry loading</button></div>
            : <div className="academic-group-list">{data.classes.map((group) => <div key={`${group.class}\u0000${group.section}`} className="academic-group-row"><span className="font-medium">{group.class} / {group.section}</span><span className="academic-muted">{group.studentCount} students</span><Link className="academic-secondary-button" to={`/teacher/students?class=${encodeURIComponent(group.class)}&section=${encodeURIComponent(group.section)}`}>Manage roster</Link></div>)}{!data.classes.length && <p className="academic-empty">No class groups yet. Add a student with a class and section to create one.</p>}</div>}
      </section>

      <section className="academic-card" aria-labelledby="subjects-heading" aria-busy={loadingStructure || savingSubjects}>
        <div className="academic-section-heading"><div><h2 id="subjects-heading" className="text-lg font-semibold">Subjects</h2><p className="academic-muted">Manage the list used by manual attendance, class-photo attendance and reports.</p></div><span className="academic-count">{data.subjects.length} configured</span></div>
        {loadingStructure ? <div className="academic-loading" role="status"><Loader2 className="animate-spin" size={18} />Loading subjects…</div>
          : structureError ? <p className="academic-empty">Subjects could not be loaded. Use “Retry loading” above to try again.</p>
            : data.subjects.length ? <ul className="academic-subject-list" aria-label="Configured subjects">{data.subjects.map((item) => <li key={item} className="academic-subject-chip"><span className="academic-subject-name" title={item}>{item}</span><button type="button" aria-label={`Remove ${item}`} title={`Remove ${item}`} disabled={savingSubjects} onClick={() => setSubjectToRemove(item)} className="academic-remove-button"><X size={17} aria-hidden="true" /></button></li>)}</ul>
              : <p className="academic-empty">No subjects configured yet. Add a subject below.</p>}

        <form className="academic-subject-form" onSubmit={(event) => { event.preventDefault(); void addSubject(); }}>
          <label className="sr-only" htmlFor="academic-subject-name">Subject name</label>
          <input id="academic-subject-name" value={subject} maxLength={100} disabled={savingSubjects} onChange={(event) => setSubject(event.target.value)} placeholder="Enter a subject name" className="academic-subject-input" />
          <button type="submit" disabled={savingSubjects} className="academic-primary-button academic-add-button"><span>{savingSubjects ? <Loader2 size={17} className="animate-spin" /> : <Plus size={17} />}</span>{savingSubjects ? "Saving subject…" : "Add subject"}</button>
        </form>
      </section>

      <section className="academic-card">
        <h2 className="text-lg font-semibold">Daily report email</h2><p className="academic-muted">Approved attendance summaries are emailed daily at 7:00 PM IST.</p>
        <div className="academic-profile-grid"><label>Teacher name<input value={displayName} maxLength={120} onChange={(event) => setDisplayName(event.target.value)} placeholder="Name shown in email" className="academic-subject-input" /></label><label>Email address<input type="email" value={email} maxLength={254} onChange={(event) => setEmail(event.target.value)} placeholder="teacher@example.edu" className="academic-subject-input" /></label></div>
        <button type="button" disabled={savingProfile} onClick={() => void saveEmailSettings()} className="academic-primary-button academic-profile-save">{savingProfile ? "Saving…" : "Save email settings"}</button>
      </section>
    </main>

    <AnimatePresence>{subjectToRemove && <motion.div className="academic-modal-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget && !savingSubjects) setSubjectToRemove(null); }}>
      <motion.section role="dialog" aria-modal="true" aria-labelledby="remove-subject-title" initial={reducedMotion ? false : { opacity: 0, scale: 0.97, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={transition} className="academic-modal">
        <h2 id="remove-subject-title">Remove subject?</h2><p>Remove “{subjectToRemove}” from the configured list? Existing attendance records and reports will be preserved.</p>
        <div className="academic-modal-actions"><button type="button" disabled={savingSubjects} onClick={() => setSubjectToRemove(null)} className="academic-secondary-button">Keep subject</button><button type="button" disabled={savingSubjects} onClick={() => void removeSubject()} className="academic-danger-button">{savingSubjects ? <Loader2 size={16} className="animate-spin" /> : null}{savingSubjects ? "Removing…" : "Remove subject"}</button></div>
      </motion.section>
    </motion.div>}</AnimatePresence>
  </DashboardLayout>;
}
