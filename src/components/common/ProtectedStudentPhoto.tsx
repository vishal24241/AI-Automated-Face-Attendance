import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import api from "../../utils/api";

interface Props { studentId?: string; role: "teacher" | "student"; alt: string; className?: string; }

export default function ProtectedStudentPhoto({ studentId, role, alt, className }: Props) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let objectUrl = "";
    let active = true;
    const endpoint = role === "student" ? "/student/photo" : `/teacher/students/${encodeURIComponent(studentId || "")}/photo`;
    if (role === "teacher" && !studentId) return;
    api.get(endpoint, { responseType: "blob" }).then(({ data }) => {
      objectUrl = URL.createObjectURL(data);
      if (active) setUrl(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }).catch(() => { if (active) setUrl(""); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [role, studentId]);
  return url ? <img src={url} alt={alt} className={className} /> : <span className={`inline-flex items-center justify-center bg-gray-100 text-gray-400 ${className || ""}`} aria-label={`${alt} photo unavailable`}><UserRound size={22} /></span>;
}
