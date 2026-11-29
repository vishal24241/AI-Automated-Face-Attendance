"""Ephemeral group-photo recognition using the project's dlib embeddings.

Images and embeddings are processed in memory and are never persisted here.
"""
import base64
import json
import os
import sys
from pathlib import Path

import cv2
import face_recognition
import numpy as np


def _thresholds():
    calibration_path = os.environ.get("CLASS_PHOTO_CALIBRATION_FILE")
    calibration = {}
    if calibration_path:
        with open(calibration_path, "r", encoding="utf-8") as calibration_file:
            calibration = json.load(calibration_file)
    match = float(calibration.get("matchThreshold", os.environ.get("CLASS_PHOTO_MATCH_THRESHOLD", "0.42")))
    review = float(calibration.get("reviewThreshold", os.environ.get("CLASS_PHOTO_REVIEW_THRESHOLD", "0.52")))
    margin = float(calibration.get("ambiguityMargin", os.environ.get("CLASS_PHOTO_AMBIGUITY_MARGIN", "0.06")))
    if not (0 < match < review < 1) or margin < 0:
        raise ValueError("Require 0 < match threshold < review threshold < 1 and nonnegative ambiguity margin")
    return match, review, margin


def _load(path, upsample=None):
    image = face_recognition.load_image_file(str(path))
    if upsample is None:
        upsample = int(os.environ.get("CLASS_PHOTO_DETECTION_UPSAMPLE", "2"))
    if not 0 <= upsample <= 4:
        raise ValueError("CLASS_PHOTO_DETECTION_UPSAMPLE must be between 0 and 4")
    locations = face_recognition.face_locations(image, number_of_times_to_upsample=upsample, model="hog")
    return image, locations


def _quality_issue_category(issue):
    text = (issue or "").lower()
    if "small" in text:
        return "too_small"
    if "blurry" in text:
        return "blurry"
    if "lighting" in text or "washed" in text or "dark" in text:
        return "lighting"
    if "angle" in text or "pose" in text or "covered" in text:
        return "pose_or_occlusion"
    return "other"


def _quality(image, location):
    top, right, bottom, left = location
    crop = image[max(0, top):min(image.shape[0], bottom), max(0, left):min(image.shape[1], right)]
    height, width = crop.shape[:2]
    if min(height, width) < int(os.environ.get("CLASS_PHOTO_MIN_FACE_PIXELS", "40")):
        return crop, "face too small for reliable matching"
    landmarks = face_recognition.face_landmarks(image, [location])
    if not landmarks or not all(part in landmarks[0] for part in ("left_eye", "right_eye", "nose_bridge", "nose_tip", "top_lip")):
        return crop, "face is partially covered or too angled for reliable matching"
    points = landmarks[0]
    left_eye = np.mean(points["left_eye"], axis=0)
    right_eye = np.mean(points["right_eye"], axis=0)
    eye_span = float(np.linalg.norm(right_eye - left_eye))
    if eye_span <= 0:
        return crop, "face pose could not be assessed"
    roll = abs(float(np.degrees(np.arctan2(right_eye[1] - left_eye[1], right_eye[0] - left_eye[0]))))
    nose = np.mean(points["nose_tip"], axis=0)
    yaw_ratio = abs(float(nose[0] - (left_eye[0] + right_eye[0]) / 2)) / eye_span
    if roll > float(os.environ.get("CLASS_PHOTO_MAX_ROLL_DEGREES", "20")) or yaw_ratio > float(os.environ.get("CLASS_PHOTO_MAX_YAW_RATIO", "0.42")):
        return crop, "face angle is outside the reliable pose range"
    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY)
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if sharpness < float(os.environ.get("CLASS_PHOTO_MIN_SHARPNESS", "12")):
        return crop, "face is too blurry"
    brightness = float(gray.mean())
    contrast = float(gray.std())
    if brightness < float(os.environ.get("CLASS_PHOTO_MIN_BRIGHTNESS", "35")) or brightness > float(os.environ.get("CLASS_PHOTO_MAX_BRIGHTNESS", "225")) or contrast < float(os.environ.get("CLASS_PHOTO_MIN_CONTRAST", "10")):
        return crop, "face lighting is too dark or washed out"
    return crop, None


def embedding_distance(query_embedding, reference_embeddings):
    """Euclidean dlib distance; average the two closest refs to limit min bias."""
    if not reference_embeddings:
        raise ValueError("At least one reference embedding is required")
    distances = sorted(float(np.linalg.norm(query_embedding - reference)) for reference in reference_embeddings)
    nearest = distances[:min(2, len(distances))]
    return float(np.sqrt(np.mean(np.square(nearest))))


def _thumbnail(crop):
    ok, buffer = cv2.imencode(".jpg", cv2.cvtColor(crop, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 78])
    return "data:image/jpeg;base64," + base64.b64encode(buffer).decode("ascii") if ok else None


def main():
    request = json.load(sys.stdin)
    match_threshold, review_threshold, ambiguity_margin = _thresholds()
    group_path = Path(request["photoPath"])
    image, locations = _load(group_path)

    # Reject references that are ambiguous or poor quality rather than silently
    # selecting whichever face face_recognition happened to return first.
    known = []
    reference_issues = {"missing": 0, "unreadable": 0, "no_face": 0, "multiple_faces": 0, "low_quality": 0}
    for student in request["students"]:
        if student.get("consent") is not True:
            continue
        paths = student.get("photoPaths") or [student.get("photoPath")]
        student_embeddings = []
        skipped = {"missing": max(0, int(student.get("missingPhotoCount", 0) or 0)), "unreadable": 0, "no_face": 0, "multiple_faces": 0, "low_quality": 0, "qualityIssues": {}, "no_embedding": 0}
        reference_issues["missing"] += skipped["missing"]
        for raw_path in filter(None, paths):
            photo_path = Path(raw_path)
            if not photo_path.is_file():
                reference_issues["missing"] += 1
                skipped["missing"] += 1
                continue
            try:
                ref_image, ref_locations = _load(photo_path, upsample=1)
                if len(ref_locations) != 1:
                    issue = "multiple_faces" if ref_locations else "no_face"
                    reference_issues[issue] += 1
                    skipped[issue] += 1
                    continue
                _, issue = _quality(ref_image, ref_locations[0])
                if issue:
                    reference_issues["low_quality"] += 1
                    skipped["low_quality"] += 1
                    issue_key = _quality_issue_category(issue)
                    skipped["qualityIssues"][issue_key] = skipped["qualityIssues"].get(issue_key, 0) + 1
                    continue
                embeddings = face_recognition.face_encodings(ref_image, ref_locations, num_jitters=2)
                if embeddings:
                    student_embeddings.append(embeddings[0])
                else:
                    reference_issues["no_face"] += 1
                    skipped["no_embedding"] += 1
            except Exception:
                reference_issues["unreadable"] += 1
                skipped["unreadable"] += 1
        print("REFERENCE_DIAGNOSTIC " + json.dumps({"studentId": str(student.get("id", "")), "referencePhotos": max(len(list(filter(None, paths))), int(student.get("referencePhotoCount", 0) or 0)), "usableEncodings": len(student_embeddings), "skipped": skipped}), file=sys.stderr, flush=True)
        if student_embeddings:
            known.append((student, student_embeddings))
    if not known:
        summary = ", ".join(f"{count} {kind.replace('_', ' ')}" for kind, count in reference_issues.items() if count)
        raise RuntimeError(f"No usable consented reference photos ({summary or 'none supplied'}). Upload a clear photo containing exactly one face.")

    raw = []
    for index, location in enumerate(locations):
        crop, issue = _quality(image, location)
        encodings = face_recognition.face_encodings(image, [location], num_jitters=2) if issue is None else []
        encoding = encodings[0] if encodings else None
        if encoding is None and issue is None:
            issue = "face embedding could not be generated reliably"
        candidates = sorted(
            ((embedding_distance(encoding, embeddings), student) for student, embeddings in known),
            key=lambda item: item[0],
        ) if encoding is not None else []
        best_distance, best_student = candidates[0] if candidates else (1.0, None)
        runner_up = candidates[1][0] if len(candidates) > 1 else float("inf")
        margin = runner_up - best_distance
        raw.append({
            "faceId": str(index), "thumbnail": _thumbnail(crop), "distance": best_distance,
            "student": best_student, "margin": margin, "qualityIssue": issue,
        })

    # Rank all confident face/student pairs globally so a student can only be
    # assigned to one face, even when two faces have the same nearest identity.
    ranked = sorted(
        (item for item in raw if not item["qualityIssue"] and item["student"]
         and item["distance"] <= match_threshold and item["margin"] >= ambiguity_margin),
        key=lambda item: (item["distance"], -item["margin"]),
    )
    assigned_faces, claimed_students = set(), set()
    for item in ranked:
        student_id = item["student"]["id"]
        if student_id not in claimed_students:
            item["assigned"] = True
            claimed_students.add(student_id)
            assigned_faces.add(item["faceId"])

    results = []
    uncertain_student_ids = set(claimed_students)
    for item in raw:
        student = item["student"]
        clear = item["faceId"] in assigned_faces
        uncertain = bool(student and student["id"] not in uncertain_student_ids and not item["qualityIssue"] and not clear and item["distance"] <= review_threshold)
        if uncertain:
            uncertain_student_ids.add(student["id"])
        status = "recognized" if clear else "uncertain" if uncertain or item["qualityIssue"] else "unknown"
        results.append({
            "faceId": item["faceId"], "thumbnail": item["thumbnail"], "status": status,
            "studentId": student["id"] if (clear or uncertain) else None,
            # Diagnostics only; candidates outside the review band stay UNKNOWN
            # and must never be treated as an assigned identity.
            "nearestStudentId": student["id"] if student else None,
            "distance": round(item["distance"], 4), "confidence": None,
            "qualityIssue": item["qualityIssue"],
        })
    print(json.dumps({"faces": results, "detectedCount": len(results), "referenceIssues": reference_issues}))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
        raise SystemExit(1)
