import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Teacher from "../models/Teacher.js";
import { connectDB, disconnectDB } from "../utils/db.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "../..");

dotenv.config({ path: path.join(projectRoot, ".env") });

const username = process.env.INITIAL_TEACHER_USERNAME?.trim();
const subject = process.env.INITIAL_TEACHER_SUBJECT?.trim();
const className = process.env.INITIAL_TEACHER_CLASS?.trim();
const section = process.env.INITIAL_TEACHER_SECTION?.trim();

if (!username || !subject || !className || !section) {
  console.error("Missing teacher configuration in .env");
  process.exit(1);
}

try {
  await connectDB();

  const teacher = await Teacher.findOne({ username });

  if (!teacher) {
    throw new Error(`Teacher '${username}' not found`);
  }

  teacher.subject = subject;
  teacher.className = className;
  teacher.section = section;

  await teacher.save();

  console.log("Teacher account updated successfully.");
  console.log(`Username: ${username}`);
  console.log(`Subject: ${subject}`);
  console.log(`Class: ${className}`);
  console.log(`Section: ${section}`);
} catch (error) {
  console.error(`Teacher update failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
