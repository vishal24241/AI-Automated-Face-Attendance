import { useQuery } from "@tanstack/react-query";
import { attendanceService } from "../services/attendanceService";
import { AttendanceStats } from "../types/attendance";
import { useAuth } from "./useAuth";

export const useAttendance = () => {
  const { user } = useAuth();
  const {
    data: stats,
    isLoading,
    error,
    refetch,
  } = useQuery<AttendanceStats>({
    queryKey: ["attendance", user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => attendanceService.getStudentAttendance(),
  });

  return {
    stats,
    isLoading,
    error,
    refetch,
  };
};
