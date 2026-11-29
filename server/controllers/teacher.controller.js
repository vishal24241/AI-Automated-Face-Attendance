import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import Teacher from "../models/Teacher.js";
import Student from "../models/Student.js";
import { normalizeFaceReferencePhotos } from "../utils/faceReferences.js";
import { generateAttendanceReport } from "../services/excelService.js";

export const login = async (req, res) => {
  try {
    const { username, password } = req.body;
    const teacher = await Teacher.findOne({ username });

    if (!teacher || !(await bcrypt.compare(password, teacher.password))) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: teacher._id, role: "teacher" },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({ token, user: { id: teacher._id, name: teacher.username } });
  } catch (error) {
    res.status(500).json({ message: "Server error" });
  }
};

export const addStudent = async (req, res) => {
  try {
    const {
      name,
      class: className,
      section,
      registerNo,
      username,
      password,
    } = req.body;
    const photo = req.file ? `/uploads/${req.file.filename}` : null;
    const referencePhotos = (req.referenceFiles || []).map((file) => `/uploads/${file.filename}`);
    const hasConsent = req.body.faceRecognitionConsent === "true";

    if (referencePhotos.length && !hasConsent) {
      return res.status(400).json({ message: "Record face-recognition consent before adding reference photos" });
    }

    if (!photo) {
      return res.status(400).json({ message: "Student photo is required" });
    }

    // Check if student with the given register number already exists
    let student = await Student.findOne({ registerNo });

    if (student) {
      // Ensure student.teachers is defined
      if (!student.teachers) {
        student.teachers = [];
      }

      // Student already exists, add teacher reference if not already present
      const wasAssignedToTeacher = student.teachers.includes(req.user.id);
      const consentChanged = req.body.faceRecognitionConsent === "true" && !student.faceRecognitionConsent;
      if (!wasAssignedToTeacher) {
        student.teachers.push(req.user.id);
        await student.save();
      }
      if (consentChanged) {
        student.faceRecognitionConsent = true;
        await student.save();
      }
      if (referencePhotos.length) {
        student.faceReferencePhotos = [...normalizeFaceReferencePhotos(student.faceReferencePhotos), ...referencePhotos];
        await student.save();
      }

      // Add student to teacher's students array if not already present
      await Teacher.findByIdAndUpdate(req.user.id, {
        $addToSet: { students: student._id },
      });
      return res.status(200).json({
        message: "Student already exists, added to your students list",
        student: {
          id: student._id,
          name: student.name,
          registerNo: student.registerNo,
          photo: student.photo,
          class: student.class,
          section: student.section,
        },
        exists: true,
      });
    }

    // Check if username already exists
    const existingStudent = await Student.findOne({ username });

    if (existingStudent) {
      return res.status(400).json({
        message: "Username already exists",
      });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create new student
    student = await Student.create({
      name,
      class: className,
      section,
      registerNo,
      username,
      password: hashedPassword,
      photo,
      faceRecognitionConsent: hasConsent,
      faceReferencePhotos: referencePhotos,
      teachers: [req.user.id],
    });
    res.status(201).json({
      message: "Student added successfully",
      student: {
        id: student._id,
        name: student.name,
        registerNo: student.registerNo,
        photo: student.photo,
        class: student.class,
        section: student.section,
      },
      exists: false,
    });
  } catch (error) {
    console.error("Error adding student:", error);
    res.status(500).json({ message: "Failed to add student" });
  }
};

export const downloadAttendanceReport = async (req, res) => {
  try {
    const teacherId = req.user.id;
    const { date } = req.query;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime()) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
      return res.status(400).json({ message: "A valid report date is required" });
    }
    // Get all students for this teacher
    // Get attendance records for these students
    const attendanceRecords = await Student.getAttendanceReport(teacherId, date);

    // Generate Excel file
    const filePath = await generateAttendanceReport(
      attendanceRecords,
      teacherId
    );

    // Send file
    res.set({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    res.download(filePath);
  } catch (error) {
    console.error("Error generating report:", error);
    res.status(500).json({ message: "Failed to generate attendance report" });
  }
};

export const getStudentById = async (req, res) => {
  try {
    const student = await Student.findOne({
      _id: req.params.id,
      teachers: req.user.id,
    });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }
    const safeStudent = { ...student };
    delete safeStudent.password;
    delete safeStudent.faceReferencePhotos;
    res.json(safeStudent);
  } catch (error) {
    res.status(500).json({ message: "Error fetching student" });
  }
};

export const updateStudent = async (req, res) => {
  try {
    const {
      name,
      class: className,
      section,
      registerNo,
      username,
      photo,
    } = req.body;

    const filter = { _id: req.params.id, teachers: req.user.id };
    const existingStudent = await Student.findOne(filter);
    if (!existingStudent) return res.status(404).json({ message: "Student not found" });
    const addedReferencePhotos = (req.referenceFiles || []).map((file) => `/uploads/${file.filename}`);
    const hasConsent = req.body.faceRecognitionConsent === "true";
    if (addedReferencePhotos.length && !hasConsent) {
      return res.status(400).json({ message: "Record face-recognition consent before adding reference photos" });
    }
    const student = await Student.findOneAndUpdate(
      filter,
      {
        name,
        class: className,
        section,
        registerNo,
        username,
        photo: req.file ? `/uploads/${req.file.filename}` : existingStudent.photo,
        faceRecognitionConsent: hasConsent,
        faceReferencePhotos: [...normalizeFaceReferencePhotos(existingStudent.faceReferencePhotos), ...addedReferencePhotos],
      },
      { new: true }
    );

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const safeStudent = { ...student };
    delete safeStudent.password;
    delete safeStudent.faceReferencePhotos;
    res.json(safeStudent);
  } catch (error) {
    res.status(500).json({ message: "Error updating student" });
  }
};

export const deleteStudent = async (req, res) => {
  try {
    const student = await Student.findOneAndDelete({
      _id: req.params.id,
      teachers: req.user.id,
    });
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    res.json({ message: "Student deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Error deleting student" });
  }
};
