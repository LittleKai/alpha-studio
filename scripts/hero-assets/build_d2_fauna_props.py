#!/usr/bin/env python3
"""Extract 6 ultra-clean hand-painted Japanese watercolor fauna WebPs from Banana 3 white-background sprite sheet.

Uses border flood-fill exterior separation (preserving bright white rabbit fur & white heron plumage inside
sepia ink outlines), Guided Image Filter soft anti-aliased contours, Color Decontamination (zero white edge
fringe on Dark mode), tight bounding-box trim preserving true natural aspect ratio, and max-256px WebP output.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
from PIL import Image

WORKSPACE = Path(__file__).resolve().parents[3]
DEFAULT_INPUT = WORKSPACE / "_tmp" / "hero-diorama" / "fauna_raw" / "fauna_sheet.png"
BATCH2_INPUT = WORKSPACE / "_tmp" / "hero-diorama" / "fauna_raw" / "fauna_sheet_batch2.png"
BATCH3_INPUT = WORKSPACE / "_tmp" / "hero-diorama" / "fauna_raw" / "fauna_sheet_batch3.png"
OUT_DIR = WORKSPACE / "alpha-studio" / "public" / "images" / "hero-layered" / "fauna"
QC_DIR = WORKSPACE / "_tmp" / "hero-diorama" / "qc"

FAUNA_BATCHES: Dict[int, List[Tuple[int, int, str]]] = {
    1: [
        (0, 0, "cat"),
        (0, 1, "shiba"),
        (0, 2, "rabbit"),
        (1, 0, "squirrel"),
        (1, 1, "deer"),
        (1, 2, "heron"),
    ],
    2: [
        (0, 0, "frog"),
        (0, 1, "hedgehog"),
        (0, 2, "snow-fox"),
        (1, 0, "red-fox"),
        (1, 1, "turtle"),
        (1, 2, "owl"),
    ],
    3: [
        (0, 0, "mandarin-duck"),
        (0, 1, "kingfisher"),
        (0, 2, "tanuki"),
        (1, 0, "crane"),
        (1, 1, "snow-monkey"),
        (1, 2, "otter"),
    ],
}


def fast_guided_filter_gray(guide_gray: np.ndarray, src: np.ndarray, radius: int = 4, eps: float = 0.002) -> np.ndarray:
    I = guide_gray.astype(np.float32)
    p = src.astype(np.float32)
    k = (2 * radius + 1, 2 * radius + 1)
    mean_I = cv2.boxFilter(I, -1, k)
    mean_p = cv2.boxFilter(p, -1, k)
    mean_Ip = cv2.boxFilter(I * p, -1, k)
    cov_Ip = mean_Ip - mean_I * mean_p
    mean_II = cv2.boxFilter(I * I, -1, k)
    var_I = mean_II - mean_I * mean_I
    a = cov_Ip / (var_I + eps)
    b = mean_p - a * mean_I
    mean_a = cv2.boxFilter(a, -1, k)
    mean_b = cv2.boxFilter(b, -1, k)
    return np.clip(mean_a * I + mean_b, 0.0, 1.0)


def extract_white_bg_cell(cell_bgr: np.ndarray, max_edge: int = 256) -> Image.Image:
    """Extract foreground sprite cleanly from solid #FFFFFF background without punching holes inside white fur."""
    h, w = cell_bgr.shape[:2]
    # Estimate pure background color from outer 6px frame
    border_pixels = np.concatenate(
        [
            cell_bgr[:6, :, :].reshape(-1, 3),
            cell_bgr[-6:, :, :].reshape(-1, 3),
            cell_bgr[:, :6, :].reshape(-1, 3),
            cell_bgr[:, -6:, :].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_bgr = np.median(border_pixels, axis=0).astype(np.float32)

    # Distance from white/neutral paper background in RGB + HSV saturation
    diff = np.linalg.norm(cell_bgr.astype(np.float32) - bg_bgr[None, None, :], axis=2)
    hsv = cv2.cvtColor(cell_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    is_bg_cand = ((diff < 22.0) & (hsv[:, :, 1] < 26.0)).astype(np.uint8)

    # Flood-fill ONLY background components touching any cell border -> keeps interior white fur/feathers 100% solid!
    # Also allow small near-white gaps inside closed legs (for deer/heron legs) if connected via thin openings,
    # Wait: keep 1px frame at all 4 sides forced background first so border flood-fill reaches everything outside contour
    is_bg_cand[0, :] = 1
    is_bg_cand[-1, :] = 1
    is_bg_cand[:, 0] = 1
    is_bg_cand[:, -1] = 1
    _, bg_labels = cv2.connectedComponents(is_bg_cand, connectivity=4)
    ext_bg = (bg_labels == bg_labels[0, 0]).astype(np.uint8)
    fg_bin = (1 - ext_bg).astype(np.uint8)

    # Keep main subject component(s) > 1% of largest foreground component (drops tiny paper dust specks)
    num_fg, fg_labels, fg_stats, _ = cv2.connectedComponentsWithStats(fg_bin, connectivity=8)
    if num_fg <= 1:
        raise RuntimeError("No foreground pixels detected inside fauna cell")
    areas = fg_stats[1:, cv2.CC_STAT_AREA]
    max_area = float(areas.max())
    kept = np.zeros_like(fg_bin)
    for lbl in range(1, num_fg):
        if fg_stats[lbl, cv2.CC_STAT_AREA] >= max(24, int(max_area * 0.015)):
            kept[fg_labels == lbl] = 1

    # Soft anti-aliased edge transition via Guided Filter + distance-based decontamination
    sure_fg = cv2.erode(kept, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))).astype(np.float32)
    outside_bg = cv2.erode(1 - kept, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    guide = cv2.cvtColor(cell_bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    guided = fast_guided_filter_gray(guide, kept.astype(np.float32), radius=3, eps=0.002)

    alpha = np.where(sure_fg > 0.5, 1.0, guided)
    alpha = np.where(outside_bg > 0, 0.0, alpha)
    alpha = np.clip((alpha - 0.06) / 0.90, 0.0, 1.0)
    alpha = cv2.GaussianBlur(alpha, (0, 0), 0.5)

    # Color decontamination near outer fringe: linear de-premultiplication against bg_rgb
    fg_rgb = cv2.cvtColor(cell_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
    # Use classic linear de-premultiplication against bg_rgb blended softly with interior watercolor pigment
    bg_rgb = bg_bgr[::-1][None, None, :]
    a3 = alpha[:, :, None]
    decont = np.clip((fg_rgb - (1.0 - a3) * bg_rgb) / np.maximum(a3, 0.30), 0.0, 255.0)
    edge_w = np.clip((0.92 - a3) / 0.45, 0.0, 1.0) * np.clip((a3 - 0.05) / 0.25, 0.0, 1.0) * 0.80
    clean_rgb = np.clip(fg_rgb * (1.0 - edge_w) + decont * edge_w, 0, 255).astype(np.uint8)
    a_u8 = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    clean_rgb[a_u8 < 3] = 0

    # Tightly crop bounding box with 6px transparent pad
    ys, xs = np.where(a_u8 > 8)
    if ys.size == 0:
        raise RuntimeError("No opaque pixels remaining after alpha matting")
    y0, y1 = max(0, int(ys.min()) - 6), min(h, int(ys.max()) + 7)
    x0, x1 = max(0, int(xs.min()) - 6), min(w, int(xs.max()) + 7)
    cropped = Image.fromarray(np.dstack([clean_rgb[y0:y1, x0:x1], a_u8[y0:y1, x0:x1]]), mode="RGBA")
    cropped.thumbnail((max_edge, max_edge), Image.Resampling.LANCZOS)
    return cropped


def detect_grid_splits(sheet_bgr: np.ndarray) -> Tuple[List[int], List[int]]:
    """Find cleanest pure-white horizontal & vertical gutter valleys separating the 3x2 fauna sprites."""
    h, w = sheet_bgr.shape[:2]
    gray = cv2.cvtColor(sheet_bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    ink = np.maximum(0.0, 246.0 - gray)
    row_energy = cv2.GaussianBlur(ink.mean(axis=1)[:, None], (1, 15), 4.0).ravel()
    col_energy = cv2.GaussianBlur(ink.mean(axis=0)[None, :], (15, 1), 4.0).ravel()

    # Single horizontal split near center band [0.40..0.60]
    y_band = slice(int(h * 0.40), int(h * 0.60))
    y_mid = int(h * 0.40) + int(np.argmin(row_energy[y_band]))

    # Two vertical splits near [0.25..0.42] and [0.58..0.75]
    x1_band = slice(int(w * 0.25), int(w * 0.42))
    x2_band = slice(int(w * 0.58), int(w * 0.75))
    x1 = int(w * 0.25) + int(np.argmin(col_energy[x1_band]))
    x2 = int(w * 0.58) + int(np.argmin(col_energy[x2_band]))
    return [0, y_mid, h], [0, x1, x2, w]


def main() -> int:
    parser = argparse.ArgumentParser(description="Extract 6 watercolor fauna WebPs from Banana 3 sheet.")
    parser.add_argument("--batch", type=int, choices=[1, 2, 3], default=1)
    parser.add_argument("--input", type=Path, default=None)
    parser.add_argument("--max-edge", type=int, default=256)
    args = parser.parse_args()

    batch_inputs = {1: DEFAULT_INPUT, 2: BATCH2_INPUT, 3: BATCH3_INPUT}
    batch_qcs = {
        1: "v6_fauna_cutouts_qc.png",
        2: "v6_fauna_batch2_qc.png",
        3: "v6_fauna_batch3_qc.png",
    }
    input_path = args.input or batch_inputs[args.batch]
    qc_out = QC_DIR / batch_qcs[args.batch]
    fauna_slots = FAUNA_BATCHES[args.batch]

    sheet = cv2.imread(str(input_path), cv2.IMREAD_COLOR)
    if sheet is None:
        raise FileNotFoundError(f"Cannot read fauna sheet: {input_path}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    qc_out.parent.mkdir(parents=True, exist_ok=True)

    y_splits, x_splits = detect_grid_splits(sheet)
    print(f"Batch {args.batch} grid splits y={y_splits} x={x_splits}")

    qc_cards: List[Tuple[str, Image.Image]] = []
    total_bytes = 0

    for row, col, name in fauna_slots:
        cell = sheet[y_splits[row] : y_splits[row + 1], x_splits[col] : x_splits[col + 1]]
        sprite = extract_white_bg_cell(cell, max_edge=args.max_edge)
        out_path = OUT_DIR / f"l-fauna-{name}.webp"
        sprite.save(out_path, "WEBP", quality=86, method=6)
        sz = out_path.stat().st_size
        total_bytes += sz
        print(f"  {out_path.name}: {sprite.width}x{sprite.height} ({sz / 1024:.1f} KB)")
        qc_cards.append((name, sprite))

    # Render side-by-side Light (#f4efe4) + Dark (#0c1b2e) QC contact sheet (3x2 grid per half)
    card_s = 280
    qc_w, qc_h = card_s * 3, card_s * 4
    qc = Image.new("RGB", (qc_w, qc_h), (244, 239, 228))
    dark_bg = Image.new("RGB", (qc_w, card_s * 2), (12, 27, 46))
    qc.paste(dark_bg, (0, card_s * 2))

    for i, (_, sp) in enumerate(qc_cards):
        r, c = i // 3, i % 3
        dx = c * card_s + (card_s - sp.width) // 2
        dy_l = r * card_s + (card_s - sp.height) // 2
        dy_d = (r + 2) * card_s + (card_s - sp.height) // 2
        qc.paste(sp, (dx, dy_l), sp)
        qc.paste(sp, (dx, dy_d), sp)

    qc.save(qc_out, "PNG")
    print(f"Total batch-{args.batch} fauna bundle: {total_bytes / 1024:.1f} KB | QC -> {qc_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
