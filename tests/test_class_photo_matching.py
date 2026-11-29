"""Exercise the real Python request/matching workflow with deterministic model doubles."""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "ai"))
import class_photo_recognition as recognizer  # noqa: E402
from calibrate_face_threshold import choose_threshold, metrics  # noqa: E402
from validate_class_photos import face_count_metrics  # noqa: E402


class ClassPhotoMatchingWorkflowTest(unittest.TestCase):
    def test_multiple_jsonb_reference_paths_match_to_their_student_id(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            group = root / "group.jpg"
            ref_a1, ref_a2, ref_b = root / "a1.jpg", root / "a2.jpg", root / "b.jpg"
            for path in (group, ref_a1, ref_a2, ref_b):
                path.write_bytes(b"synthetic fixture")

            codes = {str(group): 1, str(ref_a1): 1, str(ref_a2): 2, str(ref_b): 20}
            loaded_paths = []

            def fake_load_image_file(image_path):
                loaded_paths.append(str(image_path))
                image = np.random.default_rng(7).integers(80, 180, (120, 120, 3), dtype=np.uint8)
                image[0, 0, 0] = codes[str(image_path)]
                return image

            def fake_encodings(image, _locations, num_jitters=1):
                marker = int(image[0, 0, 0])
                value = 0.0 if marker in (1, 2) else (0.02 if marker == 20 else 0.0)
                return [np.full(128, value, dtype=np.float64)]

            with patch.object(recognizer.face_recognition, "load_image_file", side_effect=fake_load_image_file), \
                 patch.object(recognizer.face_recognition, "face_locations", return_value=[(10, 110, 110, 10)]), \
                 patch.object(recognizer.face_recognition, "face_landmarks", return_value=[{
                     "left_eye": [(35, 45), (39, 45)], "right_eye": [(75, 45), (79, 45)],
                     "nose_bridge": [(57, 50)], "nose_tip": [(57, 65)], "top_lip": [(57, 72)],
                 }]), \
                 patch.object(recognizer.face_recognition, "face_encodings", side_effect=fake_encodings), \
                 patch.object(sys, "stdin", io.StringIO(json.dumps({
                     "photoPath": str(group),
                     "students": [
                        {"id": "student-a", "consent": True, "photoPaths": [str(ref_a1), str(ref_a2)]},
                        {"id": "student-b", "consent": True, "photoPaths": [str(ref_b)]},
                     ],
                 }))), \
                 patch.dict("os.environ", {"CLASS_PHOTO_MATCH_THRESHOLD": "0.42", "CLASS_PHOTO_REVIEW_THRESHOLD": "0.52"}), \
                 patch.object(sys, "stdout", new_callable=io.StringIO) as output:
                recognizer.main()

            result = json.loads(output.getvalue())
            self.assertEqual(loaded_paths, [str(group), str(ref_a1), str(ref_a2), str(ref_b)])
            self.assertEqual(result["detectedCount"], 1)
            self.assertEqual(result["faces"][0]["studentId"], "student-a")
            self.assertEqual(result["faces"][0]["status"], "recognized")
            self.assertIsNone(result["faces"][0]["confidence"])
            self.assertIsNotNone(result["faces"][0]["thumbnail"])

    def test_three_distinct_students_are_all_recognized_and_keep_their_ids(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            group = root / "three-student-group.jpg"
            refs = [root / f"ref-{index}.jpg" for index in range(1, 4)]
            for path in [group, *refs]:
                path.write_bytes(b"synthetic fixture")
            codes = {str(group): 0, **{str(path): index for index, path in enumerate(refs, 1)}}
            face_boxes = [(0, 40, 40, 0), (40, 80, 80, 40), (80, 120, 120, 80)]

            def fake_load_image_file(image_path):
                image = np.full((120, 120, 3), 120, dtype=np.uint8)
                image[0, 0, 0] = codes[str(image_path)]
                return image

            def fake_locations(image, **_kwargs):
                return face_boxes if int(image[0, 0, 0]) == 0 else [face_boxes[0]]

            def fake_encodings(image, locations, num_jitters=1):
                marker = int(image[0, 0, 0])
                values = []
                for location in locations:
                    identity = location[0] // 40 + 1 if marker == 0 else marker
                    vector = np.zeros(128, dtype=np.float64)
                    vector[0] = identity * 0.1
                    values.append(vector)
                return values

            request = {"photoPath": str(group), "students": [
                {"id": f"student-{index}", "consent": True, "photoPaths": [str(ref)]}
                for index, ref in enumerate(refs, 1)
            ]}
            with patch.object(recognizer.face_recognition, "load_image_file", side_effect=fake_load_image_file), \
                 patch.object(recognizer.face_recognition, "face_locations", side_effect=fake_locations), \
                 patch.object(recognizer, "_quality", side_effect=lambda image, location: (image, None)), \
                 patch.object(recognizer.face_recognition, "face_encodings", side_effect=fake_encodings), \
                 patch.object(sys, "stdin", io.StringIO(json.dumps(request))), \
                 patch.dict("os.environ", {"CLASS_PHOTO_MATCH_THRESHOLD": "0.42", "CLASS_PHOTO_REVIEW_THRESHOLD": "0.52", "CLASS_PHOTO_AMBIGUITY_MARGIN": "0.06"}), \
                 patch.object(sys, "stdout", new_callable=io.StringIO) as output, \
                 patch.object(sys, "stderr", new_callable=io.StringIO):
                recognizer.main()

            result = json.loads(output.getvalue())
            self.assertEqual([face["studentId"] for face in result["faces"]], ["student-1", "student-2", "student-3"])
            self.assertEqual([face["status"] for face in result["faces"]], ["recognized"] * 3)

    def test_unknown_result_exposes_nearest_identity_for_diagnostics_without_assigning_it(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            group, reference = root / "group.jpg", root / "reference.jpg"
            group.write_bytes(b"fixture")
            reference.write_bytes(b"fixture")
            images = {str(group): 1, str(reference): 2}

            def fake_load(path):
                image = np.full((120, 120, 3), 100, dtype=np.uint8)
                image[0, 0, 0] = images[str(path)]
                return image

            def fake_encoding(image, _locations, num_jitters=1):
                return [np.full(128, 0.0 if image[0, 0, 0] == 1 else 0.1)]

            request = {"photoPath": str(group), "students": [{
                "id": "registered-student", "consent": True, "photoPaths": [str(reference)],
            }]}
            with patch.object(recognizer.face_recognition, "load_image_file", side_effect=fake_load), \
                 patch.object(recognizer.face_recognition, "face_locations", return_value=[(10, 110, 110, 10)]), \
                 patch.object(recognizer, "_quality", return_value=(np.zeros((100, 100, 3), dtype=np.uint8), None)), \
                 patch.object(recognizer.face_recognition, "face_encodings", side_effect=fake_encoding), \
                 patch.object(sys, "stdin", io.StringIO(json.dumps(request))), \
                 patch.dict("os.environ", {"CLASS_PHOTO_MATCH_THRESHOLD": "0.01", "CLASS_PHOTO_REVIEW_THRESHOLD": "0.02"}), \
                 patch.object(sys, "stdout", new_callable=io.StringIO) as output, \
                 patch.object(sys, "stderr", new_callable=io.StringIO):
                recognizer.main()

            face = json.loads(output.getvalue())["faces"][0]
            self.assertEqual(face["status"], "unknown")
            self.assertIsNone(face["studentId"])
            self.assertEqual(face["nearestStudentId"], "registered-student")

    def test_far_frr_precision_recall_and_threshold_selection(self):
        pairs = [
            {"label": "genuine", "distance": 0.30},
            {"label": "genuine", "distance": 0.50},
            {"label": "genuine", "distance": None},
            {"label": "impostor", "distance": 0.20},
            {"label": "impostor", "distance": 0.60},
            {"label": "impostor", "distance": 0.70},
        ]
        measured = metrics(pairs, 0.40)
        self.assertEqual(measured["falseAcceptanceRate"], round(1 / 3, 6))
        self.assertEqual(measured["falseRejectionRate"], round(2 / 3, 6))
        self.assertEqual(measured["precision"], 0.5)
        self.assertEqual(measured["recall"], round(1 / 3, 6))
        selected = choose_threshold(pairs, 0.0)
        self.assertIsNotNone(selected)
        self.assertLess(selected["threshold"], 0.20)
        self.assertEqual(selected["falseAcceptanceRate"], 0.0)

    def test_face_detection_counts_report_false_and_missed_detections(self):
        self.assertEqual(face_count_metrics(3, 2), {
            "expectedFaces": 3, "detectedFaces": 2, "trueDetectionsByCount": 2,
            "falseDetections": 0, "missedDetections": 1,
            "detectionPrecision": 1.0, "detectionRecall": 2 / 3,
        })
        self.assertEqual(face_count_metrics(2, 3)["falseDetections"], 1)

    def test_reviewed_calibration_artifact_overrides_starting_environment_threshold(self):
        with tempfile.TemporaryDirectory() as directory:
            calibration = Path(directory) / "calibration.json"
            calibration.write_text(json.dumps({"matchThreshold": 0.37, "reviewThreshold": 0.49, "ambiguityMargin": 0.08}))
            with patch.dict("os.environ", {
                "CLASS_PHOTO_CALIBRATION_FILE": str(calibration),
                "CLASS_PHOTO_MATCH_THRESHOLD": "0.42",
                "CLASS_PHOTO_REVIEW_THRESHOLD": "0.52",
                "CLASS_PHOTO_AMBIGUITY_MARGIN": "0.06",
            }):
                self.assertEqual(recognizer._thresholds(), (0.37, 0.49, 0.08))


if __name__ == "__main__":
    unittest.main()
