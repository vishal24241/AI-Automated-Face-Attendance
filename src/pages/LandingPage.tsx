import { useEffect, useState } from "react";
import ThemeToggle from "../components/ThemeToggle";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  BarChart3,
  FileSpreadsheet,
  Fingerprint,
  GraduationCap,
  ScanFace,
  ShieldCheck,
  ClipboardCheck,
  Images,
  MessageCircle,
  Smartphone,
  UsersRound,
} from "lucide-react";
import api from "../utils/api";
import "./LandingPage.css";

type ServiceState = "checking" | "online" | "offline";

const LandingPage = () => {
  const prefersReducedMotion = useReducedMotion();
  const [serviceState, setServiceState] = useState<ServiceState>("checking");

  useEffect(() => {
    let isActive = true;

    const checkServices = async () => {
      try {
        const response = await api.get("/health");
        if (isActive) {
          setServiceState(
            response.data.status === "ok" && response.data.database === "connected"
              ? "online"
              : "offline",
          );
        }
      } catch {
        if (isActive) setServiceState("offline");
      }
    };

    checkServices();
    const intervalId = window.setInterval(checkServices, 15000);

    return () => {
      isActive = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const serviceLabel = {
    checking: "Checking services",
    online: "All systems operational",
    offline: "Service unavailable",
  }[serviceState];

  const features = [
    { icon: ShieldCheck, title: "Secure access", description: "Separate teacher and student portals protected by JWT authentication." },
    { icon: ScanFace, title: "Class-photo recognition", description: "Review face matches from a group photograph before approving attendance." },
    { icon: ClipboardCheck, title: "Manual attendance", description: "Record a class roll call and approve reviewed statuses before saving." },
    { icon: Images, title: "Class-photo attendance", description: "Submit a class photo and review recognized, uncertain, and unknown faces." },
    { icon: BarChart3, title: "Attendance insights", description: "Review attendance history and student statistics in one organized place." },
    { icon: FileSpreadsheet, title: "Excel reports", description: "Choose a date and export attendance records as a spreadsheet." },
    { icon: MessageCircle, title: "Teacher-student messaging", description: "Send and receive messages through the authenticated portals." },
    { icon: CalendarDays, title: "Date-wise history", description: "Browse records by date and keep a detailed attendance history." },
    { icon: Smartphone, title: "Responsive workspace", description: "Use the teacher and student portals on desktop, tablet, or phone." },
  ];

  return (
    <main className="entry-page">
      <div className="fixed top-5 right-5 z-50 rounded-xl bg-white/90 p-1 shadow-lg backdrop-blur">
        <ThemeToggle />
      </div>
      <div className="entry-shell">
        <header className="entry-header">
          <Link className="entry-brand" to="/" aria-label="Face Attendance home">
            <span className="entry-brand-mark"><Fingerprint size={21} /></span>
            <span className="entry-brand-copy">
              <strong>Face Attendance</strong>
              <span>Campus access</span>
            </span>
          </Link>

          <div className={`entry-system-state is-${serviceState}`} role="status" aria-live="polite">
            <span className="entry-status-dot" />
            <Activity size={15} aria-hidden="true" />
            <span>{serviceLabel}</span>
          </div>
        </header>

        <section className="entry-main" aria-labelledby="entry-title">
          <div className="entry-copy">
            <div className="entry-eyebrow">
              <span className="entry-eyebrow-line" />
              FACE-VERIFIED ATTENDANCE
            </div>
            <h1 id="entry-title">Every class,<br /><span>accounted for.</span></h1>
            <p className="entry-description">
              Secure attendance records for students and teachers, all in one place.
            </p>

            <div className="entry-actions">
              <Link className="entry-action entry-action-primary" to="/teacher/login">
                <span className="entry-action-icon"><ShieldCheck size={19} /></span>
                <span className="entry-action-copy">
                  <strong>Teacher access</strong>
                  <small>Manage classes and attendance</small>
                </span>
                <ArrowRight className="entry-action-arrow" size={19} />
              </Link>
              <Link className="entry-action entry-action-secondary" to="/student/login">
                <span className="entry-action-icon"><GraduationCap size={20} /></span>
                <span className="entry-action-copy">
                  <strong>Student access</strong>
                  <small>View records and messages</small>
                </span>
                <ArrowRight className="entry-action-arrow" size={19} />
              </Link>
            </div>

            <div className="entry-privacy-note">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Attendance is available only to authenticated users.</span>
            </div>
          </div>

          <aside className="entry-console" aria-label="Attendance system status">
            <div className="entry-console-heading">
              <div>
                <span className="entry-console-kicker">CAMPUS SYSTEMS</span>
                <h2>Attendance desk</h2>
              </div>
              <span className={`entry-console-indicator is-${serviceState}`} title={serviceLabel}>
                <span className="entry-status-dot" />
              </span>
            </div>

            <div className="entry-photo-review">
              <div className="entry-photo-topline">
                <span><span className="entry-review-dot" /> CLASS PHOTO REVIEW</span>
                <span>TEACHER WORKSPACE</span>
              </div>
              <div className="entry-scan-mark" aria-hidden="true">
                <span className="entry-scan-corner corner-tl" />
                <span className="entry-scan-corner corner-tr" />
                <ScanFace size={76} strokeWidth={1.15} />
                <span className="entry-scan-corner corner-bl" />
                <span className="entry-scan-corner corner-br" />
              </div>
              <p>Teachers review group-photo matches before approving attendance.</p>
            </div>

            <div className="entry-service-list">
              <div className="entry-service-row">
                <span className="entry-service-icon"><Activity size={16} /></span>
                <span className="entry-service-name">Application server</span>
                <strong className={`entry-service-value is-${serviceState}`}>
                  {serviceState === "checking" ? "Checking" : serviceState === "online" ? "Connected" : "Offline"}
                </strong>
              </div>
              <div className="entry-service-row">
                <span className="entry-service-icon entry-service-icon-db"><UsersRound size={16} /></span>
                <span className="entry-service-name">Attendance database</span>
                <strong className={`entry-service-value is-${serviceState}`}>
                  {serviceState === "checking" ? "Checking" : serviceState === "online" ? "Connected" : "Offline"}
                </strong>
              </div>
            </div>
          </aside>
        </section>

        <section className="entry-capabilities" aria-labelledby="capabilities-title">
          <div className="entry-section-heading">
            <div>
              <span className="entry-console-kicker">BUILT FOR THE CLASSROOM</span>
              <h2 id="capabilities-title">Attendance, from recognition to report.</h2>
            </div>
            <p>One connected workflow for class access, attendance capture, and clear records.</p>
          </div>
          <div className="entry-feature-grid">
            {features.map(({ icon: Icon, title, description }, index) => (
              <motion.article
                className="entry-feature-card"
                key={title}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.35, delay: (index % 3) * 0.04 }}
              >
                <span className="entry-feature-icon"><Icon size={19} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{description}</p>
              </motion.article>
            ))}
          </div>
        </section>

        <footer className="entry-footer">
          <span>SMART ATTENDANCE Â· CAMPUS EDITION</span>
          <span>Secure by design <span className="entry-footer-separator">/</span> Built for the classroom</span>
        </footer>
      </div>
    </main>
  );
};

export default LandingPage;









