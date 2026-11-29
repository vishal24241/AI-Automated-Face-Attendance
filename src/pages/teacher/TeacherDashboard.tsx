import { useState } from "react";
import { UserPlus, Download, MessageCircle, Users, Images, FileSpreadsheet, School, ClipboardCheck } from "lucide-react";
import DashboardLayout from "../../components/layouts/DashboardLayout";
import { DashboardCard } from "../../components/dashboard";
import { reportService } from "../../services/report/reportService";
import { handleApiError } from "../../utils/errorHandling";
import DateRangeModal from "../../components/attendance/DateRangeModal";

const TeacherDashboard = () => {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handleDownloadReport = async (date: string) => {
    try {
      await reportService.downloadAttendanceReport(date);
    } catch (error) {
      handleApiError(error);
    }
  };

  return (
    <DashboardLayout>
      <div className="p-6">
        <h2 className="text-2xl font-bold mb-6">Dashboard</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <DashboardCard
            icon={UserPlus}
            title="Add New Student"
            description="Register a new student"
            to="/teacher/add-student"
          />

          <DashboardCard
            icon={Users}
            title="View Students"
            description="Manage your students"
            to="/teacher/students"
          />

          <DashboardCard
            icon={ClipboardCheck}
            title="Mark Attendance"
            description="Review and approve manual class attendance"
            to="/teacher/mark-attendance"
          />

          <DashboardCard icon={Images} title="Class Photo Attendance" description="Review attendance from a group photograph" to="/teacher/class-photo-attendance" />

          <DashboardCard icon={FileSpreadsheet} title="Attendance Reports" description="Daily, monthly, subject and class reports" to="/teacher/reports" />

          <DashboardCard icon={School} title="Academic Management" description="Manage class groups, sections and subjects" to="/teacher/academic-management" />

          <DashboardCard
            icon={Download}
            title="Download Report"
            description="Get attendance report"
            onClick={() => setIsModalOpen(true)}
          />
          <DateRangeModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            onDownload={handleDownloadReport}
          />

          <DashboardCard
            icon={MessageCircle}
            title="Chat with Students"
            description="Communicate with your students"
            to="/teacher/chat"
          />
        </div>
      </div>
    </DashboardLayout>
  );
};

export default TeacherDashboard;
