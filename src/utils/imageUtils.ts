const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

const getBackendOrigin = () => {
  try {
    return new URL(API_BASE_URL, typeof window === "undefined" ? "http://localhost" : window.location.origin).origin;
  } catch {
    return "";
  }
};

/** Resolve app upload paths against Express, not the Vite/client origin. */
export const getImageUrl = (imagePath?: string | null): string => {
  if (typeof imagePath !== "string") return "";
  const value = imagePath.trim();
  if (!value || value === "{}" || value === "null" || value === "undefined") return "";

  // Signed URLs and data/blob previews are already complete URLs.
  if (/^(https?:|data:image\/|blob:)/i.test(value)) return value;

  const normalizedPath = value.replace(/\\/g, "/");
  const uploadsIndex = normalizedPath.lastIndexOf("/uploads/");
  const uploadPath = uploadsIndex >= 0
    ? normalizedPath.slice(uploadsIndex)
    : normalizedPath.startsWith("uploads/")
      ? `/${normalizedPath}`
      : "";

  if (!uploadPath || uploadPath.includes("/../")) return "";
  return `${getBackendOrigin()}${uploadPath}`;
};
