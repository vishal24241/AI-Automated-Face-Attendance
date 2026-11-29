export function validateTeacherSubjects(input) {
  if (!Array.isArray(input) || input.length > 40) {
    return { ok: false, status: 400, message: "Subjects must be an array of up to 40 names." };
  }

  const subjects = [];
  const seen = new Set();
  for (const value of input) {
    if (typeof value !== "string") {
      return { ok: false, status: 400, message: "Each subject name must be text." };
    }
    const subject = value.trim();
    if (!subject) return { ok: false, status: 400, message: "Subject names cannot be empty." };
    if (subject.length > 100) return { ok: false, status: 400, message: "Subject names must be 100 characters or fewer." };
    const key = subject.toLocaleLowerCase();
    if (seen.has(key)) return { ok: false, status: 409, message: `Subject "${subject}" is already in the list.` };
    seen.add(key);
    subjects.push(subject);
  }
  return { ok: true, subjects };
}

export function subjectDatabaseFailure(error) {
  const code = error?.code;
  if (code === "42703" && (error?.column === "subjects" || (/subjects/i.test(error?.message || "") && /does not exist/i.test(error?.message || "")))) {
    return {
      status: 503,
      message: "Subject storage is not installed in Supabase. Apply supabase/migrations/20261128_teacher_subject_management.sql, then retry.",
    };
  }
  if ((typeof code === "string" && code.startsWith("08")) || ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH"].includes(code)) {
    return { status: 503, message: "Supabase is temporarily unavailable. The subject list was not changed; please retry." };
  }
  return { status: 500, message: "The subject list could not be saved because of a database error." };
}
