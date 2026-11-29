import fs from "node:fs/promises";
import path from "node:path";
import { normalizeFaceReferencePhotos } from "../utils/faceReferences.js";

export function resolveUploadPhotoPath(value, uploadsDirectory) {
  if (typeof value !== "string" || !value.trim() || ["{}", "null", "undefined"].includes(value.trim().toLowerCase())) return null;
  const normalized = value.trim().replace(/\\/g, "/");
  const marker = normalized.lastIndexOf("/uploads/");
  let relative = marker >= 0
    ? normalized.slice(marker + "/uploads/".length)
    : normalized.startsWith("uploads/")
      ? normalized.slice("uploads/".length)
      : !normalized.includes("/")
        ? normalized
        : "";
  if (!relative || relative.includes("/") || relative === "." || relative === "..") return null;
  const resolved = path.resolve(uploadsDirectory, relative);
  const fromUploads = path.relative(uploadsDirectory, resolved);
  if (!fromUploads || fromUploads.startsWith("..") || path.isAbsolute(fromUploads)) return null;
  return resolved;
}

export async function resolveExistingUploadPhotoPath(value, uploadsDirectory) {
  const candidate = resolveUploadPhotoPath(value, uploadsDirectory);
  if (!candidate) return null;
  try {
    const [root, resolved] = await Promise.all([fs.realpath(uploadsDirectory), fs.realpath(candidate)]);
    const relative = path.relative(root, resolved);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return null;
    return (await fs.stat(resolved)).isFile() ? resolved : null;
  } catch { return null; }
}

/** Read only consented photo paths. Explicit JSONB references take precedence;
 * the legacy profile photo is used when no explicit reference file is usable. */
export async function loadConsentScopedPhotoPaths(student, uploadsDirectory) {
  if (student?.faceRecognitionConsent !== true) return { photoPaths: [], missingCount: 0 };

  const explicitValues = normalizeFaceReferencePhotos(student.faceReferencePhotos);
  const explicit = explicitValues.map((value) => resolveUploadPhotoPath(value, uploadsDirectory));
  const invalidPathCount = explicit.filter((value) => !value).length;
  const primary = resolveUploadPhotoPath(student.photo, uploadsDirectory);
  const checkFiles = async (candidates) => {
    const valid = [];
    const seen = new Set();
    let missingCount = 0;
    for (const candidate of new Set(candidates.filter(Boolean))) {
      const safePath = await resolveExistingUploadPhotoPath(candidate, uploadsDirectory);
      if (!safePath) missingCount += 1;
      else if (!seen.has(safePath)) { valid.push(safePath); seen.add(safePath); }
    }
    return { photoPaths: valid, missingCount };
  };
  // Keep the registered profile photo as an additional consent-scoped reference.
  // A stale JSONB path that exists but contains no usable face must not prevent
  // trying the student's current registration photo.
  const allReferences = await checkFiles([...explicit, primary]);
  return { ...allReferences, missingCount: allReferences.missingCount + invalidPathCount };
}
