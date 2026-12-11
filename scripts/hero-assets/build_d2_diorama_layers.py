#!/usr/bin/env python3
"""Build Ultra-Clean 17-Layer Pure Object-Level Single Living Diorama (D2 V3) WebP assets (Light & Dark, 2K + -sm).

Inputs (all pixel-locked 2720x1530 plates):
  - Stage 0 (Master):            _tmp/hero-diorama/clean/d2_{light,dark}.png
  - Stage 1A (No desk/boat):     _tmp/hero-diorama/clean/d2_bg_{light,dark}.png
  - Stage 1B (No canopy/fg):     _tmp/hero-diorama/peel_locked/p1_{light,dark}.png
  - Stage 1C (No boat shed):     _tmp/hero-diorama/peel_locked/p1_pier_only_{light,dark}.png
  - Stage 2 (No bridge/dock):    _tmp/hero-diorama/peel_locked/p2_{light,dark}.png
  - Stage 2B (No house ONLY):    _tmp/hero-diorama/peel_locked/p2_house_only_{light,dark}.png
  - Stage 3 (No studio/left):    _tmp/hero-diorama/peel_locked/p3_{light,dark}.png
  - Stage 3B (No 3 hill trees):  _tmp/hero-diorama/peel_locked/p3_no_hilltrees_{light,dark}.png
  - Stage 4 (Sky+mountains):     _tmp/hero-diorama/peel_raw/p4_{light,dark}_clean.png

Outputs -> alpha-studio/public/images/hero-layered/{light,dark}/diorama/ (19 files x 2 tiers):
  - l0-sky{,-sm}.webp         (0.00) Pale atmospheric sky & distant misty mountains (opaque RGB)
  - l1-valley{,-sm}.webp      (0.00) Midground autumn forest ridge, terraces, 2-tier waterfall & unobstructed river (RGBA)
  - l-fx-mask{,-sm}.webp      (0.00) R=strict river water, G=2-tier waterfall, B=distant far-ridge background tree sway
  - l1b-cliffpine{,-sm}.webp  (0.00) Isolated iconic twisted pine perched atop waterfall cliff (RGBA, wind-sway)
  - l1c-ginkgo{,-sm}.webp     (0.00) Isolated golden-yellow ginkgo tree behind studio (RGBA, wind-sway)
  - l1d-tallpine{,-sm}.webp   (0.00) Isolated tall dark-green spruce/pine beside ginkgo (RGBA, wind-sway)
  - l2a-redmaple{,-sm}.webp   (0.00) Isolated red autumn maple tree behind studio left eaves (RGBA, wind-sway)
  - l2b-terrace{,-sm}.webp    (0.00) Stone retaining terrace, potted bonsai & garden lanterns (RGBA)
  - l3-studio{,-sm}.webp      (0.00) 100% PURE cedar-and-glass studio house ONLY — zero trees, zero grass, zero bonsai (RGBA)
  - l3-glow{,-sm}.webp        (0.00) Additive emissive interior studio lamps locked strictly to L3 pure studio house
  - l4a-leftmaple{,-sm}.webp  (0.00) Isolated far-left red autumn maple tree (RGBA, wind-sway)
  - l4b-leftpine{,-sm}.webp   (0.00) Left twisted pine tree, trail boulder & wooden picket fence (RGBA, crown wind-sway)
  - l5-bridge{,-sm}.webp      (0.00) 100% PURE arched wooden bridge ONLY — zero grass clumps, open baluster gaps (RGBA)
  - l6b-boatshed{,-sm}.webp   (0.00) Covered wooden boat shed, stone staircase & right garden lantern (RGBA)
  - l6a-pier{,-sm}.webp       (0.14) 100% PURE wooden pier/dock & pilings with subtle water contact shadow (RGBA)
  - l7-boat{,-sm}.webp        (0.16) Moored wooden rowboat & mooring rope (RGBA)
  - l8-reeds{,-sm}.webp       (0.50) Foreground river-edge mossy boulders, tall reeds & corner autumn shrubs (RGBA)
  - l9-canopy{,-sm}.webp      (0.82) Overhanging upper-right crimson/gold maple tree & trunk (RGBA, wind-sway)
  - l10-desk{,-sm}.webp       (0.96) Bottom-left drafting desk, blueprint scroll, compass, palette & teacup (RGBA)
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any, Dict, List, Tuple

import cv2
import numpy as np
from PIL import Image, ImageDraw

WORKSPACE = Path(__file__).resolve().parents[3]
CLEAN_DIR = WORKSPACE / "_tmp" / "hero-diorama" / "clean"
PEEL_LOCKED = WORKSPACE / "_tmp" / "hero-diorama" / "peel_locked"
PEEL_RAW = WORKSPACE / "_tmp" / "hero-diorama" / "peel_raw"
QC_DIR = WORKSPACE / "_tmp" / "hero-diorama" / "qc"
OUT_ROOT = WORKSPACE / "alpha-studio" / "public" / "images" / "hero-layered"

W_2K, H_2K = 2560, 1440
W_SM, H_SM = 1280, 720


def load_2k_bgr(path: Path) -> np.ndarray:
    im = Image.open(path).convert("RGB").resize((W_2K, H_2K), Image.Resampling.LANCZOS)
    return cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR)


def poly_mask(points_norm: List[Tuple[float, float]], h: int = H_2K, w: int = W_2K) -> np.ndarray:
    pts = np.array([[int(round(x * w)), int(round(y * h))] for x, y in points_norm], dtype=np.int32)
    m = np.zeros((h, w), dtype=np.uint8)
    cv2.fillPoly(m, [pts], 255)
    return m


def lab_delta(bgr_a: np.ndarray, bgr_b: np.ndarray) -> np.ndarray:
    lab_a = cv2.cvtColor(bgr_a, cv2.COLOR_BGR2LAB).astype(np.float32)
    lab_b = cv2.cvtColor(bgr_b, cv2.COLOR_BGR2LAB).astype(np.float32)
    diff = lab_a - lab_b
    return np.sqrt(diff[:, :, 0] ** 2 * 1.15 + diff[:, :, 1] ** 2 + diff[:, :, 2] ** 2)


def fast_guided_filter_gray(guide_gray: np.ndarray, src: np.ndarray, radius: int = 8, eps: float = 1e-3) -> np.ndarray:
    """Fast box-filter Guided Image Filter (He et al. 2013) preserving crisp ink/watercolor edges."""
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


def dual_theme_matte(
    fg_light: np.ndarray,
    bg_light: np.ndarray,
    fg_dark: np.ndarray,
    bg_dark: np.ndarray,
    roi_u8: np.ndarray,
    *,
    lo_thresh: float = 9.0,
    hi_thresh: float = 24.0,
    min_area_ratio: float = 0.00018,
    close_k: int = 5,
    open_k: int = 3,
    fill_holes: bool = True,
    guide_radius: int = 6,
    guide_eps: float = 0.002,
    edge_feather: float = 0.7,
) -> np.ndarray:
    """Dual-theme Lab diff + automatic trimap + guided edge refinement for ultra-clean alpha mattes."""
    h, w = roi_u8.shape
    roi_f = (roi_u8 > 127).astype(np.float32)
    roi_soft = cv2.GaussianBlur(roi_f, (0, 0), 3.0)

    d_l = lab_delta(fg_light, bg_light)
    d_d = lab_delta(fg_dark, bg_dark)
    d_comb = np.maximum(d_l, d_d * 1.08) * roi_f
    d_sm = cv2.GaussianBlur(d_comb, (3, 3), 0.7)

    core = (d_sm >= hi_thresh).astype(np.uint8)
    if open_k >= 3:
        core = cv2.morphologyEx(core, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (open_k, open_k)))
    if close_k >= 3:
        core = cv2.morphologyEx(core, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close_k, close_k)))

    num_l, labels, stats, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
    min_px = int(h * w * min_area_ratio)
    kept = np.zeros_like(core)
    for lbl in range(1, num_l):
        if stats[lbl, cv2.CC_STAT_AREA] >= min_px:
            kept[labels == lbl] = 1

    if fill_holes:
        inv = (1 - kept).astype(np.uint8)
        n_h, h_labels, h_stats, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
        for lbl in range(1, n_h):
            x, y, bw, bh, area = h_stats[lbl]
            touches_border = (x == 0) or (y == 0) or (x + bw >= w) or (y + bh >= h)
            if not touches_border and area < int(h * w * 0.015):
                kept[h_labels == lbl] = 1

    allow_band = cv2.dilate(kept, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    raw_alpha = np.clip((d_sm - lo_thresh) / max(1.0, hi_thresh - lo_thresh), 0.0, 1.0) * allow_band.astype(np.float32)

    sure_fg = cv2.erode(kept, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))).astype(np.float32)
    guide = cv2.cvtColor(fg_light, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    refined = fast_guided_filter_gray(guide, raw_alpha, radius=guide_radius, eps=guide_eps)

    alpha = np.maximum(sure_fg, refined) * roi_soft
    alpha = np.clip((alpha - 0.06) / 0.88, 0.0, 1.0)
    if edge_feather > 0:
        alpha = cv2.GaussianBlur(alpha, (0, 0), edge_feather)
        alpha = np.maximum(sure_fg * roi_soft, alpha)
    return np.clip(alpha, 0.0, 1.0)


def decontaminate_rgba(fg_bgr: np.ndarray, bg_bgr: np.ndarray, alpha: np.ndarray) -> Image.Image:
    """Premultiplication-safe Foreground Color Decontamination erasing background halo on fine edges."""
    fg_rgb = cv2.cvtColor(fg_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
    bg_rgb = cv2.cvtColor(bg_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
    a = np.clip(alpha, 0.0, 1.0)[:, :, None]

    a_safe = np.maximum(a, 0.28)
    decont = np.clip((fg_rgb - (1.0 - a) * bg_rgb) / a_safe, 0.0, 255.0)
    edge_w = np.clip((0.92 - a) / 0.45, 0.0, 1.0) * np.clip((a - 0.08) / 0.25, 0.0, 1.0) * 0.65
    clean_rgb = np.clip(fg_rgb * (1.0 - edge_w) + decont * edge_w, 0, 255).astype(np.uint8)

    a_u8 = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    clean_rgb[a_u8 < 2] = 0
    return Image.fromarray(np.dstack([clean_rgb, a_u8]), mode="RGBA")


def build_l0_sky(p4_raw: np.ndarray, master: np.ndarray) -> np.ndarray:
    """Spotless far sky + distant misty mountain plate (locks upper-left copy sky to master)."""
    h, w = master.shape[:2]
    keep = np.zeros((h, w), dtype=np.float32)
    pts = np.array([[0, 0], [int(w * 0.34), 0], [int(w * 0.28), int(h * 0.26)], [0, int(h * 0.26)]], dtype=np.int32)
    cv2.fillPoly(keep, [pts], 1.0)
    keep = cv2.GaussianBlur(keep, (0, 0), 26.0)
    comp = master.astype(np.float32) * keep[:, :, None] + p4_raw.astype(np.float32) * (1.0 - keep[:, :, None])
    return np.clip(comp, 0, 255).astype(np.uint8)


def build_l1_valley_alpha(
    p3_light: np.ndarray,
    l0_light: np.ndarray,
    p3_dark: np.ndarray,
    l0_dark: np.ndarray,
) -> np.ndarray:
    """Cut out the midground autumn mountain forest, terraced slopes, 2-tier waterfall & river against L0 sky/mountains."""
    h, w = p3_light.shape[:2]
    d_l = lab_delta(p3_light, l0_light)
    d_d = lab_delta(p3_dark, l0_dark)
    d_comb = np.maximum(d_l, d_d * 1.05)

    hsv_l = cv2.cvtColor(p3_light, cv2.COLOR_BGR2HSV).astype(np.float32)
    s_l, v_l = hsv_l[:, :, 1], hsv_l[:, :, 2]
    y_norm = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    is_upper_sky = (y_norm < 0.38) & (v_l >= 188) & (s_l <= 46)

    floor_solid = np.zeros((h, w), dtype=np.uint8)
    floor_solid[int(h * 0.45):, :] = 1

    d_sm = cv2.GaussianBlur(d_comb, (5, 5), 1.2)
    fg = ((d_sm >= 13.0) & (~is_upper_sky)).astype(np.uint8)
    far_left_peak = poly_mask([(0.00, 0.00), (0.42, 0.00), (0.32, 0.25), (0.18, 0.34), (0.00, 0.28)])
    fg[far_left_peak > 127] = 0
    fg = np.maximum(fg, floor_solid)

    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    num_l, labels, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    kept = np.zeros_like(fg)
    for lbl in range(1, num_l):
        _, y, _, bh, area = stats[lbl]
        if y + bh >= h - 5 and area > int(h * w * 0.10):
            kept[labels == lbl] = 1

    inv = (1 - kept).astype(np.uint8)
    n_h, h_labels, h_stats, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
    for lbl in range(1, n_h):
        _, y, _, _, area = h_stats[lbl]
        if y > 0 and area < int(h * w * 0.01):
            kept[h_labels == lbl] = 1

    guide = cv2.cvtColor(p3_light, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    soft_edge = fast_guided_filter_gray(guide, kept.astype(np.float32), radius=8, eps=0.003)
    sure_fg = cv2.erode(kept, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))).astype(np.float32)
    alpha = np.maximum(sure_fg, soft_edge)
    alpha[int(h * 0.48):, :] = 1.0
    return np.clip(cv2.GaussianBlur(alpha, (0, 0), 1.2), 0.0, 1.0)


def strip_grass_from_bridge(alpha_raw: np.ndarray, p1_light: np.ndarray) -> np.ndarray:
    """Strip green/olive grass & pale stone clumps adhering to bridge abutment feet while keeping 100% cedar wood & ink."""
    h, w = alpha_raw.shape
    hsv = cv2.cvtColor(p1_light, cv2.COLOR_BGR2HSV).astype(np.float32)
    h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    b_ch, g_ch, r_ch = (
        p1_light[:, :, 0].astype(np.float32),
        p1_light[:, :, 1].astype(np.float32),
        p1_light[:, :, 2].astype(np.float32),
    )

    # Bridge abutment zones (left foot x < 0.235, right foot x > 0.390, plus bottom skirt under ends)
    xx = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
    yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    foot_zone = ((xx < 0.235) | (xx > 0.392) | (yy > 0.692))

    # Grass/foliage/moss is olive/green (H 24..88, G >= R - 6) or pale beige dirt (S < 32, V > 165)
    is_grass_or_dirt = (
        ((h_ch >= 24) & (h_ch <= 92) & (s_ch >= 24) & (g_ch >= r_ch - 6) & (v_ch >= 52))
        | ((s_ch <= 28) & (v_ch >= 158) & (g_ch >= b_ch - 4))
    )
    # Protect dark ink outlines (v < 65) and warm cedar wood tones (H <= 21 and R > G + 8)
    is_wood_or_ink = (v_ch < 65) | (((h_ch <= 21) | (h_ch >= 165)) & (r_ch >= g_ch + 6))

    remove_mask = (foot_zone & is_grass_or_dirt & (~is_wood_or_ink)).astype(np.uint8)
    # Dilate removal slightly into soft grass fringes, then feather cleanly
    remove_mask = cv2.morphologyEx(remove_mask, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    remove_f = cv2.GaussianBlur(remove_mask.astype(np.float32), (0, 0), 1.6)
    cleaned = np.clip(alpha_raw * (1.0 - remove_f), 0.0, 1.0)

    # Keep only the main contiguous bridge structure (drops detached grass specks!)
    core = (cleaned > 0.35).astype(np.uint8)
    core = cv2.morphologyEx(core, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    num_l, labels, stats, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
    kept = np.zeros_like(core)
    for lbl in range(1, num_l):
        if stats[lbl, cv2.CC_STAT_AREA] >= int(h * w * 0.002):
            kept[labels == lbl] = 1
    allow = cv2.dilate(kept, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    return np.clip(cleaned * cv2.GaussianBlur(allow.astype(np.float32), (0, 0), 1.5), 0.0, 1.0)


def build_fx_mask_v2(p3_light_bgr: np.ndarray) -> np.ndarray:
    """Build 3-channel FX mask on L1:
      - R: STRICT unobstructed river water ONLY (0 stones, 0 grass, 0 hills)
      - G: 2-tier cascading waterfall ONLY
      - B: ROOT-ANCHORED CROWN-ONLY distant hillside tree sway (0 hills, 0 terraced fields, 0 trunks, 0 rocks!)
           Each distant tree crown gets a vertical cantilever ramp (0.0 at base -> 1.0 at treetop).
    """
    h, w = p3_light_bgr.shape[:2]
    hsv = cv2.cvtColor(p3_light_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    b_ch, g_ch, r_ch = (
        p3_light_bgr[:, :, 0].astype(np.float32),
        p3_light_bgr[:, :, 1].astype(np.float32),
        p3_light_bgr[:, :, 2].astype(np.float32),
    )
    yy_idx = np.indices((h, w))[0]
    y_norm = yy_idx.astype(np.float32) / float(h)

    # ── R channel: STRICT unobstructed river water
    river_roi = poly_mask([
        (0.18, 0.62), (0.43, 0.61), (0.47, 0.68), (0.55, 0.75),
        (0.66, 0.80), (0.80, 0.83), (0.98, 0.86), (1.00, 1.00),
        (0.00, 1.00), (0.00, 0.87), (0.14, 0.83), (0.21, 0.78),
        (0.24, 0.71),
    ])
    cool_water = (
        (h_ch >= 65) & (h_ch <= 125) & (v_ch >= 72) & (b_ch >= r_ch - 10) & (g_ch >= r_ch - 4)
    ) | (
        (s_ch <= 44) & (v_ch >= 140) & (b_ch >= r_ch - 14)
    ) | (
        (yy_idx >= int(h * 0.855)) & (h_ch >= 52) & (h_ch <= 125) & (v_ch >= 54) & (g_ch >= r_ch - 8)
    )
    not_rock_or_grass = ~((h_ch >= 14) & (h_ch <= 52) & (s_ch >= 46))
    not_dark_boulder = (v_ch >= 96) | (yy_idx >= int(h * 0.865))

    water_bin = (cool_water & not_rock_or_grass & not_dark_boulder).astype(np.uint8) * (river_roi > 127).astype(np.uint8)
    water_bin = cv2.morphologyEx(water_bin, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    water_bin = cv2.morphologyEx(water_bin, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
    num_w, w_lbl, w_stats, _ = cv2.connectedComponentsWithStats(water_bin, connectivity=8)
    water_clean = np.zeros_like(water_bin)
    for lbl in range(1, num_w):
        if w_stats[lbl, cv2.CC_STAT_AREA] >= int(h * w * 0.008):
            water_clean[w_lbl == lbl] = 1
    water_clean = cv2.erode(water_clean, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    r_f = cv2.GaussianBlur(water_clean.astype(np.float32), (17, 17), 5.0)

    # ── G channel: 2-tier cascading white/cyan waterfall ONLY
    fall_upper = poly_mask([(0.445, 0.285), (0.498, 0.285), (0.478, 0.450), (0.422, 0.450)])
    fall_lower = poly_mask([(0.342, 0.445), (0.438, 0.445), (0.415, 0.625), (0.332, 0.625)])
    fall_roi = cv2.bitwise_or(fall_upper, fall_lower)
    is_foam = ((v_ch >= 168) & (s_ch <= 78) & (b_ch >= r_ch - 14)).astype(np.uint8) * (fall_roi > 127).astype(np.uint8)
    is_foam = cv2.morphologyEx(is_foam, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    is_foam = cv2.morphologyEx(is_foam, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    g_f = cv2.GaussianBlur(is_foam.astype(np.float32), (11, 11), 3.0)
    r_f = np.clip(r_f * (1.0 - g_f * 0.75), 0.0, 1.0)

    # ── B channel: STRICT ROOT-ANCHORED CROWN-ONLY FAR BACKGROUND HILLSIDE TREE SWAY
    # Note: Iconic cliff pine, yellow ginkgo, and tall green pine are now isolated layers (l1b/l1c/l1d) with
    # dedicated WIND_SWAY_FRAG shaders, so channel B only drives far distant background ridge crowns!
    crown_specs: List[Tuple[List[Tuple[float, float]], float, float, float, str]] = [
        # 1) Far-left distant pine treeline strictly ABOVE terraced fields (y < 0.35!)
        ([(0.00, 0.16), (0.14, 0.21), (0.20, 0.33), (0.00, 0.34)], 0.17, 0.34, 0.78, "pine"),
        # 2) Upper-right distant autumn & pine hillside forest crowns (strictly above ground y < 0.45)
        ([(0.725, 0.00), (1.00, 0.00), (1.00, 0.44), (0.735, 0.43)], 0.02, 0.44, 0.85, "foliage"),
        # 3) High distant mountain treeline behind waterfall cliff (x=0.51..0.73, y=0.00..0.22)
        ([(0.51, 0.00), (0.73, 0.00), (0.73, 0.21), (0.51, 0.23)], 0.01, 0.22, 0.72, "foliage"),
    ]

    b_f = np.zeros((h, w), dtype=np.float32)
    not_sky = ~((v_ch >= 205) & (s_ch <= 40))
    not_trunk = ~((h_ch >= 8) & (h_ch <= 24) & (s_ch <= 85) & (v_ch <= 135))

    for pts, y_top, y_base, strength, mode in crown_specs:
        roi = (poly_mask(pts) > 127)
        if mode == "pine":
            fol = (h_ch >= 32) & (h_ch <= 98) & (s_ch >= 26) & (v_ch <= 198)
        elif mode == "autumn":
            fol = (((h_ch <= 36) | (h_ch >= 162)) & (s_ch >= 52) & (v_ch >= 115) & (v_ch <= 250))
        else:
            fol = not_sky & (s_ch >= 28) & (v_ch <= 235)

        m = (roi & fol & not_sky & not_trunk).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        # Feather ROI polygon softly + apply vertical cantilever height ramp (0 at base -> 1 at treetop)
        roi_soft = cv2.GaussianBlur(roi.astype(np.float32), (31, 31), 9.0)
        ramp = np.clip((y_base - y_norm) / max(0.02, y_base - y_top), 0.0, 1.0) ** 1.4
        soft = cv2.GaussianBlur(m.astype(np.float32), (17, 17), 5.0) * roi_soft * ramp * strength
        b_f = np.maximum(b_f, soft)

    # Guarantee ZERO B-sway anywhere near waterfall or river
    b_f = np.clip(b_f * (1.0 - np.maximum(r_f, g_f)), 0.0, 1.0)

    return np.dstack([
        np.clip(r_f * 255.0, 0, 255).astype(np.uint8),
        np.clip(g_f * 255.0, 0, 255).astype(np.uint8),
        np.clip(b_f * 255.0, 0, 255).astype(np.uint8),
    ])


def extract_pure_studio_glow(studio_bgr: np.ndarray, studio_alpha: np.ndarray, theme: str) -> np.ndarray:
    """Emissive interior studio pendant lamps locked strictly to L3 pure studio house footprint."""
    hsv = cv2.cvtColor(studio_bgr, cv2.COLOR_BGR2HSV).astype(np.float32)
    h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

    if theme == "dark":
        warm = ((h_ch >= 6) & (h_ch <= 36) & (v_ch >= 135) & (s_ch >= 52)).astype(np.float32)
        mask = np.clip((v_ch - 120.0) / 115.0, 0.0, 1.0) * warm
    else:
        warm = ((h_ch >= 12) & (h_ch <= 34) & (v_ch >= 210) & (s_ch >= 52)).astype(np.float32)
        mask = np.clip((v_ch - 205.0) / 48.0, 0.0, 1.0) * warm * 0.55

    st_dil = cv2.dilate((studio_alpha > 0.1).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    st_soft = cv2.GaussianBlur(st_dil.astype(np.float32), (0, 0), 9.0)
    mask *= st_soft

    core = studio_bgr.astype(np.float32) * mask[:, :, None]
    bloom_sm = cv2.GaussianBlur(core, (0, 0), 14.0)
    bloom_lg = cv2.GaussianBlur(core, (0, 0), 30.0)
    return np.clip(core * 0.85 + bloom_sm * 0.55 + bloom_lg * 0.30, 0, 255).astype(np.uint8)


def save_pair(im: Image.Image, out_dir: Path, stem: str, quality: int = 84) -> Tuple[int, int]:
    p2k = out_dir / f"{stem}.webp"
    psm = out_dir / f"{stem}-sm.webp"
    im.save(p2k, "WEBP", quality=quality, method=6)
    im.resize((W_SM, H_SM), Image.Resampling.LANCZOS).save(psm, "WEBP", quality=max(75, quality - 3), method=6)
    return p2k.stat().st_size, psm.stat().st_size


def checker_tile(im: Image.Image, label: str, tw: int = 480, th: int = 270) -> Image.Image:
    thumb = im.resize((tw, th), Image.Resampling.LANCZOS)
    arr = np.array(thumb)
    yy, xx = np.indices((th, tw))
    chk = (((yy // 12) + (xx // 12)) % 2 == 0)
    bg = np.where(chk[:, :, None], np.array([212, 220, 228]), np.array([148, 160, 172])).astype(np.float32)
    if arr.shape[2] == 4:
        a = arr[:, :, 3:4].astype(np.float32) / 255.0
        comp = arr[:, :, :3].astype(np.float32) * a + bg * (1.0 - a)
    else:
        comp = arr.astype(np.float32)
    out = Image.fromarray(comp.clip(0, 255).astype(np.uint8), mode="RGB")
    draw = ImageDraw.Draw(out)
    draw.rectangle([6, 6, 6 + len(label) * 8 + 14, 28], fill=(10, 18, 30))
    draw.text((13, 11), label, fill=(240, 248, 255))
    return out


def crop_checker(im: Image.Image, box_norm: Tuple[float, float, float, float], label: str, tw: int = 640, th: int = 360) -> Image.Image:
    x0, y0, x1, y1 = box_norm
    crop = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
    return checker_tile(crop, label, tw, th)


def alpha_over(dst_rgb: np.ndarray, layer_rgba: Image.Image) -> np.ndarray:
    arr = np.array(layer_rgba).astype(np.float32)
    a = arr[:, :, 3:4] / 255.0
    return dst_rgb * (1.0 - a) + arr[:, :, :3] * a


def split_ginkgo_and_tallpine(
    a_pair: np.ndarray,
    p3_light: np.ndarray,
) -> Tuple[np.ndarray, np.ndarray]:
    """Cleanly partition the touching yellow ginkgo (left/front) & tall dark green pine (right/behind).

    Geometry in p3_light:
      - Ginkgo crown: x in [0.542..0.678], y in [0.155..0.440]; trunk at x in [0.605..0.625], y in [0.43..0.555].
      - Tall pine spire: x in [0.652..0.735], y in [0.095..0.240]; body x in [0.636..0.736], trunk x in [0.672..0.692], y in [0.42..0.545].
      - True branch contact is ONLY inside x in [0.634..0.682], y in [0.235..0.440], where yellow ginkgo leaves
        have bright warm yellow color (H <= 31, R > G + 10, V >= 125) vs dark spruce green needles!
    """
    h, w = a_pair.shape
    xx = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
    yy = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
    hsv = cv2.cvtColor(p3_light, cv2.COLOR_BGR2HSV).astype(np.float32)
    h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    g_ch = p3_light[:, :, 1].astype(np.float32)
    r_ch = p3_light[:, :, 2].astype(np.float32)

    # Strict non-overlap zones:
    # - Everything left of x=0.632 is 100% ginkgo
    # - Everything right of x=0.682 is 100% tall pine
    # - Top spire (y < 0.235 and x > 0.646) is 100% tall pine (ginkgo top ends around x=0.640!)
    # - Lower trunk zone (y > 0.440 and x > 0.646) is 100% tall pine (ginkgo trunk is at x~0.615!)
    is_pine_pure = (
        (xx > 0.682)
        | ((yy < 0.235) & (xx > 0.646))
        | ((yy > 0.440) & (xx > 0.646))
    )
    is_ginkgo_pure = (xx < 0.632) & (~is_pine_pure)
    in_overlap = (~is_ginkgo_pure) & (~is_pine_pure)

    # Inside the narrow middle contact box [x: 0.632..0.682, y: 0.235..0.440]:
    # Bright golden ginkgo foliage + warm twigs vs cool/dark spruce needles
    warm_ginkgo = (
        ((h_ch <= 30.0) & (r_ch >= g_ch + 10.0) & (s_ch >= 42.0) & (v_ch >= 115.0))
        | ((h_ch <= 26.0) & (r_ch >= g_ch + 16.0) & (v_ch >= 90.0))
    )
    # Dilate warm_ginkgo by 3px inside overlap to keep thin dark ink outlines of ginkgo leaves on ginkgo!
    warm_u8 = cv2.dilate(warm_ginkgo.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
    warm_u8 = cv2.morphologyEx(warm_u8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))

    ginkgo_w = np.where(is_ginkgo_pure, 1.0, np.where(is_pine_pure, 0.0, warm_u8.astype(np.float32))).astype(np.float32)
    ginkgo_w_sm = cv2.GaussianBlur(ginkgo_w, (5, 5), 1.0)
    ginkgo_w = np.where(in_overlap, ginkgo_w_sm, ginkgo_w)

    a_ginkgo = np.clip(a_pair * ginkgo_w, 0.0, 1.0)
    a_tallpine = np.clip(a_pair * (1.0 - ginkgo_w), 0.0, 1.0)

    # Keep only the main contiguous tree structure for each (drops stray edge crumbs!)
    for name_idx, arr in enumerate((a_ginkgo, a_tallpine)):
        core = (arr > 0.28).astype(np.uint8)
        core = cv2.morphologyEx(core, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        num_l, labels, stats, _ = cv2.connectedComponentsWithStats(core, connectivity=8)
        kept = np.zeros_like(core)
        for lbl in range(1, num_l):
            if stats[lbl, cv2.CC_STAT_AREA] >= int(h * w * 0.0015):
                kept[labels == lbl] = 1
        allow = cv2.GaussianBlur(
            cv2.dilate(kept, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))).astype(np.float32),
            (0, 0),
            1.5,
        )
        if name_idx == 0:
            a_ginkgo = np.clip(arr * allow, 0.0, 1.0)
        else:
            a_tallpine = np.clip(arr * allow, 0.0, 1.0)

    return a_ginkgo, a_tallpine


def main() -> int:
    global WORKSPACE, CLEAN_DIR, PEEL_LOCKED, PEEL_RAW, QC_DIR, OUT_ROOT
    parser = argparse.ArgumentParser(description="Build D2 V3 17-Layer Living Diorama WebP assets")
    parser.add_argument(
        "--workspace",
        type=Path,
        default=WORKSPACE,
        help="Workspace root containing _tmp/hero-diorama and alpha-studio/ (defaults to repo parent)",
    )
    parser.add_argument(
        "--only-poster",
        action="store_true",
        help="Composite existing shipped diorama WebP layers into opaque l0-poster{,-sm}.webp for Light & Dark",
    )
    parser.add_argument(
        "--only-hilltrees",
        action="store_true",
        help="Fast incremental update: regenerate only l1-valley, l-fx-mask, l1b-cliffpine, l1c-ginkgo, l1d-tallpine",
    )
    parser.add_argument(
        "--only-ginkgo-pine",
        action="store_true",
        help="Fastest update: regenerate only l1c-ginkgo and l1d-tallpine + hilltrees zoom QC",
    )
    parser.add_argument(
        "--only-studio",
        action="store_true",
        help="Fast update: regenerate only l3-studio and l3-glow (Light & Dark) + zoomed roof ridge QC",
    )
    args = parser.parse_args()
    WORKSPACE = args.workspace.resolve()
    CLEAN_DIR = WORKSPACE / "_tmp" / "hero-diorama" / "clean"
    PEEL_LOCKED = WORKSPACE / "_tmp" / "hero-diorama" / "peel_locked"
    PEEL_RAW = WORKSPACE / "_tmp" / "hero-diorama" / "peel_raw"
    QC_DIR = WORKSPACE / "_tmp" / "hero-diorama" / "qc"
    OUT_ROOT = WORKSPACE / "alpha-studio" / "public" / "images" / "hero-layered"

    if args.only_poster:
        layer_order = (
            "l1-valley",
            "l1b-cliffpine",
            "l1d-tallpine",
            "l1c-ginkgo",
            "l2a-redmaple",
            "l2b-terrace",
            "l3-studio",
            "l4a-leftmaple",
            "l4b-leftpine",
            "l5-bridge",
            "l6b-boatshed",
            "l6a-pier",
            "l7-boat",
            "l8-reeds",
            "l9-canopy",
            "l10-desk",
        )
        for theme in ("light", "dark"):
            out_dir = OUT_ROOT / theme / "diorama"
            base_im = Image.open(out_dir / "l0-sky.webp").convert("RGB")
            comp = np.array(base_im).astype(np.float32)
            for stem in layer_order:
                lay_im = Image.open(out_dir / f"{stem}.webp").convert("RGBA")
                comp = alpha_over(comp, lay_im)
            poster_pil = Image.fromarray(comp.clip(0, 255).astype(np.uint8), mode="RGB")
            sz2k, szsm = save_pair(poster_pil, out_dir, "l0-poster", quality=80)
            print(f"[OK] {theme}/l0-poster     : {sz2k / 1024:6.1f} KB (sm {szsm / 1024:5.1f} KB)", flush=True)
        print("D2_POSTER_COMPLETE", flush=True)
        return 0

    QC_DIR.mkdir(parents=True, exist_ok=True)

    if args.only_studio:
        p2_l, p2_d = load_2k_bgr(PEEL_LOCKED / "p2_light.png"), load_2k_bgr(PEEL_LOCKED / "p2_dark.png")
        p2h_l, p2h_d = load_2k_bgr(PEEL_LOCKED / "p2_house_only_light.png"), load_2k_bgr(PEEL_LOCKED / "p2_house_only_dark.png")
        roi_l3 = poly_mask([
            (0.520, 0.440), (0.638, 0.361), (0.641, 0.350), (0.647, 0.350),
            (0.679, 0.343), (0.680, 0.331), (0.695, 0.331), (0.696, 0.338),
            (0.822, 0.300), (0.831, 0.295), (0.837, 0.298),
            (0.946, 0.412), (0.955, 0.440), (0.945, 0.684), (0.532, 0.684),
        ])
        a_l3 = dual_theme_matte(
            p2_l, p2h_l, p2_d, p2h_d, roi_l3,
            lo_thresh=10.0, hi_thresh=23.0, min_area_ratio=0.00020, close_k=7, fill_holes=True, guide_radius=5, edge_feather=0.5,
        )
        for theme, p2, p2h in (("light", p2_l, p2h_l), ("dark", p2_d, p2h_d)):
            out_dir = OUT_ROOT / theme / "diorama"
            out_dir.mkdir(parents=True, exist_ok=True)
            im_l3 = decontaminate_rgba(p2, p2h, a_l3)
            im_l3_glow = Image.fromarray(cv2.cvtColor(extract_pure_studio_glow(p2, a_l3, theme), cv2.COLOR_BGR2RGB), mode="RGB")
            for stem, im_obj, q in (("l3-studio", im_l3, 84), ("l3-glow", im_l3_glow, 76)):
                sz2k, szsm = save_pair(im_obj, out_dir, stem, quality=q)
                print(f"[OK] {theme}/{stem:14s}: {sz2k / 1024:6.1f} KB (sm {szsm / 1024:5.1f} KB)", flush=True)
            if theme == "light":
                crop_checker(im_l3, (0.60, 0.28, 0.85, 0.44), "FIXED L3 STUDIO ROOF RIDGE & CHIMNEY", 800, 320).save(
                    QC_DIR / "debug_l3_roof_fixed.png", "PNG",
                )
        print("D2_V4_STUDIO_ROOF_FIXED", flush=True)
        return 0

    # Load all sequential locked plates (Light + Dark)
    s0_l, s0_d = load_2k_bgr(CLEAN_DIR / "d2_light.png"), load_2k_bgr(CLEAN_DIR / "d2_dark.png")
    p3_l, p3_d = load_2k_bgr(PEEL_LOCKED / "p3_light.png"), load_2k_bgr(PEEL_LOCKED / "p3_dark.png")
    p3h_l, p3h_d = load_2k_bgr(PEEL_LOCKED / "p3_no_hilltrees_light.png"), load_2k_bgr(PEEL_LOCKED / "p3_no_hilltrees_dark.png")
    p4r_l, p4r_d = load_2k_bgr(PEEL_RAW / "p4_light_clean.png"), load_2k_bgr(PEEL_RAW / "p4_dark_clean.png")

    l0_l = build_l0_sky(p4r_l, s0_l)
    l0_d = build_l0_sky(p4r_d, s0_d)

    # ─── Shared Dual-Theme Pure Alpha Mattes (17 Layers, 100% Pixel-Locked Light & Dark!) ───
    # L1: Midground valley, autumn forest ridge (WITHOUT the 3 isolated hero trees), terraces, waterfall & river
    a_l1 = build_l1_valley_alpha(p3h_l, l0_l, p3h_d, l0_d)

    # L1b: Iconic twisted pine perched atop waterfall cliff (fill_holes=False preserves airy pine boughs!)
    roi_l1b = poly_mask([(0.408, 0.112), (0.516, 0.112), (0.516, 0.282), (0.408, 0.282)])
    a_l1b = dual_theme_matte(
        p3_l, p3h_l, p3_d, p3h_d, roi_l1b,
        lo_thresh=9.0, hi_thresh=21.0, min_area_ratio=0.00004, close_k=3, open_k=3,
        fill_holes=False, guide_radius=4, guide_eps=0.0015, edge_feather=0.45,
    )

    # L1c (Golden Ginkgo) + L1d (Tall Dark-Green Pine): extract unified matte from diff(p3, p3h) then color-partition!
    roi_l1cd = poly_mask([(0.532, 0.086), (0.744, 0.086), (0.744, 0.562), (0.532, 0.562)])
    a_l1cd = dual_theme_matte(
        p3_l, p3h_l, p3_d, p3h_d, roi_l1cd,
        lo_thresh=9.0, hi_thresh=21.0, min_area_ratio=0.00006, close_k=3, open_k=3,
        fill_holes=False, guide_radius=4, guide_eps=0.0015, edge_feather=0.45,
    )
    a_l1c, a_l1d = split_ginkgo_and_tallpine(a_l1cd, p3_l)

    # V3 FX Mask: R=river, G=2-tier waterfall, B=far distant ridge trees ONLY (3 iconic trees moved to l1b/l1c/l1d!)
    fx_mask_rgb = build_fx_mask_v2(p3h_l)
    fx_mask_pil = Image.fromarray(fx_mask_rgb, mode="RGB")

    fx_vis = (
        cv2.cvtColor(p3h_l, cv2.COLOR_BGR2RGB).astype(np.float32) * 0.46
        + fx_mask_rgb.astype(np.float32) * 0.54
    ).clip(0, 255).astype(np.uint8)
    Image.fromarray(fx_vis, mode="RGB").resize((1280, 720), Image.Resampling.LANCZOS).save(QC_DIR / "qc_d2_fxmask_v3.png", "PNG")

    if args.only_hilltrees or args.only_ginkgo_pine:
        for theme, p3, p3h, l0 in (("light", p3_l, p3h_l, l0_l), ("dark", p3_d, p3h_d, l0_d)):
            out_dir = OUT_ROOT / theme / "diorama"
            out_dir.mkdir(parents=True, exist_ok=True)
            im_l1c = decontaminate_rgba(p3, p3h, a_l1c)
            im_l1d = decontaminate_rgba(p3, p3h, a_l1d)

            if args.only_ginkgo_pine:
                inc_specs = [
                    ("l1c-ginkgo", im_l1c, 83),
                    ("l1d-tallpine", im_l1d, 82),
                ]
            else:
                im_l1 = decontaminate_rgba(p3h, l0, a_l1)
                im_l1b = decontaminate_rgba(p3, p3h, a_l1b)
                inc_specs = [
                    ("l1-valley", im_l1, 82),
                    ("l-fx-mask", fx_mask_pil, 75),
                    ("l1b-cliffpine", im_l1b, 82),
                    ("l1c-ginkgo", im_l1c, 83),
                    ("l1d-tallpine", im_l1d, 82),
                ]
            for stem, im_obj, q in inc_specs:
                sz2k, szsm = save_pair(im_obj, out_dir, stem, quality=q)
                print(f"[OK] {theme}/{stem:14s}: {sz2k / 1024:6.1f} KB (sm {szsm / 1024:5.1f} KB)", flush=True)

            tot_2k = round(sum(p.stat().st_size for p in out_dir.glob("*.webp") if not p.name.endswith("-sm.webp")) / 1024, 1)
            tot_sm = round(sum(p.stat().st_size for p in out_dir.glob("*-sm.webp")) / 1024, 1)
            n_2k = sum(1 for p in out_dir.glob("*.webp") if not p.name.endswith("-sm.webp"))
            print(f"[TOTAL] diorama/{theme}: {n_2k} files | total 2K={tot_2k}KB (sm={tot_sm}KB)", flush=True)

            if theme == "light":
                im_l1 = decontaminate_rgba(p3h, l0, a_l1)
                im_l1b = decontaminate_rgba(p3, p3h, a_l1b)
                zoom = Image.new("RGB", (1280, 720), (12, 18, 28))
                zoom.paste(crop_checker(im_l1b, (0.39, 0.10, 0.54, 0.30), "ZOOM: L1b CLIFF PINE (isolated)"), (0, 0))
                zoom.paste(crop_checker(im_l1c, (0.52, 0.13, 0.70, 0.58), "ZOOM: L1c GOLDEN GINKGO (isolated)"), (640, 0))
                zoom.paste(crop_checker(im_l1d, (0.61, 0.08, 0.76, 0.57), "ZOOM: L1d TALL PINE (isolated)"), (0, 360))
                zoom.paste(crop_checker(im_l1, (0.39, 0.08, 0.76, 0.58), "ZOOM: L1 VALLEY CLEAN GAP (0 trees)"), (640, 360))
                zoom.save(QC_DIR / "qc_d2_hilltrees_zoom.png", "PNG")
        print("D2_V3_HILLTREES_INCREMENTAL_COMPLETE", flush=True)
        return 0

    s1a_l, s1a_d = load_2k_bgr(CLEAN_DIR / "d2_bg_light.png"), load_2k_bgr(CLEAN_DIR / "d2_bg_dark.png")
    p1_l, p1_d = load_2k_bgr(PEEL_LOCKED / "p1_light.png"), load_2k_bgr(PEEL_LOCKED / "p1_dark.png")
    p1p_l, p1p_d = load_2k_bgr(PEEL_LOCKED / "p1_pier_only_light.png"), load_2k_bgr(PEEL_LOCKED / "p1_pier_only_dark.png")
    p2_l, p2_d = load_2k_bgr(PEEL_LOCKED / "p2_light.png"), load_2k_bgr(PEEL_LOCKED / "p2_dark.png")
    p2h_l, p2h_d = load_2k_bgr(PEEL_LOCKED / "p2_house_only_light.png"), load_2k_bgr(PEEL_LOCKED / "p2_house_only_dark.png")

    # L3: 100% PURE Cedar-and-Glass Studio House ONLY (preserves full straight tile ridge & chimney cap, zero leaves above roof!)
    roi_l3 = poly_mask([
        (0.520, 0.440), (0.638, 0.361), (0.641, 0.350), (0.647, 0.350),
        (0.679, 0.343), (0.680, 0.331), (0.695, 0.331), (0.696, 0.338),
        (0.822, 0.300), (0.831, 0.295), (0.837, 0.298),
        (0.946, 0.412), (0.955, 0.440), (0.945, 0.684), (0.532, 0.684),
    ])
    a_l3 = dual_theme_matte(
        p2_l, p2h_l, p2_d, p2h_d, roi_l3,
        lo_thresh=10.0, hi_thresh=23.0, min_area_ratio=0.00020, close_k=7, fill_holes=True, guide_radius=5, edge_feather=0.5,
    )

    # L2a: Isolated Red Autumn Maple Tree standing behind studio left roof eaves (fill_holes=False preserves airy leaf gaps!)
    roi_l2a = poly_mask([(0.452, 0.335), (0.602, 0.335), (0.602, 0.592), (0.452, 0.592)])
    a_l2a = dual_theme_matte(
        p2h_l, p3_l, p2h_d, p3_d, roi_l2a,
        lo_thresh=9.0, hi_thresh=21.0, min_area_ratio=0.00010, close_k=3, open_k=3,
        fill_holes=False, guide_radius=5, edge_feather=0.5,
    )

    # L2b: Stone Retaining Terrace, Potted Bonsai & Garden Lanterns (strictly excludes red maple & soft grass bottom fade!)
    roi_l2b = poly_mask([(0.425, 0.525), (1.000, 0.525), (1.000, 0.770), (0.425, 0.762)])
    a_l2b = dual_theme_matte(
        p2h_l, p3_l, p2h_d, p3_d, roi_l2b,
        lo_thresh=10.0, hi_thresh=22.0, min_area_ratio=0.00012, close_k=5, fill_holes=True, guide_radius=5, edge_feather=0.6,
    )
    y_norm = np.linspace(0.0, 1.0, H_2K, dtype=np.float32)[:, None]
    a_l2b = np.clip(a_l2b * (1.0 - a_l2a) * np.clip((0.770 - y_norm) / 0.030, 0.0, 1.0), 0.0, 1.0)

    # L4a: Isolated Far-Left Red Autumn Maple Tree (fill_holes=False for airy leaves!)
    roi_l4a = poly_mask([(0.000, 0.305), (0.122, 0.305), (0.122, 0.545), (0.092, 0.625), (0.000, 0.625)])
    a_l4a = dual_theme_matte(
        p2_l, p3_l, p2_d, p3_d, roi_l4a,
        lo_thresh=9.0, hi_thresh=21.0, min_area_ratio=0.00010, close_k=3, open_k=3,
        fill_holes=False, guide_radius=5, edge_feather=0.5,
    )

    # L4b: Left Twisted Pine Tree, Trail Boulder & Wooden Picket Fence (strictly excludes L4a red maple)
    roi_l4b = poly_mask([(0.000, 0.435), (0.232, 0.435), (0.232, 0.742), (0.000, 0.742)])
    a_l4b = dual_theme_matte(
        p2_l, p3_l, p2_d, p3_d, roi_l4b,
        lo_thresh=9.0, hi_thresh=21.0, min_area_ratio=0.00010, close_k=5, open_k=3,
        fill_holes=False, guide_radius=5, edge_feather=0.5,
    )
    a_l4b = np.clip(a_l4b * (1.0 - a_l4a), 0.0, 1.0)

    # L5: 100% PURE Arched Wooden Bridge ONLY — open baluster gaps + grass-stripped feet!
    roi_l5 = poly_mask([
        (0.168, 0.585), (0.445, 0.585), (0.445, 0.716),
        (0.390, 0.692), (0.310, 0.686), (0.240, 0.712), (0.205, 0.736), (0.168, 0.730),
    ])
    a_l5_raw = dual_theme_matte(
        p1_l, p2_l, p1_d, p2_d, roi_l5,
        lo_thresh=11.0, hi_thresh=24.0, min_area_ratio=0.00008, close_k=3, open_k=3,
        fill_holes=False, guide_radius=4, guide_eps=0.001, edge_feather=0.45,
    )
    a_l5 = strip_grass_from_bridge(a_l5_raw, p1_l)

    # L6b: Covered Wooden Boat Shed, Stone Staircase & Right Garden Lantern (from p1 vs p1_pier_only)
    roi_l6b = poly_mask([
        (0.735, 0.635), (0.980, 0.635), (0.980, 0.892),
        (0.790, 0.892), (0.785, 0.800), (0.735, 0.775),
    ])
    a_l6b = dual_theme_matte(
        p1_l, p1p_l, p1_d, p1p_d, roi_l6b,
        lo_thresh=11.0, hi_thresh=24.0, min_area_ratio=0.00010, close_k=5, open_k=3,
        fill_holes=True, guide_radius=5, edge_feather=0.5,
    )

    # L6a: 100% PURE Wooden Pier/Dock & Pilings (hugs rear timber edge tightly -> excludes dirt/stone bank behind pier!)
    roi_l6a = poly_mask([
        (0.642, 0.780), (0.728, 0.768), (0.805, 0.790), (0.806, 0.855),
        (0.790, 0.910), (0.642, 0.910),
    ])
    a_l6a = dual_theme_matte(
        p1p_l, p2_l, p1p_d, p2_d, roi_l6a,
        lo_thresh=11.0, hi_thresh=24.0, min_area_ratio=0.00010, close_k=5, open_k=3,
        fill_holes=True, guide_radius=4, edge_feather=0.5,
    )

    # L7: Moored Wooden Rowboat & Mooring Rope (generous ROI since d2_bg keeps pier/shed 100% untouched!)
    roi_l7 = poly_mask([(0.710, 0.800), (0.950, 0.800), (0.950, 0.980), (0.710, 0.980)])
    a_l7 = dual_theme_matte(
        s0_l, s1a_l, s0_d, s1a_d, roi_l7,
        lo_thresh=18.0, hi_thresh=32.0, min_area_ratio=0.00040, close_k=7, fill_holes=True, guide_radius=4, edge_feather=0.5,
    )

    # L8: Foreground River-Edge Mossy Boulders, Tall Reeds & Corner Autumn Shrubs
    roi_l8_left = poly_mask([(0.00, 0.66), (0.15, 0.68), (0.29, 0.77), (0.41, 0.87), (0.44, 1.00), (0.00, 1.00)])
    roi_l8_right = poly_mask([(0.84, 0.73), (1.00, 0.67), (1.00, 1.00), (0.81, 1.00)])
    roi_l8 = cv2.bitwise_or(roi_l8_left, roi_l8_right)
    a_l8 = dual_theme_matte(
        s1a_l, p1_l, s1a_d, p1_d, roi_l8,
        lo_thresh=9.0, hi_thresh=21.0, min_area_ratio=0.00008, close_k=3, open_k=3,
        fill_holes=False, guide_radius=5, edge_feather=0.5,
    )

    # L9: Overhanging Upper-Right Crimson/Orange Maple Tree & Trunk (airy leaf gaps, 0 ghosting)
    roi_l9 = poly_mask([
        (0.70, 0.00), (1.00, 0.00), (1.00, 0.63), (0.91, 0.59),
        (0.90, 0.43), (0.83, 0.35), (0.70, 0.24), (0.68, 0.11),
    ])
    a_l9 = dual_theme_matte(
        s1a_l, p1_l, s1a_d, p1_d, roi_l9,
        lo_thresh=9.0, hi_thresh=20.0, min_area_ratio=0.00005, close_k=3, open_k=3,
        fill_holes=False, guide_radius=4, guide_eps=0.0015, edge_feather=0.5,
    )

    # L10: Bottom-Left Wooden Drafting Desk, Scroll, Compass, Watercolor Palette & Teacup
    roi_l10 = poly_mask([(0.00, 0.79), (0.40, 0.79), (0.40, 1.00), (0.00, 1.00)])
    a_l10 = dual_theme_matte(
        s0_l, s1a_l, s0_d, s1a_d, roi_l10,
        lo_thresh=10.0, hi_thresh=23.0, min_area_ratio=0.00040, close_k=9, fill_holes=True, guide_radius=5, edge_feather=0.6,
    )

    report: Dict[str, Any] = {}
    for theme, s0, s1a, p1, p1p, p2, p2h, p3, p3h, l0 in (
        ("light", s0_l, s1a_l, p1_l, p1p_l, p2_l, p2h_l, p3_l, p3h_l, l0_l),
        ("dark", s0_d, s1a_d, p1_d, p1p_d, p2_d, p2h_d, p3_d, p3h_d, l0_d),
    ):
        out_dir = OUT_ROOT / theme / "diorama"
        out_dir.mkdir(parents=True, exist_ok=True)
        for old in out_dir.glob("*.webp"):
            old.unlink()

        im_l0 = Image.fromarray(cv2.cvtColor(l0, cv2.COLOR_BGR2RGB), mode="RGB")
        im_l1 = decontaminate_rgba(p3h, l0, a_l1)
        im_l1b = decontaminate_rgba(p3, p3h, a_l1b)
        im_l1c = decontaminate_rgba(p3, p3h, a_l1c)
        im_l1d = decontaminate_rgba(p3, p3h, a_l1d)
        im_l2a = decontaminate_rgba(p2h, p3, a_l2a)
        im_l2b = decontaminate_rgba(p2h, p3, a_l2b)
        im_l3 = decontaminate_rgba(p2, p2h, a_l3)
        im_l3_glow = Image.fromarray(cv2.cvtColor(extract_pure_studio_glow(p2, a_l3, theme), cv2.COLOR_BGR2RGB), mode="RGB")
        im_l4a = decontaminate_rgba(p2, p3, a_l4a)
        im_l4b = decontaminate_rgba(p2, p3, a_l4b)
        im_l5 = decontaminate_rgba(p1, p2, a_l5)
        im_l6b = decontaminate_rgba(p1, p1p, a_l6b)
        im_l6a = decontaminate_rgba(p1p, p2, a_l6a)
        im_l7 = decontaminate_rgba(s0, s1a, a_l7)
        im_l8 = decontaminate_rgba(s1a, p1, a_l8)
        im_l9 = decontaminate_rgba(s1a, p1, a_l9)
        im_l10 = decontaminate_rgba(s0, s1a, a_l10)

        # Smart per-layer WebP quality (hero crispness at q=84, soft far sky/glow/mask at q=75-80)
        layer_specs = [
            ("l0-sky", im_l0, 78),
            ("l1-valley", im_l1, 82),
            ("l-fx-mask", fx_mask_pil, 75),
            ("l1b-cliffpine", im_l1b, 82),
            ("l1c-ginkgo", im_l1c, 83),
            ("l1d-tallpine", im_l1d, 82),
            ("l2a-redmaple", im_l2a, 82),
            ("l2b-terrace", im_l2b, 82),
            ("l3-studio", im_l3, 84),
            ("l3-glow", im_l3_glow, 76),
            ("l4a-leftmaple", im_l4a, 82),
            ("l4b-leftpine", im_l4b, 82),
            ("l5-bridge", im_l5, 84),
            ("l6b-boatshed", im_l6b, 83),
            ("l6a-pier", im_l6a, 84),
            ("l7-boat", im_l7, 84),
            ("l8-reeds", im_l8, 82),
            ("l9-canopy", im_l9, 82),
            ("l10-desk", im_l10, 84),
        ]

        sizes: Dict[str, Tuple[int, int]] = {}
        for stem, im_obj, q in layer_specs:
            sizes[stem] = save_pair(im_obj, out_dir, stem, quality=q)

        tot_2k = round(sum(v[0] for v in sizes.values()) / 1024, 1)
        tot_sm = round(sum(v[1] for v in sizes.values()) / 1024, 1)
        report[theme] = {
            "total2kKB": tot_2k,
            "totalSmKB": tot_sm,
            "filesKB": {k: {"2k": round(v[0] / 1024, 1), "sm": round(v[1] / 1024, 1)} for k, v in sizes.items()},
        }
        print(f"[OK] diorama/{theme}: 19 files (17 layers) | total 2K={tot_2k}KB (sm={tot_sm}KB)", flush=True)
        for k, v in report[theme]["filesKB"].items():
            print(f"     - {k:14s}: {v['2k']:6.1f} KB (sm {v['sm']:5.1f} KB)", flush=True)

        # Build QC Contact Sheet showing all layers + 17-layer recomp!
        recomp = np.array(im_l0).astype(np.float32)
        for lay in (im_l1, im_l1b, im_l1d, im_l1c, im_l2a, im_l2b, im_l3, im_l4a, im_l4b, im_l5, im_l6b, im_l6a, im_l7, im_l8, im_l9, im_l10):
            recomp = alpha_over(recomp, lay)
        recomp_pil = Image.fromarray(recomp.clip(0, 255).astype(np.uint8), mode="RGB")
        sizes["l0-poster"] = save_pair(recomp_pil, out_dir, "l0-poster", quality=80)

        tiles = [
            ("L0 sky+mountains", im_l0),
            ("L1 valley+river", im_l1),
            ("L1b cliff pine", im_l1b),
            ("L1c golden ginkgo", im_l1c),
            ("L1d tall pine", im_l1d),
            ("L2a red maple", im_l2a),
            ("L2b terrace+bonsai", im_l2b),
            ("L3 PURE STUDIO", im_l3),
            ("L4a left maple", im_l4a),
            ("L4b left pine+fence", im_l4b),
            ("L5 PURE BRIDGE", im_l5),
            ("L6b boat shed+steps", im_l6b),
            ("L6a PURE PIER", im_l6a),
            ("L7 moored rowboat", im_l7),
            ("L8 fg reeds+rocks", im_l8),
            ("L9 maple canopy", im_l9),
            ("L10 drafting desk", im_l10),
            ("L3 studio glow", im_l3_glow),
            ("RECOMP 17-LAYER", recomp_pil),
        ]
        tw, th = 480, 270
        sheet = Image.new("RGB", (tw * 4, th * 5), (12, 18, 28))
        for idx, (lbl, im_t) in enumerate(tiles):
            cx, cy = (idx % 4) * tw, (idx // 4) * th
            sheet.paste(checker_tile(im_t, lbl, tw, th), (cx, cy))
        sheet.save(QC_DIR / f"qc_d2_17layers_{theme}.png", "PNG")

        if theme == "light":
            zoom = Image.new("RGB", (1280, 720), (12, 18, 28))
            zoom.paste(crop_checker(im_l1b, (0.39, 0.10, 0.54, 0.30), "ZOOM: L1b CLIFF PINE (isolated)"), (0, 0))
            zoom.paste(crop_checker(im_l1c, (0.52, 0.13, 0.70, 0.58), "ZOOM: L1c GOLDEN GINKGO (isolated)"), (640, 0))
            zoom.paste(crop_checker(im_l1d, (0.61, 0.08, 0.76, 0.57), "ZOOM: L1d TALL PINE (isolated)"), (0, 360))
            zoom.paste(crop_checker(im_l1, (0.39, 0.08, 0.76, 0.58), "ZOOM: L1 VALLEY CLEAN GAP (0 trees)"), (640, 360))
            zoom.save(QC_DIR / "qc_d2_hilltrees_zoom.png", "PNG")

    (QC_DIR / "d2_17layer_budget.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("D2_17LAYER_BUILD_COMPLETE", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
