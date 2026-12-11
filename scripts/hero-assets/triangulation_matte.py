#!/usr/bin/env python3
"""Triangulation alpha matting from white/black background pairs.

Algorithm ported from emilrueh/ai-alpha-bg (MIT License) using pure NumPy + Pillow.
Supports an optional solid-matte border-flood fallback when dual-matte drift > threshold.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image


def load_rgb_float(path: Path) -> np.ndarray:
    with Image.open(path) as img:
        return np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0


def match_pair_sizes(white: np.ndarray, black: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    wh, ww = white.shape[:2]
    bh, bw = black.shape[:2]
    if (wh, ww) == (bh, bw):
        return white, black

    aspect_w = ww / float(wh)
    aspect_b = bw / float(bh)
    if abs(ww - bw) <= 4 and abs(wh - bh) <= 4:
        target_w, target_h = ww, wh
    elif abs(aspect_w - aspect_b) <= 0.015:
        target_w, target_h = min(ww, bw), min(wh, bh)
    else:
        raise ValueError(f"Dimension mismatch too large: white={(ww, wh)} black={(bw, bh)}")

    def resize_float(arr: np.ndarray, tw: int, th: int) -> np.ndarray:
        if arr.shape[1] == tw and arr.shape[0] == th:
            return arr
        im = Image.fromarray((np.clip(arr, 0.0, 1.0) * 255.0).round().astype(np.uint8)).resize(
            (tw, th), Image.Resampling.LANCZOS
        )
        return np.asarray(im, dtype=np.float32) / 255.0

    return resize_float(white, target_w, target_h), resize_float(black, target_w, target_h)


def solve_alpha_and_color(white: np.ndarray, black: np.ndarray) -> tuple[np.ndarray, np.ndarray, dict]:
    diff = white - black
    alpha = np.clip(1.0 - np.mean(diff, axis=-1), 0.0, 1.0)
    expected_diff = 1.0 - alpha[..., None]
    residual = np.abs(diff - expected_diff)

    drift_score = float(np.mean(residual))
    bg_mask = alpha < 0.05
    fg_mask = alpha > 0.90
    bg_drift = float(np.mean(residual[bg_mask])) if np.any(bg_mask) else 0.0
    fg_drift = float(np.mean(np.abs(diff[fg_mask]))) if np.any(fg_mask) else 0.0

    # Clean tiny background noise before color recovery
    alpha_clean = np.where(alpha < (1.0 / 255.0), 0.0, alpha)
    colour = np.clip(black / np.maximum(alpha_clean[..., None], 1e-3), 0.0, 1.0)
    colour[alpha_clean <= 0.0] = 0.0

    rgba = np.dstack([colour, alpha_clean])
    stats = {
        "drift": round(drift_score, 6),
        "bg_drift": round(bg_drift, 6),
        "fg_drift": round(fg_drift, 6),
        "opaque_pct": round(float(np.mean(alpha_clean > 0.90) * 100.0), 2),
        "transparent_pct": round(float(np.mean(alpha_clean < 0.05) * 100.0), 2),
        "width": int(white.shape[1]),
        "height": int(white.shape[0]),
    }
    return rgba, alpha_clean, stats


def fallback_solid_matte(src: np.ndarray, mode: str) -> tuple[np.ndarray, dict]:
    """Border-connected flood fill + soft edge alpha fallback for solid white/black/green mattes."""
    from scipy import ndimage

    h, w = src.shape[:2]
    if mode == "white":
        dist = np.linalg.norm(1.0 - src, axis=-1)
        is_bg_cand = dist < 0.14
    elif mode == "black":
        dist = np.linalg.norm(src, axis=-1)
        is_bg_cand = dist < 0.12
    elif mode == "green":
        g_excess = src[..., 1] - np.maximum(src[..., 0], src[..., 2])
        is_bg_cand = (g_excess > 0.14) & (src[..., 1] > 0.35)
    else:
        raise ValueError(f"Unsupported fallback mode: {mode}")

    labeled, _ = ndimage.label(is_bg_cand)
    border_labels = set()
    border_labels.update(np.unique(labeled[0, :]).tolist())
    border_labels.update(np.unique(labeled[-1, :]).tolist())
    border_labels.update(np.unique(labeled[:, 0]).tolist())
    border_labels.update(np.unique(labeled[:, -1]).tolist())
    border_labels.discard(0)

    bg_mask = np.isin(labeled, list(border_labels)) if border_labels else np.zeros((h, w), dtype=bool)

    # Distance from confirmed background to carve soft anti-aliased edge
    dist_from_bg = ndimage.distance_transform_edt(~bg_mask)
    alpha = np.clip(dist_from_bg / 2.2, 0.0, 1.0)
    alpha[bg_mask] = 0.0

    rgb = src.copy()
    edge = (alpha > 0.0) & (alpha < 0.99)
    if mode == "green":
        # Despill excessive green channel strictly near edges
        max_rb = np.maximum(rgb[edge, 0], rgb[edge, 2])
        rgb[edge, 1] = np.minimum(rgb[edge, 1], max_rb + 0.05)
    elif mode == "white":
        rgb[edge] = np.clip((rgb[edge] - (1.0 - alpha[edge, None])) / np.maximum(alpha[edge, None], 0.15), 0.0, 1.0)
    elif mode == "black":
        rgb[edge] = np.clip(rgb[edge] / np.maximum(alpha[edge, None], 0.15), 0.0, 1.0)

    rgb[alpha < (1.0 / 255.0)] = 0.0
    alpha = np.where(alpha < (1.0 / 255.0), 0.0, alpha)

    rgba = np.dstack([rgb, alpha])
    stats = {
        "drift": None,
        "fallback_mode": mode,
        "opaque_pct": round(float(np.mean(alpha > 0.90) * 100.0), 2),
        "transparent_pct": round(float(np.mean(alpha < 0.05) * 100.0), 2),
        "width": int(w),
        "height": int(h),
    }
    return rgba, stats


def save_rgba(rgba: np.ndarray, out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    arr_u8 = np.clip(rgba * 255.0, 0.0, 255.0).round().astype(np.uint8)
    Image.fromarray(arr_u8, mode="RGBA").save(out_path, format="PNG")


def main() -> int:
    parser = argparse.ArgumentParser(description="Triangulation matte extraction for RGBA cutouts")
    parser.add_argument("--white", type=Path, help="Render against #FFFFFF background")
    parser.add_argument("--black", type=Path, help="Render against #000000 background")
    parser.add_argument("--out", type=Path, required=True, help="Output RGBA PNG path")
    parser.add_argument("--max-drift", type=float, default=0.03, help="Max mean residual drift before failing gate")
    parser.add_argument(
        "--fallback-solid",
        choices=("white", "black", "green"),
        default=None,
        help="Run border flood-fill solid-matte fallback on single --white/--black image",
    )
    parser.add_argument(
        "--save-on-fail",
        action="store_true",
        help="Write --out PNG even when dual-matte drift exceeds --max-drift",
    )
    args = parser.parse_args()

    if args.fallback_solid:
        src_path = (args.black or args.white) if args.fallback_solid == "black" else (args.white or args.black)
        if not src_path:
            parser.error("--fallback-solid requires --white or --black")
        src = load_rgb_float(src_path)
        rgba, stats = fallback_solid_matte(src, args.fallback_solid)
        save_rgba(rgba, args.out)
        stats["passed"] = True
        stats["written"] = True
        stats["out"] = str(args.out)
        print(json.dumps(stats, indent=2))
        return 0

    if not args.white or not args.black:
        parser.error("--white and --black are required unless --fallback-solid is set")

    white, black = match_pair_sizes(load_rgb_float(args.white), load_rgb_float(args.black))
    rgba, _, stats = solve_alpha_and_color(white, black)

    passed = stats["drift"] <= args.max_drift
    written = bool(passed or args.save_on_fail)
    if written:
        save_rgba(rgba, args.out)
    stats["passed"] = passed
    stats["written"] = written
    stats["max_drift"] = args.max_drift
    stats["out"] = str(args.out)
    print(json.dumps(stats, indent=2))
    return 0 if passed else 2


if __name__ == "__main__":
    sys.exit(main())
