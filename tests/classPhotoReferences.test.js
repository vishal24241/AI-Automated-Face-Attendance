import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { normalizeFaceReferencePhotos } from "../server/utils/faceReferences.js";
import { loadConsentScopedPhotoPaths } from "../server/services/classPhotoReferences.js";

test("normalizes JSONB string arrays and object paths to camelCase API values", () => {
  assert.deepEqual(normalizeFaceReferencePhotos(JSON.stringify([
    "/uploads/a.jpg", { path: "/uploads/b.png" }, { url: "/uploads/a.jpg" }, null,
  ])), ["/uploads/a.jpg", "/uploads/b.png"]);
  assert.deepEqual(normalizeFaceReferencePhotos([]), []);
  assert.deepEqual(normalizeFaceReferencePhotos("not-json-but-a-legacy-path.jpg"), ["not-json-but-a-legacy-path.jpg"]);
});

test("loads multiple JSONB references and includes the consented registration photo", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "face-reference-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const uploads = path.join(root, "uploads");
  await mkdir(uploads);
  for (const name of ["old-profile.jpg", "new-1.jpg", "new-2.jpg"]) await writeFile(path.join(uploads, name), "image fixture");

  const loaded = await loadConsentScopedPhotoPaths({
    faceRecognitionConsent: true,
    photo: "/uploads/old-profile.jpg",
    faceReferencePhotos: ["/uploads/new-1.jpg", "/uploads/new-2.jpg"],
  }, uploads);
  assert.deepEqual(loaded.photoPaths, [path.join(uploads, "new-1.jpg"), path.join(uploads, "new-2.jpg"), path.join(uploads, "old-profile.jpg")]);
  assert.equal(loaded.missingCount, 0);
});

test("uses legacy photo for empty or unusable JSONB arrays and never reads without consent", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "face-reference-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const uploads = path.join(root, "uploads");
  await mkdir(uploads);
  const legacy = path.join(uploads, "profile.jpg");
  await writeFile(legacy, "image fixture");

  assert.deepEqual(await loadConsentScopedPhotoPaths({
    faceRecognitionConsent: true, photo: "/uploads/profile.jpg", faceReferencePhotos: [],
  }, uploads), { photoPaths: [legacy], missingCount: 0 });
  assert.deepEqual(await loadConsentScopedPhotoPaths({
    faceRecognitionConsent: true, photo: "/uploads/profile.jpg", faceReferencePhotos: ["../../outside.jpg"],
  }, uploads), { photoPaths: [legacy], missingCount: 1 });
  assert.deepEqual(await loadConsentScopedPhotoPaths({
    faceRecognitionConsent: false, photo: "/uploads/profile.jpg", faceReferencePhotos: ["/uploads/profile.jpg"],
  }, uploads), { photoPaths: [], missingCount: 0 });
});
