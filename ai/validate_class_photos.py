"""Evaluate class-photo recognition against a consented, labeled JSONL set.

Each line: {"photoPath": "...", "expectedStudentIds": ["..."],
"students": [{"id": "...", "photoPath": "..."}]}
Only use photographs with appropriate consent. Incorrect and uncertain cases
are written as JSONL diagnostics; source images are never copied or retained.
"""
import json
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).with_name("class_photo_recognition.py")


def face_count_metrics(expected, detected):
    if expected < 0 or detected < 0:
        raise ValueError("Face counts cannot be negative")
    true_detections = min(expected, detected)
    false_detections = max(0, detected - expected)
    missed_detections = max(0, expected - detected)
    return {
        "expectedFaces": expected,
        "detectedFaces": detected,
        "trueDetectionsByCount": true_detections,
        "falseDetections": false_detections,
        "missedDetections": missed_detections,
        "detectionPrecision": true_detections / detected if detected else 0.0,
        "detectionRecall": true_detections / expected if expected else 0.0,
    }


def main():
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python ai/validate_class_photos.py manifest.jsonl results.jsonl")
    manifest, output = map(Path, sys.argv[1:])
    evaluated = detected = false_detections = missed_detections = false_matches = missed = correct = uncertain = 0
    diagnostics = []
    for line_number, line in enumerate(manifest.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        case = json.loads(line)
        if case.get("consent") is not True or any(student.get("consent") is not True for student in case.get("students", [])):
            raise ValueError(f"Case line {line_number}: group and reference photographs require explicit consent=true")
        expected = set(case["expectedStudentIds"])
        expected_face_count = case.get("expectedFaceCount", len(expected))
        if not isinstance(expected_face_count, int) or isinstance(expected_face_count, bool) or expected_face_count < 0:
            raise ValueError(f"Case line {line_number}: expectedFaceCount must be a nonnegative integer")
        result = subprocess.run(
            [sys.executable, str(SCRIPT)], input=json.dumps(case), text=True,
            capture_output=True, check=False,
        )
        try:
            payload = json.loads(result.stdout)
        except json.JSONDecodeError as error:
            raise RuntimeError(f"Case line {line_number}: recognition returned invalid data: {result.stderr}") from error
        if result.returncode or payload.get("error"):
            raise RuntimeError(f"Case line {line_number}: {payload.get('error', result.stderr)}")
        faces = payload["faces"]
        face_counts = face_count_metrics(expected_face_count, len(faces))
        evaluated += expected_face_count
        detected += face_counts["trueDetectionsByCount"]
        false_detections += face_counts["falseDetections"]
        missed_detections += face_counts["missedDetections"]
        # Only auto-recognized results count as a prediction; uncertain matches
        # are separately reported for teacher review.
        predicted = [face["studentId"] for face in faces if face["status"] == "recognized" and face["studentId"]]
        predicted_ids = set(predicted)
        correct_ids = expected & predicted_ids
        correct += len(correct_ids)
        false_ids = predicted_ids - expected
        false_matches += len(false_ids)
        missed_ids = expected - predicted_ids
        missed += len(missed_ids)
        uncertain_faces = [face for face in faces if face["status"] == "uncertain"]
        uncertain += len(uncertain_faces)
        if false_ids or missed_ids or uncertain_faces or face_counts["falseDetections"] or face_counts["missedDetections"]:
            diagnostics.append({"line": line_number, **face_counts, "falseMatchIds": sorted(false_ids), "missedIds": sorted(missed_ids),
                                "uncertainFaces": [{"faceId": f["faceId"], "studentId": f["studentId"], "distance": f["distance"], "qualityIssue": f.get("qualityIssue")} for f in uncertain_faces]})
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("".join(json.dumps(row) + "\n" for row in diagnostics), encoding="utf-8")
    precision = correct / (correct + false_matches) if correct + false_matches else 0
    recall = correct / evaluated if evaluated else 0
    detection_rate = detected / evaluated if evaluated else 0
    print(json.dumps({"expectedFaces": evaluated, "detectedFaces": detected, "detectionRate": round(detection_rate, 4),
                      "falseDetections": false_detections, "missedDetections": missed_detections,
                      "falseMatches": false_matches, "falseMatchRatePerExpectedFace": round(false_matches / evaluated, 4) if evaluated else 0,
                      "missedMatches": missed, "missedMatchRate": round(missed / evaluated, 4) if evaluated else 0,
                      "recognizedCorrectly": correct, "recognitionPrecision": round(precision, 4),
                      "recognitionRecall": round(recall, 4), "uncertainFaces": uncertain,
                      "diagnostics": str(output) }))


if __name__ == "__main__":
    main()
