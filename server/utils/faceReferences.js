/** Normalize legacy and JSONB student reference-photo values to safe strings. */
export function normalizeFaceReferencePhotos(value) {
  let entries = value;
  if (typeof entries === "string") {
    try { entries = JSON.parse(entries); } catch { entries = [entries]; }
  }
  if (!Array.isArray(entries)) entries = entries == null ? [] : [entries];

  const paths = entries.map((entry) => {
    if (typeof entry === "string") return entry.trim();
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "";
    const candidate = entry.path ?? entry.url ?? entry.photo;
    return typeof candidate === "string" ? candidate.trim() : "";
  }).filter(Boolean);
  return [...new Set(paths)];
}
