import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { createHash, timingSafeEqual } from 'node:crypto';
import  Student  from '../models/Student.js';
import  Teacher  from '../models/Teacher.js';

const teacherResetAttempts = new Map();
const RESET_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;

const recoveryKeyMatches = (providedKey, configuredKey) => {
  const providedHash = createHash('sha256').update(providedKey).digest();
  const configuredHash = createHash('sha256').update(configuredKey).digest();
  return providedHash.length === configuredHash.length &&
    timingSafeEqual(providedHash, configuredHash);
};

export const resetTeacherPassword = async (req, res) => {
  try {
    const address = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    let attempt = teacherResetAttempts.get(address);
    if (!attempt || now - attempt.startedAt >= RESET_WINDOW_MS) {
      attempt = { startedAt: now, count: 0 };
      teacherResetAttempts.set(address, attempt);
    }
    if (attempt.count >= RESET_MAX_ATTEMPTS) {
      return res.status(429).json({ message: 'Too many reset attempts. Try again in 15 minutes.' });
    }

    const { username, recoveryKey, newPassword } = req.body || {};
    if (typeof username !== 'string' || !username.trim() ||
        typeof recoveryKey !== 'string' || !recoveryKey ||
        typeof newPassword !== 'string' || newPassword.length < 12) {
      attempt.count += 1;
      return res.status(400).json({ message: 'Enter your teacher ID, recovery key, and a password with at least 12 characters.' });
    }

    const configuredKey = process.env.TEACHER_RECOVERY_KEY;
    if (!configuredKey || configuredKey.length < 32) {
      return res.status(503).json({ message: 'Teacher password reset is not configured. Contact the system administrator.' });
    }

    const validKey = recoveryKeyMatches(recoveryKey, configuredKey);
    const teacher = validKey ? await Teacher.findOne({ username: username.trim() }) : null;
    if (!validKey || !teacher) {
      attempt.count += 1;
      return res.status(400).json({ message: 'Reset details could not be verified. Check them and try again.' });
    }

    teacher.password = await bcrypt.hash(newPassword, 12);
    await teacher.save();
    teacherResetAttempts.delete(address);
    return res.json({ message: 'Teacher password reset successfully. You can now sign in with your new password.' });
  } catch (error) {
    console.error('Teacher password reset failed:', error);
    return res.status(500).json({ message: 'Password reset failed. Please try again later.' });
  }
};

export const verifyToken = async (req, res) => {
  try {
    const { token } = req.body;
    
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Check if user still exists
    const Model = decoded.role === 'student' ? Student : Teacher;
    const user = await Model.findById(decoded.id);
    
    if (!user) {
      return res.status(401).json({ message: 'User no longer exists' });
    }

    res.json({
      valid: true,
      user: {
        id: user._id.toString(),
        name: user.name || user.username,
        role: decoded.role,
      },
    });
  } catch (error) {
    res.status(401).json({ message: 'Invalid token' });
  }
};

export const refreshToken = async (req, res) => {
  try {
    const { token } = req.body;
    
    if (!token) {
      return res.status(401).json({ message: 'No token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Generate new token
    const newToken = jwt.sign(
      { id: decoded.id, role: decoded.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({ token: newToken });
  } catch (error) {
    res.status(401).json({ message: 'Invalid token' });
  }
};

export const logout = async (req, res) => {
  // Since we're using JWT, we don't need to do anything server-side
  // The client will remove the token
  res.json({ message: 'Logged out successfully' });
};
