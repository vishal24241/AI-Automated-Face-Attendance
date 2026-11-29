import cron from "node-cron";
import { deliverDailyAttendanceReports } from "../services/attendanceEmailService.js";

// Reports use approved attendance snapshots only and are sent at 19:00 IST.
export const scheduleAttendanceReports = () => cron.schedule("0 19 * * *", async () => {
  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  try {
    const results = await deliverDailyAttendanceReports(date);
    const counts = results.reduce((summary, item) => ({ ...summary, [item.status]: (summary[item.status] || 0) + 1 }), {});
    console.info("Daily attendance email run completed", { date, ...counts });
  } catch (error) {
    console.error("Daily attendance email run failed:", error instanceof Error ? error.message : error);
  }
}, { timezone: "Asia/Kolkata" });
