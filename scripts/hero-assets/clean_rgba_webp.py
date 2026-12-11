#!/usr/bin/env python3
"""Clean RGBA cutout layers, apply bleed RGB protection, despeckle, and export WebPs.

Clean-up algorithm ported from google-gemini/demolab/skills/nano-banana-parallax (Apache-2.0):
- Premultiplied-alpha resize to 2560x1440 (desktop 2K) and 1280x720 (mobile/standard)
- Alpha floor (< 12 -> 0)
- 2D integral-image despeckle (boxSum2d)
- Zero-alpha RGB bleed color fill for mipmap/bilinear edge safety
- Exact WebP encoding (exact=True) and alpha-bounds inspection
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def box_sum_2d(binary_mask: np.ndarray, radius: int) -> np.ndarray:
    """Fast O(H*W) 2D box sum using integral image with zero-padded borders."""
    h, w = binary_mask.shape
    integral = np.zeros((h + 1, w + 1), dtype=np.int32)
    integral[1:, 1:] = np.cumsum(np.cumsum(binary_mask.astype(np.int32), axis=0), axis=1)

    ys = np.arange(h)
    xs = np.arange(w)
    y0 = np.maximum(0, ys - radius)[:, None]
    y1 = np.minimum(h - 1, ys + radius)[:, None] + 1
    x0 = np.maximum(0, xs - radius)[None, :]
    x1 = np.minimum(w - 1, xs + radius)[None, :] + 1

    return integral[y1, x1] - integral[y0, x1] - integral[y1, x0] + integral[y0, x0]


def resize_premultiplied_rgba(img: Image.Image, target_w: int, target_h: int) -> np.ndarray:
    """Resize RGBA in premultiplied space so semi-transparent borders do not pick up black fringe."""
    arr = np.asarray(img.convert("RGBA"), dtype=np.float32) / 255.0
    if arr.shape[1] == target_w and arr.shape[0] == target_h:
        return (arr * 255.0).round().astype(np.uint8)

    alpha = arr[..., 3:4]
    premul_rgb = np.clip(arr[..., :3] * alpha, 0.0, 1.0)
    premul_u8 = np.dstack([premul_rgb * 255.0, alpha * 255.0]).round().astype(np.uint8)

    resized_u8 = np.asarray(
        Image.fromarray(premul_u8, mode="RGBA").resize((target_w, target_h), Image.Resampling.LANCZOS),
        dtype=np.float32,
    ) / 255.0

    a_out = resized_u8[..., 3:4]
    safe_a = np.maximum(a_out, 1e-4)
    rgb_out = np.where(a_out > (1.0 / 255.0), np.clip(resized_u8[..., :3] / safe_a, 0.0, 1.0), 0.0)
    out = np.dstack([rgb_out, np.clip(a_out, 0.0, 1.0)])
    return np.clip(out * 255.0, 0.0, 255.0).round().astype(np.uint8)


def clean_rgba_array(
    rgba_u8: np.ndarray,
    *,
    despeckle_radius: int,
    min_neighbors: int,
    bleed_rgb: tuple[int, int, int],
    alpha_floor: int = 12,
) -> np.ndarray:
    out = rgba_u8.copy()
    alpha = out[..., 3]
    alpha[alpha < alpha_floor] = 0

    if despeckle_radius > 0 and min_neighbors > 0:
        non_zero = alpha > 0
        counts = box_sum_2d(non_zero, despeckle_radius)
        drop_mask = non_zero & (counts < min_neighbors)
        alpha[drop_mask] = 0

    zero_mask = alpha == 0
    out[zero_mask, 0] = bleed_rgb[0]
    out[zero_mask, 1] = bleed_rgb[1]
    out[zero_mask, 2] = bleed_rgb[2]
    return out


def inspect_alpha_bounds(rgba_u8: np.ndarray) -> dict:
    h, w = rgba_u8.shape[:2]
    active = rgba_u8[..., 3] > 0
    count = int(np.count_nonzero(active))
    coverage_pct = round(count / float(h * w) * 100.0, 2)
    if count == 0:
        return {
            "coverage_pct": 0.0,
            "bbox": None,
            "touches_edges": {"left": False, "right": False, "top": False, "bottom": False},
        }

    ys, xs = np.where(active)
    x_min, x_max = int(xs.min()), int(xs.max())
    y_min, y_max = int(ys.min()), int(ys.max())
    return {
        "coverage_pct": coverage_pct,
        "bbox": {"x_min": x_min, "y_min": y_min, "x_max": x_max, "y_max": y_max, "width": w, "height": h},
        "touches_edges": {
            "left": x_min <= 4,
            "right": x_max >= w - 5,
            "top": y_min <= 4,
            "bottom": y_max >= h - 5,
        },
    }


def parse_rgb(text: str) -> tuple[int, int, int]:
    parts = [int(p.strip()) for p in text.split(",")]
    if len(parts) != 3 or any(p < 0 or p > 255 for p in parts):
        raise ValueError(f"Invalid --bleed-rgb: {text}")
    return (parts[0], parts[1], parts[2])


def export_base(src_path: Path, out_2k: Path, out_sm: Path, quality: int) -> dict:
    with Image.open(src_path) as raw:
        rgb = raw.convert("RGB")
        im_2k = rgb.resize((2560, 1440), Image.Resampling.LANCZOS)
        im_sm = rgb.resize((1280, 720), Image.Resampling.LANCZOS)

    out_2k.parent.mkdir(parents=True, exist_ok=True)
    out_sm.parent.mkdir(parents=True, exist_ok=True)
    im_2k.save(out_2k, format="WEBP", quality=quality, method=4)
    im_sm.save(out_sm, format="WEBP", quality=quality, method=4)

    return {
        "mode": "base",
        "out_2k": str(out_2k),
        "file_bytes_2k": out_2k.stat().st_size,
        "out_sm": str(out_sm),
        "file_bytes_sm": out_sm.stat().st_size,
    }


def export_layer(
    src_path: Path,
    out_2k: Path,
    out_sm: Path,
    bleed_rgb: tuple[int, int, int],
    quality: int,
) -> dict:
    with Image.open(src_path) as raw:
        arr_2k = resize_premultiplied_rgba(raw, 2560, 1440)
        arr_sm = resize_premultiplied_rgba(raw, 1280, 720)

    clean_2k = clean_rgba_array(arr_2k, despeckle_radius=12, min_neighbors=80, bleed_rgb=bleed_rgb)
    clean_sm = clean_rgba_array(arr_sm, despeckle_radius=6, min_neighbors=20, bleed_rgb=bleed_rgb)

    out_2k.parent.mkdir(parents=True, exist_ok=True)
    out_sm.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(clean_2k, mode="RGBA").save(out_2k, format="WEBP", quality=quality, method=4, exact=True)
    Image.fromarray(clean_sm, mode="RGBA").save(out_sm, format="WEBP", quality=quality, method=4, exact=True)

    bounds = inspect_alpha_bounds(clean_2k)
    return {
        "mode": "layer",
        "out_2k": str(out_2k),
        "file_bytes_2k": out_2k.stat().st_size,
        "out_sm": str(out_sm),
        "file_bytes_sm": out_sm.stat().st_size,
        **bounds,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Clean RGBA WebP layer exporter")
    parser.add_argument("--mode", choices=("base", "layer"), required=True)
    parser.add_argument("--in", dest="src", type=Path, required=True)
    parser.add_argument("--out-2k", type=Path, required=True)
    parser.add_argument("--out-sm", type=Path, required=True)
    parser.add_argument("--bleed-rgb", default="7,17,31", help="Comma-separated RGB for zero-alpha bleed")
    parser.add_argument("--quality", type=int, default=88)
    args = parser.parse_args()

    if args.mode == "base":
        report = export_base(args.src, args.out_2k, args.out_sm, args.quality)
    else:
        report = export_layer(args.src, args.out_2k, args.out_sm, parse_rgb(args.bleed_rgb), args.quality)

    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
