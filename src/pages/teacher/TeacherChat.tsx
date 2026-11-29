import { useState, useEffect } from "react";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import StudentCard from "../../components/chat/StudentChatCard";
import ChatSection from "../../components/chat/ChatSection";
import api from "../../utils/api";
import { Student } from "../../types/studentMsg";
import ProtectedStudentPhoto from "../../components/common/ProtectedStudentPhoto";

const TeacherChat = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  useEffect(() => {
    const fetchStudents = async () => {
      try {
        const response = await api.get("/chat/students");
        setStudents(response.data);
      } catch (err) {
        console.error("Failed to load students", err);
      }
    };
    fetchStudents();
    const refresh = window.setInterval(fetchStudents, 15000);
    return () => window.clearInterval(refresh);
  }, []);

  const handleStudentClick = (student: Student) => {
    setSelectedStudent(student);
  };

  useEffect(() => {
    if (selectedStudent) {
      api.post(`/chat/mark-read/${selectedStudent.id}`).then(() => {
        setStudents((current) => current.map((student) => student.id === selectedStudent.id ? { ...student, newMessagesCount: 0 } : student));
      }).catch(() => undefined);
    }
  }, [selectedStudent]);

  return (
    <DashboardLayout>
      <div className="flex h-screen">
        <div className="w-1/3 bg-white rounded-lg shadow p-6 overflow-y-auto h-full">
          <h2 className="text-2xl font-bold mb-6">Students</h2>
          <div className="space-y-4">
            {students
              .sort(
                (a, b) =>
                  new Date(b.recentMessage.timestamp).getTime() -
                  new Date(a.recentMessage.timestamp).getTime()
              )
              .map((student) => (
                <StudentCard
                  key={student.id}
                  student={student}
                  onClick={() => handleStudentClick(student)}
                />
              ))}
          </div>
        </div>
        <div className="w-2/3 bg-white rounded-lg shadow flex flex-col h-full">
          {selectedStudent ? (
            <>
              <div className="flex items-center p-4 border-b">
                <ProtectedStudentPhoto
                  studentId={selectedStudent.id}
                  role="teacher"
                  alt={selectedStudent.name}
                  className="h-12 w-12 rounded-full object-cover"
                />
                <h3 className="ml-4 text-lg font-semibold">
                  {selectedStudent.name}
                </h3>
              </div>
              <ChatSection receiverId={selectedStudent.id} />
            </>
          ) : (
            <div className="flex items-center justify-center h-full">
              <p className="text-gray-500">
                Select a student to start chatting
              </p>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default TeacherChat;

