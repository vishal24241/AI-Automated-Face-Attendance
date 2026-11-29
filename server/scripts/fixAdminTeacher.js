import Teacher from "../models/Teacher.js";
import { connectDB, disconnectDB } from "../utils/db.js";

try {
  await connectDB();

  const teacher = await Teacher.findOne({ username: "admin" });

  if (!teacher) {
    throw new Error("Admin teacher not found");
  }

  teacher.subject = teacher.subject || "Artificial Intelligence";
  teacher.className = "MCA";
  teacher.section = "A";

  await teacher.save();

  console.log("Admin teacher updated successfully.");
  console.log("Subject:", teacher.subject);
  console.log("Class:", teacher.className);
  console.log("Section:", teacher.section);
} catch (error) {
  console.error("Update failed:", error.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
