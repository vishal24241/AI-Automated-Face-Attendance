import React from "react";
import { useAuth } from "../../hooks/useAuth";
import { LogOut, User, ArrowLeft } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
interface DashboardLayoutProps {
  children: React.ReactNode;
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const { user, userRole, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const dashboardPath =
    userRole === "student" ? "/student/dashboard" : "/teacher/dashboard";

  const isDashboard = location.pathname === dashboardPath;

  const handleBack = () => {
    navigate(-1);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            
            <div className="flex items-center">
              <Link
                to={dashboardPath}
                className="text-lg font-semibold text-gray-700 hover:text-blue-600 transition-colors"
              >
                Dashboard
              </Link>
            </div>

            <div className="flex items-center gap-4"><div className="flex items-center">
                <User className="h-8 w-8 text-gray-400" />
                <span className="ml-2 text-gray-700">
                  {user?.name}
                </span>
              </div>

              <button
                onClick={logout}
                className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-gray-700 hover:text-gray-900"
              >
                <LogOut className="h-4 w-4 mr-2" />
                Logout
              </button>

            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        {!isDashboard && (
          <button
            type="button"
            onClick={handleBack}
            className="mb-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-200"
          >
            <ArrowLeft className="h-5 w-5" />
            Back
          </button>
        )}

        {children}
      </main>
    </div>
  );
};

export default DashboardLayout;



