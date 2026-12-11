export interface HeroParallaxConfig {
    cameraZ: number;
    fovDeg: number;
    frontDepthRatio: number;
    frontOverscan: number;
    maxShiftNorm: number;
    smoothing: number;
    depths: {
        scene: number;
        mid: number;
        near: number;
    };
}

export const HERO_PARALLAX_CONFIG: HeroParallaxConfig = {
    cameraZ: 5,
    fovDeg: 42,
    frontDepthRatio: 0.15,
    frontOverscan: 0.12,
    maxShiftNorm: 0.042,
    smoothing: 6.5,
    depths: {
        scene: 0,
        mid: 0.48,
        near: 0.92,
    },
};

export interface CoverPlaneSize {
    planeW: number;
    planeH: number;
    viewW: number;
    viewH: number;
}

export interface LayerTransform {
    z: number;
    width: number;
    height: number;
    scale: number;
}

export interface OffAxisCameraState {
    camX: number;
    camY: number;
    viewOffsetX: number;
    viewOffsetY: number;
}

export function clampNorm(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(-1, Math.min(1, value));
}

/**
 * Computes the visible frustum size at z = 0 and the smallest plane dimensions
 * matching `imageAspect` that completely cover the viewport (CSS `object-cover`).
 */
export function computeCoverPlaneSize(
    viewportW: number,
    viewportH: number,
    imageAspect: number = 16 / 9,
    cameraZ: number = HERO_PARALLAX_CONFIG.cameraZ,
    fovDeg: number = HERO_PARALLAX_CONFIG.fovDeg,
): CoverPlaneSize {
    const safeW = Number.isFinite(viewportW) ? Math.max(1, viewportW) : 1;
    const safeH = Number.isFinite(viewportH) ? Math.max(1, viewportH) : 1;
    const safeAspect = Number.isFinite(imageAspect) ? Math.max(0.1, imageAspect) : 16 / 9;
    const safeCameraZ = Number.isFinite(cameraZ) && cameraZ > 0 ? cameraZ : HERO_PARALLAX_CONFIG.cameraZ;
    const safeFovDeg = Number.isFinite(fovDeg) && fovDeg > 0 && fovDeg < 179 ? fovDeg : HERO_PARALLAX_CONFIG.fovDeg;

    const halfViewH = Math.tan((safeFovDeg * Math.PI) / 360) * safeCameraZ;
    const viewH = 2 * halfViewH;
    const viewW = viewH * (safeW / safeH);
    const viewAspect = viewW / viewH;

    if (viewAspect >= safeAspect) {
        return {
            planeW: viewW,
            planeH: viewW / safeAspect,
            viewW,
            viewH,
        };
    }

    return {
        planeW: viewH * safeAspect,
        planeH: viewH,
        viewW,
        viewH,
    };
}

/**
 * Computes world Z offset and perspective-compensated scale `(D - z) / D`
 * plus overscan margin for foreground parallax layers so tilted edges never expose gaps.
 */
export function computeLayerTransform(
    planeW: number,
    planeH: number,
    depth: number,
    cameraZ: number = HERO_PARALLAX_CONFIG.cameraZ,
    frontDepthRatio: number = HERO_PARALLAX_CONFIG.frontDepthRatio,
    frontOverscan: number = HERO_PARALLAX_CONFIG.frontOverscan,
): LayerTransform {
    const clampedDepth = Number.isFinite(depth) ? Math.max(0, Math.min(1, depth)) : 0;
    const z = cameraZ * frontDepthRatio * clampedDepth;
    const perspectiveScale = (cameraZ - z) / cameraZ;
    const overscanFactor = 1 + frontOverscan * clampedDepth;
    const scale = perspectiveScale * overscanFactor;

    return {
        z,
        width: planeW * scale,
        height: planeH * scale,
        scale,
    };
}

/**
 * Off-axis frustum shift preserving pixel-locked z = 0 (`z-scene`)
 * while giving z > 0 foreground planes true perspective parallax.
 */
export function computeOffAxisCamera(
    viewW: number,
    viewH: number,
    viewportW: number,
    viewportH: number,
    normX: number,
    normY: number,
    maxShiftNorm: number = HERO_PARALLAX_CONFIG.maxShiftNorm,
): OffAxisCameraState {
    const safeViewW = Math.max(1e-4, viewW);
    const safeViewH = Math.max(1e-4, viewH);
    const safeViewportW = Math.max(1, viewportW);
    const safeViewportH = Math.max(1, viewportH);

    const nx = clampNorm(normX);
    const ny = clampNorm(normY);

    const camX = nx * maxShiftNorm * safeViewW;
    const camY = -ny * maxShiftNorm * safeViewH;

    const viewOffsetX = -camX * (safeViewportW / safeViewW);
    const viewOffsetY = camY * (safeViewportH / safeViewH);

    return {
        camX,
        camY,
        viewOffsetX,
        viewOffsetY,
    };
}

/** Frame-rate independent exponential smoothing step. */
export function smoothParallaxStep(
    current: number,
    target: number,
    dtSeconds: number,
    smoothing: number = HERO_PARALLAX_CONFIG.smoothing,
): number {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return current;
    const clampedDt = Math.min(dtSeconds, 0.1);
    const alpha = 1 - Math.exp(-clampedDt * smoothing);
    return current + (target - current) * alpha;
}
