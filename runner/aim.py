"""Run published Aalto Interface Metrics (AIM) on screenshots, unchanged.

Usage: python runner/aim.py <aim checkout> <manifest.json>
The manifest maps an id to a PNG path; results are printed as JSON, keyed the same way.
"""

import base64
import importlib
import json
import sys

# Metrics that need only the screenshot (no segmentation service or neural model).
METRICS = [
    ("m1", "m1_png_file_size", "pngFileSize"),
    ("m4", "m4_contour_density", "contourDensity"),
    ("m5", "m5_figure_ground_contrast", "figureGroundContrast"),
    ("m7", "m7_subband_entropy", "subbandEntropy"),
    ("m8", "m8_feature_congestion", "featureCongestion"),
    ("m13", "m13_luminance_std", "luminanceSd"),
    ("m15", "m15_colorfulness_hassler_susstrunk", "colorfulness"),
]


def main():
    aim_dir, manifest_path = sys.argv[1], sys.argv[2]
    sys.path.insert(0, aim_dir + "/backend")
    metrics = [(key, importlib.import_module(f"aim.metrics.{mid}.{module}").Metric) for mid, module, key in METRICS]
    with open(manifest_path) as handle:
        manifest = json.load(handle)
    out = {}
    for index, (item, png) in enumerate(manifest.items(), 1):
        with open(png, "rb") as handle:
            image = base64.b64encode(handle.read()).decode()
        out[item] = {}
        for key, metric in metrics:
            try:
                out[item][key] = metric.execute_metric(image)[0]
            except Exception as error:  # one failing metric must not drop the others
                out[item][key] = None
                print(f"{item} {key}: {type(error).__name__}: {error}", file=sys.stderr)
        print(f"  [{index}/{len(manifest)}] {item}", file=sys.stderr, flush=True)
    json.dump(out, sys.stdout)


if __name__ == "__main__":
    main()
