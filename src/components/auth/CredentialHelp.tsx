import { useState, type FormEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import axios from "axios";
import api from "../../utils/api";

interface CredentialHelpProps {
  role: "student" | "teacher";
}

export default function CredentialHelp({ role }: CredentialHelpProps) {
  const [open, setOpen] = useState(false);
  const [teacherId, setTeacherId] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState("");
  const [resetting, setResetting] = useState(false);
  const reduceMotion = useReducedMotion();
  const isStudent = role === "student";

  const resetTeacherPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setResetError("");
    setResetSuccess("");
    setResetting(true);
    try {
      const response = await api.post("/auth/teacher/reset-password", {
        username: teacherId.trim(),
        recoveryKey,
        newPassword,
      });
      setResetSuccess(response.data.message);
      setRecoveryKey("");
      setNewPassword("");
    } catch (error) {
      setResetError(
        axios.isAxiosError(error)
          ? error.response?.data?.message || "Could not reset the password. Try again."
          : "Could not reset the password. Try again.",
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="text-sm font-medium text-indigo-700 hover:text-indigo-900 hover:underline focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 rounded"
        onClick={() => setOpen(true)}
      >
        Forgot ID or password?
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="credential-help-title"
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
              initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2 }}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-700">Account help</p>
                  <h2 id="credential-help-title" className="mt-2 text-xl font-semibold text-slate-900">Forgot your {isStudent ? "student" : "teacher"} login?</h2>
                </div>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close account help" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                  <X size={19} />
                </button>
              </div>

              {isStudent ? (
                <div className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
                  <p>Your login ID and initial password are created by your teacher when you are added to the class.</p>
                  <ol className="list-decimal space-y-2 pl-5">
                    <li>Ask your class teacher to confirm your student login ID.</li>
                    <li>If you forgot your password, ask the teacher to set a new one. Your existing attendance records stay with your account.</li>
                  </ol>
                </div>
              ) : (
                <>
                  <p className="mt-3 text-sm leading-6 text-slate-600">Reset your password with your teacher ID and the recovery key configured for this system.</p>
                  <form className="mt-4 space-y-3" onSubmit={resetTeacherPassword}>
                    <label className="block text-sm font-medium text-slate-700" htmlFor="teacher-reset-id">Teacher ID / username</label>
                    <input id="teacher-reset-id" autoComplete="username" required value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100" />
                    <label className="block text-sm font-medium text-slate-700" htmlFor="teacher-recovery-key">System recovery key</label>
                    <input id="teacher-recovery-key" type="password" autoComplete="off" required value={recoveryKey} onChange={(event) => setRecoveryKey(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100" />
                    <label className="block text-sm font-medium text-slate-700" htmlFor="teacher-new-password">New password</label>
                    <input id="teacher-new-password" type="password" autoComplete="new-password" minLength={12} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100" />
                    <p className="text-xs leading-5 text-slate-500">The recovery key is set by the system administrator in the server environment. New passwords must be at least 12 characters.</p>
                    {resetError && <p role="alert" className="text-sm text-red-700">{resetError}</p>}
                    {resetSuccess && <p role="status" className="text-sm text-green-700">{resetSuccess}</p>}
                    <button type="submit" disabled={resetting} className="w-full rounded-xl bg-indigo-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-800 disabled:cursor-wait disabled:opacity-60">{resetting ? "Resetting password…" : "Reset teacher password"}</button>
                  </form>
                </>
              )}

              {isStudent && <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-xs leading-5 text-slate-500">For account security, this system does not reveal saved passwords or reset them using an unverified ID.</p>}
              <button type="button" onClick={() => setOpen(false)} className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Close</button>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
