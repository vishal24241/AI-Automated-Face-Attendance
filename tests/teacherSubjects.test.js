import test from "node:test";
import assert from "node:assert/strict";
import { subjectDatabaseFailure, validateTeacherSubjects } from "../server/utils/teacherSubjects.js";

test("subject list trims spaces and preserves configured subjects", () => {
  assert.deepEqual(validateTeacherSubjects(["  Artificial Intelligence  ", "Machine Learning"]), {
    ok: true,
    subjects: ["Artificial Intelligence", "Machine Learning"],
  });
});

test("blank subject names return a client validation error", () => {
  const result = validateTeacherSubjects(["   "]);
  assert.equal(result.ok, false);
  assert.equal(result.status, 400);
  assert.match(result.message, /cannot be empty/i);
});

test("case-insensitive duplicates return conflict instead of reaching Supabase", () => {
  const result = validateTeacherSubjects(["Artificial Intelligence", " artificial intelligence "]);
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
});

test("missing Supabase subjects column gives a migration-specific service response", () => {
  const result = subjectDatabaseFailure({ code: "42703", message: 'column "subjects" of relation "teachers" does not exist' });
  assert.equal(result.status, 503);
  assert.match(result.message, /20261128_teacher_subject_management\.sql/);
});

test("database connection errors return service unavailable and unexpected errors remain server errors", () => {
  assert.equal(subjectDatabaseFailure({ code: "ECONNREFUSED" }).status, 503);
  assert.equal(subjectDatabaseFailure({ code: "XX000" }).status, 500);
});
