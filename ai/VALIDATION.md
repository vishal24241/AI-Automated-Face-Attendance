# Class-photo accuracy evaluation

The recognizer compares dlib's 128-dimensional face encodings with Euclidean (L2) distance. For a student with several valid references, its score is the root mean square of the two closest reference distances (or the single distance when there is only one reference). This avoids letting a growing gallery win solely because it has more chances to produce one unusually close distance. The group matcher and pair evaluator use the same score and quality checks.

The existing `0.42` automatic cutoff is a baseline only. A score of `0.442` is currently **Uncertain** because it exceeds that cutoff and remains below the review cutoff. Do not interpret distance as a confidence percentage.

## Calibrate with genuine and impostor pairs

Make two JSONL manifests from consented images, with disjoint student identities. Each row is one probe-versus-reference-gallery comparison:

```json
{"consent":true,"label":"genuine","probePath":"D:/private/cal/probe-a.jpg","probeStudentId":"student-a","referenceStudentId":"student-a","referencePhotoPaths":["D:/private/cal/ref-a1.jpg","D:/private/cal/ref-a2.jpg"]}
{"consent":true,"label":"impostor","probePath":"D:/private/cal/probe-a.jpg","probeStudentId":"student-a","referenceStudentId":"student-b","referencePhotoPaths":["D:/private/cal/ref-b.jpg"]}
```

Include genuine pairs captured across normal conditions and impostor pairs across the same lighting, size, angle, and group-photo conditions expected in use. An impostor pair must have different pseudonymous IDs. Split by student identity so the calibration and held-out sets cannot share identities. Include enough pairs to make the requested FAR meaningful; a small sample cannot establish a low operational FAR.

Choose an acceptable maximum false-acceptance rate based on the institution's risk policy, then run:

```powershell
python ai/calibrate_face_threshold.py `
  --calibration-pairs private-calibration.jsonl `
  --heldout-pairs private-heldout.jsonl `
  --max-far 0.01 `
  --output ai/class-photo-calibration.json
```

The report includes calibration and held-out baseline-versus-selected FAR, FRR, precision, and recall. It selects the highest calibration-set threshold meeting `--max-far`, then measures it on held-out identities. Review the held-out result before using the artifact. These are pairwise threshold metrics; the live group matcher also applies its ambiguity margin and one-to-one assignment, so group-photo validation remains necessary. Precision depends on the genuine/impostor sampling ratio; it is not a deployment precision estimate unless pair prevalence represents deployment. Quality-rejected pairs count as rejected decisions.

To load the reviewed calibration artifact at runtime, set this in the backend `.env`:

```text
CLASS_PHOTO_CALIBRATION_FILE=ai/class-photo-calibration.json
```

The calibration file takes precedence over the example threshold environment values. The `reviewThreshold` is a review band above the selected match threshold; only the automatic match threshold is selected from the target FAR.

## Evaluate group-photo detection

Group-photo HOG detection uses two upsampling passes by default to better localize smaller faces. This costs additional CPU time; `CLASS_PHOTO_DETECTION_UPSAMPLE` can be set from 0 to 4 after measuring on the target hardware.

For detection and end-to-end roster recognition, `validate_class_photos.py` accepts JSONL rows containing `consent: true`, `photoPath`, `expectedStudentIds`, optional annotated `expectedFaceCount`, and `students` with `id`, `consent: true`, and `photoPaths`. `expectedFaceCount` should include unknown people in the group photo; if omitted, the number of expected student IDs is used. This count-based detection metric does not prove which exact face was detected, so inspect images and per-case diagnostics as well. Run:

```powershell
python ai/validate_class_photos.py private-groups.jsonl group-results.jsonl
```

It reports detection-count approximation, false/missed identities, precision/recall, uncertain faces, and per-case diagnostics. Manually inspect overlap and non-roster cases; group counts alone cannot establish which exact face was detected. Keep manifests and source images access-controlled and outside version control. Neither tool claims universal or 100% accuracy.
