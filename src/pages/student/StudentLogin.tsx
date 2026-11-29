import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Fingerprint,
  GraduationCap,
  KeyRound,
  LockKeyhole,
  MessageCircle,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { motion, useReducedMotion } from "framer-motion";
import CredentialHelp from "../../components/auth/CredentialHelp";
import "./StudentLogin.css";

const StudentLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const reduceMotion = useReducedMotion();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError("");
    setIsSubmitting(true);

    try {
      await login({ username: username.trim(), password }, "student");
      const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
      navigate(from?.startsWith("/student/") ? from : "/student/dashboard", { replace: true });
    } catch {
      setError("We couldn’t sign you in. Check your username and password, then try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="student-login-page">
      <div className="student-login-shell">
        <header className="student-login-header">
          <Link className="student-login-brand" to="/" aria-label="Face Attendance home">
            <span className="student-login-brand-mark"><Fingerprint size={21} /></span>
            <span><strong>Face Attendance</strong><small>Campus access</small></span>
          </Link>
          <Link className="student-login-back" to="/"><ArrowLeft size={16} /> Back to home</Link>
        </header>

        <section className="student-login-content" aria-labelledby="student-login-title">
          <div className="student-login-intro">
            <span className="student-login-eyebrow"><GraduationCap size={15} /> STUDENT PORTAL</span>
            <h1 id="student-login-title">Your campus,<br /><span>all in one place.</span></h1>
            <p>Sign in to keep up with your attendance, class updates, and messages from your teacher.</p>
            <div className="student-login-benefits">
              <div><span><BarChart3 size={18} /></span><p><strong>Know where you stand</strong><small>Review your attendance history and statistics.</small></p></div>
              <div><span><MessageCircle size={18} /></span><p><strong>Stay connected</strong><small>Continue conversations with your teacher.</small></p></div>
            </div>
            <div className="student-login-secure"><ShieldCheck size={17} /><span>Your account and attendance records are protected.</span></div>
          </div>

          <motion.div
            className="student-login-card"
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08, ease: "easeOut" }}
          >
            <div className="student-login-card-icon"><UserRound size={22} /></div>
            <div className="student-login-card-heading">
              <span>WELCOME BACK</span>
              <h2>Student sign in</h2>
              <p>Use the account details provided by your teacher.</p>
            </div>

            <form className="student-login-form" onSubmit={handleSubmit}>
              <label htmlFor="student-username">Student ID / Username</label>
              <div className="student-login-input-wrap">
                <UserRound size={18} aria-hidden="true" />
                <input
                  id="student-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                />
              </div>

              <div className="student-login-password-label">
                <label htmlFor="student-password">Password</label>
                <CredentialHelp role="student" />
              </div>
              <div className="student-login-input-wrap">
                <KeyRound size={18} aria-hidden="true" />
                <input
                  id="student-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  className="student-login-password-toggle"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {error && <p className="student-login-error" role="alert"><LockKeyhole size={16} />{error}</p>}
              <button className="student-login-submit" type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Signing in…" : "Sign in to your account"}
                {!isSubmitting && <ArrowRight size={18} />}
              </button>
            </form>

            <div className="student-login-card-footer"><LockKeyhole size={14} /> Secure sign in for enrolled students</div>
          </motion.div>
        </section>

        <footer className="student-login-footer">
          <span>Need an account? Ask your teacher to add you to the class.</span>
          <Link to="/teacher/login">Teacher sign in <ArrowRight size={14} /></Link>
        </footer>
      </div>
    </main>
  );
};

export default StudentLogin;


