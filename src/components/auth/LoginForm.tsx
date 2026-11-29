import React from "react";
import { LoginFormProps } from "./types";
import { LoginHeader } from "./LoginHeader";
import { LoginFormFields } from "./LoginFormFields";
import { ErrorMessage } from "../common/ErrorMessage";
import { motion, useReducedMotion } from "framer-motion";
import CredentialHelp from "./CredentialHelp";
import { ShieldCheck, ScanFace, Fingerprint, Sparkles } from "lucide-react";
import { useTheme } from "../../hooks/useTheme";

export const LoginForm: React.FC<LoginFormProps> = ({
  onSubmit,
  error,
  role,
}) => {
  const reduceMotion = useReducedMotion();
  const isTeacher = role === "teacher";
  const { theme } = useTheme();

  if (!isTeacher) {
    return (
      <div className={`student-login-page relative min-h-screen overflow-hidden transition-colors duration-300 ${
  theme === "dark"
    ? "bg-slate-950 text-white"
    : "bg-gradient-to-br from-indigo-100 via-white to-purple-100 text-slate-900"
}`}>
        {/* Student background decoration */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-300/30 blur-3xl" />
          <div className="absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-purple-300/30 blur-3xl" />
        </div>

        <div className="relative z-10 flex min-h-screen items-center justify-center px-5 py-10">
          <motion.div
            className={`w-full max-w-md rounded-3xl border p-8 shadow-2xl backdrop-blur-xl sm:p-10 transition-colors duration-300 ${
  theme === "dark"
    ? "border-slate-700 bg-slate-900 text-white"
    : "border-white/60 bg-white/90 text-slate-900"
}`}
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          >
            {/* Student icon */}
            <motion.div
              className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-500/30"
              initial={reduceMotion ? false : { scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.4 }}
            >
              <ScanFace className="h-8 w-8" />
            </motion.div>

            <div className="mb-8 text-center">
              <div className={`mb-3 flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] ${
  theme === "dark" ? "text-indigo-400" : "text-indigo-600"
}`}>
                <Sparkles className="h-4 w-4" />
                Student Portal
              </div>

              <LoginHeader role={role} />

              <p className={`mt-3 text-sm leading-6 ${
  theme === "dark" ? "text-slate-400" : "text-slate-500"
}`}>
                Sign in to view your attendance, class updates and messages.
              </p>
            </div>

            {/* Login form */}
            <div className={`rounded-2xl border p-5 shadow-sm transition-colors duration-300 ${
  theme === "dark"
    ? "border-slate-700 bg-slate-800"
    : "border-slate-200 bg-slate-50/80"
}`}>
              <LoginFormFields onSubmit={onSubmit} />

              {error && (
                <motion.div
                  initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4"
                >
                  <ErrorMessage message={error} />
                </motion.div>
              )}
            </div>

            <div className="mt-6 text-center">
              <CredentialHelp role={role} />
            </div>

            <div className={`mt-7 flex items-center justify-center gap-2 text-xs ${
  theme === "dark" ? "text-slate-500" : "text-slate-400"
}`}>
              <ShieldCheck className="h-4 w-4" />
              Secure sign in for enrolled students
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 text-white">
      {/* Animated background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl"
          animate={
            reduceMotion
              ? undefined
              : {
                  x: [0, 70, 0],
                  y: [0, 40, 0],
                }
          }
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />

        <motion.div
          className="absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-purple-600/20 blur-3xl"
          animate={
            reduceMotion
              ? undefined
              : {
                  x: [0, -60, 0],
                  y: [0, -40, 0],
                }
          }
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />

        <div className="absolute inset-0 opacity-[0.08] bg-[linear-gradient(rgba(255,255,255,0.15)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.15)_1px,transparent_1px)] bg-[size:48px_48px]" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl items-center justify-center px-5 py-10 lg:px-8">
        <div className="grid w-full overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] shadow-2xl shadow-indigo-950/40 backdrop-blur-xl lg:grid-cols-2">

          {/* Left AI panel */}
          <motion.div
            className="relative hidden min-h-[650px] overflow-hidden p-10 lg:flex lg:flex-col lg:justify-between"
            initial={reduceMotion ? false : { opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div>
              <div className="mb-8 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-400/10 px-4 py-2 text-sm text-indigo-200">
                <Sparkles className="h-4 w-4" />
                AI Attendance System
              </div>

              <h1 className="max-w-md text-4xl font-bold leading-tight xl:text-5xl">
                Smart attendance.
                <span className="block bg-gradient-to-r from-indigo-300 via-purple-300 to-cyan-300 bg-clip-text text-transparent">
                  Smarter classrooms.
                </span>
              </h1>

              <p className="mt-5 max-w-md text-base leading-7 text-slate-300">
                Secure teacher access to manage students, attendance,
                analytics and classroom activity from one intelligent
                dashboard.
              </p>
            </div>

            <div className="relative mx-auto flex h-72 w-72 items-center justify-center">
              <motion.div
                className="absolute inset-5 rounded-full border border-indigo-400/30"
                animate={
                  reduceMotion
                    ? undefined
                    : { scale: [1, 1.08, 1], opacity: [0.5, 1, 0.5] }
                }
                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              />

              <motion.div
                className="absolute inset-12 rounded-full border border-purple-400/30"
                animate={reduceMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
              />

              <div className="relative flex h-36 w-36 items-center justify-center rounded-3xl border border-white/10 bg-white/[0.07] shadow-2xl shadow-indigo-500/20">
                <Fingerprint
                  className="h-24 w-24 text-indigo-300"
                  strokeWidth={1.2}
                />

                <motion.div
                  className="absolute left-5 right-5 h-0.5 bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_14px_rgba(103,232,249,0.9)]"
                  animate={
                    reduceMotion
                      ? undefined
                      : { top: ["20%", "80%", "20%"] }
                  }
                  transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
                />
              </div>

              <div className="absolute -bottom-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs font-medium text-emerald-300">
                ? Secure biometric environment
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                ["24/7", "Access"],
                ["AI", "Powered"],
                ["100%", "Secure"],
              ].map(([value, label], index) => (
                <motion.div
                  key={label}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"
                  initial={reduceMotion ? false : { opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.35 + index * 0.1 }}
                >
                  <div className="text-lg font-bold text-white">{value}</div>
                  <div className="mt-1 text-xs text-slate-400">{label}</div>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Teacher login panel */}
          <motion.div
            className="flex min-h-[650px] items-center bg-white p-7 text-slate-900 sm:p-10 dark:bg-slate-900 dark:text-white"
            initial={reduceMotion ? false : { opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
          >
            <div className="mx-auto w-full max-w-md">
              <div className="mb-8">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-500/30">
                  <ScanFace className="h-7 w-7" />
                </div>

                <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600 dark:text-indigo-400">
                  <ShieldCheck className="h-4 w-4" />
                  Secure Teacher Access
                </div>

                <LoginHeader role={role} />

                <p className="mt-3 text-sm leading-6 text-slate-500 dark:text-slate-400">
                  Sign in to manage your classroom and attendance securely.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800/70">
                <LoginFormFields onSubmit={onSubmit} />

                {error && (
                  <motion.div
                    initial={reduceMotion ? false : { opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mt-4"
                  >
                    <ErrorMessage message={error} />
                  </motion.div>
                )}
              </div>

              <div className="mt-6 text-center">
                <CredentialHelp role={role} />
              </div>

              <div className="mt-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <ShieldCheck className="h-4 w-4" />
                Your teacher credentials are securely processed
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};

