import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Teacher from "../models/Teacher.js";
import { connectDB, disconnectDB } from "../utils/db.js";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, "../..");

dotenv.config({ path: path.join(projectRoot, ".env") });

const username = process.env.INITIAL_TEACHER_USERNAME?.trim();
const password = process.env.INITIAL_TEACHER_PASSWORD;
const subject = process.env.INITIAL_TEACHER_SUBJECT?.trim();
const className = process.env.INITIAL_TEACHER_CLASS?.trim();
const section = process.env.INITIAL_TEACHER_SECTION?.trim();

const requiredValues = {
  INITIAL_TEACHER_USERNAME: username,
  INITIAL_TEACHER_PASSWORD: password,
  INITIAL_TEACHER_SUBJECT: subject,
  INITIAL_TEACHER_CLASS: className,
  INITIAL_TEACHER_SECTION: section,
};

const missingValues = Object.entries(requiredValues)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missingValues.length > 0) {
  console.error(
    `Missing required environment values: ${missingValues.join(", ")}`
  );
  process.exit(1);
}

if (password.length < 12) {
  console.error(
    "INITIAL_TEACHER_PASSWORD must be at least 12 characters long"
  );
  process.exit(1);
}

try {
  await connectDB();

  if (await Teacher.exists({ username })) {
    throw new Error("A teacher with this username already exists");
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  await Teacher.create({
    username,
    password: hashedPassword,
    subject,
    className,
    section,
  });

  console.log("Teacher account created successfully.");
  console.log(`Subject: ${subject}`);
  console.log(`Class: ${className}`);
  console.log(`Section: ${section}`);
} catch (error) {
  console.error(`Teacher setup failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
