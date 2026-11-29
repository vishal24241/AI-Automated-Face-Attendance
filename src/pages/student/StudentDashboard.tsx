import { useEffect, useState } from 'react';
import { BarChart3, MessageCircle, UserRound } from 'lucide-react';
import DashboardLayout from '../../components/layouts/DashboardLayout';
import { DashboardCard } from '../../components/dashboard';
import api from '../../utils/api';
import ProtectedStudentPhoto from '../../components/common/ProtectedStudentPhoto';

const StudentDashboard = () => {
  const [profile, setProfile] = useState<{name: string; photo: string; photoVersion: number} | null>(null);

  useEffect(() => {
    let active = true;
    api.get('/student/profile').then(({data}) => {
      if (active) setProfile({...data, photoVersion: Date.now()});
    }).catch(() => {
      if (active) setProfile(null);
    });
    return () => { active = false; };
  }, []);


  return (
    <DashboardLayout>
      <div className="p-6">
        <div className="mb-6 flex items-center gap-4 rounded-xl bg-white p-5 shadow-sm">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-indigo-100 text-indigo-700">
            {profile
              ? <ProtectedStudentPhoto role="student" alt={`${profile.name || 'Student'} profile`} className="h-full w-full rounded-full object-cover" />
              : <UserRound size={30} aria-hidden="true" />}
          </div>
          <div>
            <h2 className="text-2xl font-bold">{profile?.name || 'Student Dashboard'}</h2>
            <p className="text-sm text-gray-500">Student profile</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <DashboardCard
            icon={BarChart3}
            title="View Statistics"
            description="Check your attendance records"
            to="/student/statistics"
          />
          
          <DashboardCard
            icon={MessageCircle}
            title="Chat with Teacher"
            description="Communicate with your teacher"
            to="/student/chat"
          />
        </div>
      </div>
    </DashboardLayout>
  );
};

export default StudentDashboard;
