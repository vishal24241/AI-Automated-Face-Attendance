"""Select a dlib distance threshold from labeled genuine/impostor pairs.

Calibration and held-out manifests are JSONL. Each row:
{"label":"genuine","probePath":"...","probeStudentId":"student-a",
 "referenceStudentId":"student-a","referencePhotoPaths":["..."]}
Impostor rows must use different probe/reference student IDs. All images must
be consented. Scores use the same quality gate, 128-D encodings and Euclidean
distance aggregation as class_photo_recognition.py.
"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import face_recognition

from class_photo_recognition import _load, _quality, embedding_distance


def embedding(path):
    image, locations = _load(path, upsample=1)
    if len(locations) != 1:
        return None, "expected exactly one detected face"
    _, issue = _quality(image, locations[0])
    if issue:
        return None, issue
    encodings = face_recognition.face_encodings(image, locations, num_jitters=2)
    if not encodings:
        return None, "face embedding could not be generated"
    return encodings[0], None


def load_pairs(manifest_path):
    pairs = []
    for line_number, line in enumerate(Path(manifest_path).read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        row = json.loads(line)
        label = row.get("label")
        if row.get("consent") is not True:
            raise ValueError(f"{manifest_path}:{line_number}: validation images require explicit consent=true")
        probe_id = row.get("probeStudentId")
        reference_id = row.get("referenceStudentId")
        refs = row.get("referencePhotoPaths")
        if label not in ("genuine", "impostor") or not row.get("probePath") or not isinstance(refs, list) or not refs:
            raise ValueError(f"{manifest_path}:{line_number}: expected label, probePath, and nonempty referencePhotoPaths")
        same_identity = bool(probe_id) and probe_id == reference_id
        if (label == "genuine" and not same_identity) or (label == "impostor" and (not probe_id or not reference_id or same_identity)):
            raise ValueError(f"{manifest_path}:{line_number}: pair label does not agree with pseudonymous identity IDs")

        probe, probe_issue = embedding(row["probePath"])
        reference_embeddings, reference_issues = [], []
        for reference_path in refs:
            value, issue = embedding(reference_path)
            if issue:
                reference_issues.append(issue)
            else:
                reference_embeddings.append(value)
        score = embedding_distance(probe, reference_embeddings) if probe is not None and reference_embeddings else None
        issue = probe_issue or ("; ".join(reference_issues) if not reference_embeddings else None)
        pairs.append({"label": label, "distance": score, "qualityIssue": issue,
                      "identities": {probe_id, reference_id}})
    if not any(pair["label"] == "genuine" for pair in pairs) or not any(pair["label"] == "impostor" for pair in pairs):
        raise ValueError(f"{manifest_path}: include at least one genuine and one impostor pair")
    return pairs


def metrics(pairs, threshold):
    genuine = [pair for pair in pairs if pair["label"] == "genuine"]
    impostor = [pair for pair in pairs if pair["label"] == "impostor"]
    accepted_genuine = sum(pair["distance"] is not None and pair["distance"] <= threshold for pair in genuine)
    accepted_impostor = sum(pair["distance"] is not None and pair["distance"] <= threshold for pair in impostor)
    rejected_genuine = len(genuine) - accepted_genuine
    accepted = accepted_genuine + accepted_impostor
    return {
        # Preserve full precision: rounding a just-below-impostor cutoff upward
        # could accidentally include the impostor at calibration time.
        "threshold": float(threshold),
        "genuinePairs": len(genuine),
        "impostorPairs": len(impostor),
        "falseAcceptanceRate": round(accepted_impostor / len(impostor), 6),
        "falseRejectionRate": round(rejected_genuine / len(genuine), 6),
        "precision": round(accepted_genuine / accepted, 6) if accepted else 0.0,
        "recall": round(accepted_genuine / len(genuine), 6),
        "qualityRejectedGenuine": sum(pair["distance"] is None for pair in genuine),
        "qualityRejectedImpostor": sum(pair["distance"] is None for pair in impostor),
    }


def choose_threshold(pairs, max_far):
    observed = sorted({pair["distance"] for pair in pairs if pair["distance"] is not None and pair["distance"] < 0.99})
    if not observed:
        return None
    candidates = {0.0}
    for score in observed:
        candidates.add(score)
        just_below = math.nextafter(score, -math.inf)
        if just_below >= 0:
            candidates.add(just_below)
    valid = [metrics(pairs, threshold) for threshold in candidates]
    eligible = [result for result in valid if result["falseAcceptanceRate"] <= max_far]
    return max(eligible, key=lambda result: result["threshold"]) if eligible else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--calibration-pairs", required=True)
    parser.add_argument("--heldout-pairs", required=True)
    parser.add_argument("--max-far", type=float, required=True, help="Maximum acceptable false acceptance rate, from 0 to 1")
    parser.add_argument("--output", required=True, help="JSON calibration report; can be loaded by CLASS_PHOTO_CALIBRATION_FILE")
    args = parser.parse_args()
    if not 0 <= args.max_far < 1:
        parser.error("--max-far must be in [0, 1)")

    calibration_pairs = load_pairs(args.calibration_pairs)
    heldout_pairs = load_pairs(args.heldout_pairs)
    calibration_ids = set().union(*(pair["identities"] for pair in calibration_pairs))
    heldout_ids = set().union(*(pair["identities"] for pair in heldout_pairs))
    overlap = calibration_ids & heldout_ids
    if overlap:
        raise ValueError("Calibration and held-out manifests must use disjoint student identities")
    selected = choose_threshold(calibration_pairs, args.max_far)
    if selected is None:
        raise SystemExit("No threshold met the requested FAR on calibration pairs; collect more representative data or review the target FAR.")

    baseline_threshold = float(os.environ.get("CLASS_PHOTO_MATCH_THRESHOLD", "0.42"))
    configured_review = float(os.environ.get("CLASS_PHOTO_REVIEW_THRESHOLD", "0.52"))
    review_threshold = max(configured_review, selected["threshold"] + 0.01)
    if review_threshold >= 1:
        review_threshold = math.nextafter(1.0, 0.0)
    report = {
        "matchThreshold": selected["threshold"],
        "reviewThreshold": round(review_threshold, 6),
        "ambiguityMargin": float(os.environ.get("CLASS_PHOTO_AMBIGUITY_MARGIN", "0.06")),
        "calibration": {
            "targetFalseAcceptanceRate": args.max_far,
            "selected": selected,
            "baseline": metrics(calibration_pairs, baseline_threshold),
        },
        "heldout": {
            "selectedThreshold": metrics(heldout_pairs, selected["threshold"]),
            "baseline": metrics(heldout_pairs, baseline_threshold),
        },
        "note": "Pair precision depends on the validation pair sampling ratio. Review this report before deployment; thresholds are dataset-specific.",
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        raise SystemExit(1)
