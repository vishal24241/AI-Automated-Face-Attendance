export interface AttendanceRecord {
  subject: string;
  present: number;
  total: number;
  percentage?: number;
}

export interface AttendanceStats {
  records: AttendanceRecord[];
  totalPresent: number;
  totalClasses: number;
  overallPercentage: number;
  history?: AttendanceHistoryRecord[];
}

export interface AttendanceHistoryRecord {
  date: string;
  subject: string;
  present: boolean;
}
