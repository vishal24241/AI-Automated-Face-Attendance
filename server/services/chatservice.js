import { query } from "../utils/db.js";
import Student from "../models/Student.js";
import Teacher from "../models/Teacher.js";

const mapMessage = (row) => ({
  _id: row.id,
  id: row.id,
  sender: row.sender_id,
  senderModel: row.sender_role === "student" ? "Student" : "Teacher",
  receiver: row.receiver_id,
  receiverModel: row.receiver_role === "student" ? "Student" : "Teacher",
  content: row.content,
  timestamp: row.timestamp,
  read: row.read,
});

export const chatService = {
  async getMessages(senderId, receiverId) {
    const rows = await query(
      "select * from public.chat_messages where (sender_id=$1 and receiver_id=$2) or (sender_id=$2 and receiver_id=$1) order by timestamp",
      [senderId, receiverId]
    );
    return rows.map(mapMessage);
  },
  async createMessage(data) {
    const rows = await query(
      "insert into public.chat_messages(sender_id,sender_role,receiver_id,receiver_role,content,timestamp) values($1,$2,$3,$4,$5,$6) returning *",
      [data.sender, data.senderModel.toLowerCase(), data.receiver, data.receiverModel.toLowerCase(), data.content, data.timestamp]
    );
    return mapMessage(rows[0]);
  },
  async getTeachersWithMessages(studentId) {
    const student = await Student.findById(studentId);
    if (!student) return [];
    const rows = await Promise.all(student.teachers.map(async (teacherId) => {
      const teacher = await Teacher.findById(teacherId);
      if (!teacher) return null;
      const stats = await query(
        "select (select row_to_json(m) from (select id as \"_id\",content,timestamp,sender_id as sender,receiver_id as receiver from public.chat_messages where (sender_id=$1 and receiver_id=$2) or (sender_id=$2 and receiver_id=$1) order by timestamp desc limit 1) m) as recent, count(*) filter(where receiver_id=$2 and sender_id=$1 and read=false)::int as unread from public.chat_messages where (sender_id=$1 and receiver_id=$2) or (sender_id=$2 and receiver_id=$1)",
        [teacherId, studentId]
      );
      return { id: teacher.id, name: teacher.username, recentMessage: stats[0].recent || { content: "", timestamp: new Date() }, newMessagesCount: stats[0].unread };
    }));
    return rows.filter(Boolean);
  },
  async getStudentsWithMessages(teacherId) {
    const students = await Student.getRoster(teacherId);
    const rows = await Promise.all(students.map(async (student) => {
      const stats = await query(
        "select (select row_to_json(m) from (select id as \"_id\",content,timestamp,sender_id as sender,receiver_id as receiver from public.chat_messages where (sender_id=$1 and receiver_id=$2) or (sender_id=$2 and receiver_id=$1) order by timestamp desc limit 1) m) as recent, count(*) filter(where receiver_id=$1 and sender_id=$2 and read=false)::int as unread from public.chat_messages where (sender_id=$1 and receiver_id=$2) or (sender_id=$2 and receiver_id=$1)",
        [teacherId, student.id]
      );
      return { id: student.id, name: student.username, photo: student.photo, recentMessage: stats[0].recent || { content: "", timestamp: new Date() }, newMessagesCount: stats[0].unread };
    }));
    return rows;
  },
  async markMessagesAsRead(senderId, receiverId) {
    await query("update public.chat_messages set read=true where sender_id=$1 and receiver_id=$2 and read=false", [senderId, receiverId]);
  },
};
