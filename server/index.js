import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { createServer } from "http";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectDB, query } from "./utils/db.js";
import { scheduleAttendanceReports } from "./cron/attendanceReport.js";
import { attachSocketIO } from "./middleware/socketMiddleware.js";
import authRoutes from "./routes/auth.routes.js";
import studentRoutes from "./routes/student.routes.js";
import teacherRoutes from "./routes/teacher.routes.js";
import chatRoutes from "./routes/chat.routes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import Teacher from "./models/Teacher.js";

const SERVER_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SERVER_DIRECTORY, "..");
dotenv.config({ path: path.join(PROJECT_ROOT, ".env") });

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Middleware
app.use(cors());
app.use(express.json());
// Uploads and generated reports contain student personal data. Serve them only
// through authenticated, ownership-checked API routes.

app.get("/api/health", async (_req, res) => {
  try {
    await query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch {
    res.status(503).json({ status: "degraded", database: "disconnected" });
  }
});

// Attach Socket.IO to request object - IMPORTANT: This must come before routes
app.use(attachSocketIO(io));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/teacher", teacherRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/attendance", attendanceRoutes);

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("Authentication required"));

  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    if (!user.id || !["teacher", "student"].includes(user.role)) {
      return next(new Error("Invalid authentication token"));
    }
    socket.data.userId = user.id.toString();
    socket.data.role = user.role;
    next();
  } catch {
    next(new Error("Invalid authentication token"));
  }
});

// Authenticated Socket.IO connections
io.on("connection", (socket) => {
  socket.join(socket.data.userId);
  console.log(`Authenticated user connected: ${socket.data.userId}`);

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 3000;

const ensureInitialTeacher = async () => {
  const username = process.env.INITIAL_TEACHER_USERNAME?.trim();
  const password = process.env.INITIAL_TEACHER_PASSWORD;

  if (!username || !password) {
    console.log("Initial teacher bootstrap skipped; use npm run create:teacher to create an account.");
    return;
  }

  if (password.length < 12) {
    throw new Error("INITIAL_TEACHER_PASSWORD must contain at least 12 characters");
  }

  const subject =
    process.env.INITIAL_TEACHER_SUBJECT?.trim() || "Artificial Intelligence";

  const className =
    process.env.INITIAL_TEACHER_CLASS?.trim() || "MCA";

  const section =
    process.env.INITIAL_TEACHER_SECTION?.trim() || "A";

  const existingTeacher = await Teacher.findOne({ username });

  if (existingTeacher) {
    if (!existingTeacher.subject || !existingTeacher.className || !existingTeacher.section) {
      existingTeacher.subject ||= subject;
      existingTeacher.className ||= className;
      existingTeacher.section ||= section;
      await existingTeacher.save();
      console.log(`Initial teacher account updated for ${username}`);
    }
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  await Teacher.create({
    username,
    password: hashedPassword,
    subject,
    className,
    section,
  });

  console.log(`Initial teacher account created for ${username}`);
  console.log(`Subject: ${subject}`);
  console.log(`Class: ${className}`);
  console.log(`Section: ${section}`);
};

const startServer = async () => {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET must be set in the project .env file");
    }
    await connectDB();
    await ensureInitialTeacher();
    scheduleAttendanceReports();
    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error('Server startup failed:', error.message);
    process.exit(1);
  }
};

startServer();

export { io };

