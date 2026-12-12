export interface HeroParallaxConfig {
    cameraZ: number;
    fovDeg: number;
    frontDepthRatio: number;
    frontOverscan: number;
    maxShiftNorm: number;
    smoothing: number;
    depths: {
        // Rock-steady background, valley, hillside trees & architecture (0.00 = unaffected by mouse!)
        sky: number;
        mist: number;
        valley: number;
        cliffPine: number;
        ginkgo: number;
        tallPine: number;
        redMaple: number;
        terrace: number;
        studio: number;
        leftMaple: number;
        leftPine: number;
        bridge: number;
        boatShed: number;
        // Foreground-only mouse parallax planes
        pier: number;
        boat: number;
        reeds: number;
        canopy: number;
        desk: number;
    };
}

export const HERO_PARALLAX_CONFIG: HeroParallaxConfig = {
    cameraZ: 5,
    fovDeg: 42,
    frontDepthRatio: 0.32,
    frontOverscan: 0.09,
    maxShiftNorm: 0.088,
    smoothing: 7.5,
    depths: {
        sky: 0.0,
        mist: 0.0,
        valley: 0.0,
        cliffPine: 0.0,
        ginkgo: 0.0,
        tallPine: 0.0,
        redMaple: 0.0,
        terrace: 0.0,
        studio: 0.0,
        leftMaple: 0.0,
        leftPine: 0.0,
        bridge: 0.0,
        boatShed: 0.0,
        // Subtle near-water shift for pier & boat; rich foreground depth for reeds, overhanging canopy & desk
        pier: 0.14,
        boat: 0.16,
        reeds: 0.50,
        canopy: 0.82,
        desk: 0.96,
    },
};

export interface HeroDioramaUrls {
    sky: string;
    valley: string;
    fxMask: string;
    cliffPine: string;
    ginkgo: string;
    tallPine: string;
    redMaple: string;
    terrace: string;
    studio: string;
    studioGlow: string;
    poster: string;
    leftMaple: string;
    leftPine: string;
    bridge: string;
    boatShed: string;
    pier: string;
    boat: string;
    reeds: string;
    canopy: string;
    desk: string;
    fauna: {
        cat: string;
        shiba: string;
        rabbit: string;
        squirrel: string;
        deer: string;
        heron: string;
        frog: string;
        hedgehog: string;
        snowFox: string;
        redFox: string;
        turtle: string;
        owl: string;
        mandarinDuck: string;
        kingfisher: string;
        tanuki: string;
        crane: string;
        snowMonkey: string;
        otter: string;
    };
}

export const HERO_MOTION_CONFIG = {
    baseCoverScale: 1.0,
    pointerWeightMax: 1.0,
    verticalShiftRatio: 0.65,
} as const;

export function getHeroDioramaUrls(
    theme: 'light' | 'dark',
    useSmall: boolean,
): HeroDioramaUrls {
    const suffix = useSmall ? '-sm' : '';
    const base = `/images/hero-layered/${theme}/diorama`;
    return {
        sky: `${base}/l0-sky${suffix}.webp`,
        valley: `${base}/l1-valley${suffix}.webp`,
        fxMask: `${base}/l-fx-mask${suffix}.webp`,
        cliffPine: `${base}/l1b-cliffpine${suffix}.webp`,
        ginkgo: `${base}/l1c-ginkgo${suffix}.webp`,
        tallPine: `${base}/l1d-tallpine${suffix}.webp`,
        redMaple: `${base}/l2a-redmaple${suffix}.webp`,
        terrace: `${base}/l2b-terrace${suffix}.webp`,
        studio: `${base}/l3-studio${suffix}.webp`,
        studioGlow: `${base}/l3-glow${suffix}.webp`,
        poster: `${base}/l0-poster${suffix}.webp`,
        leftMaple: `${base}/l4a-leftmaple${suffix}.webp`,
        leftPine: `${base}/l4b-leftpine${suffix}.webp`,
        bridge: `${base}/l5-bridge${suffix}.webp`,
        boatShed: `${base}/l6b-boatshed${suffix}.webp`,
        pier: `${base}/l6a-pier${suffix}.webp`,
        boat: `${base}/l7-boat${suffix}.webp`,
        reeds: `${base}/l8-reeds${suffix}.webp`,
        canopy: `${base}/l9-canopy${suffix}.webp`,
        desk: `${base}/l10-desk${suffix}.webp`,
        fauna: {
            cat: '/images/hero-layered/fauna/l-fauna-cat.webp',
            shiba: '/images/hero-layered/fauna/l-fauna-shiba.webp',
            rabbit: '/images/hero-layered/fauna/l-fauna-rabbit.webp',
            squirrel: '/images/hero-layered/fauna/l-fauna-squirrel.webp',
            deer: '/images/hero-layered/fauna/l-fauna-deer.webp',
            heron: '/images/hero-layered/fauna/l-fauna-heron.webp',
            frog: '/images/hero-layered/fauna/l-fauna-frog.webp',
            hedgehog: '/images/hero-layered/fauna/l-fauna-hedgehog.webp',
            snowFox: '/images/hero-layered/fauna/l-fauna-snow-fox.webp',
            redFox: '/images/hero-layered/fauna/l-fauna-red-fox.webp',
            turtle: '/images/hero-layered/fauna/l-fauna-turtle.webp',
            owl: '/images/hero-layered/fauna/l-fauna-owl.webp',
            mandarinDuck: '/images/hero-layered/fauna/l-fauna-mandarin-duck.webp',
            kingfisher: '/images/hero-layered/fauna/l-fauna-kingfisher.webp',
            tanuki: '/images/hero-layered/fauna/l-fauna-tanuki.webp',
            crane: '/images/hero-layered/fauna/l-fauna-crane.webp',
            snowMonkey: '/images/hero-layered/fauna/l-fauna-snow-monkey.webp',
            otter: '/images/hero-layered/fauna/l-fauna-otter.webp',
        },
    };
}

function clamp01(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
}

export function clampNorm(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(-1, Math.min(1, value));
}

/**
 * Rock-steady idle camera: returns exact origin (0, 0) so the landscape never
 * induces motion sickness when the user is not actively moving the pointer.
 */
export function computeAmbientDrift(_elapsedSec: number): { x: number; y: number } {
    return { x: 0, y: 0 };
}

/** Blend idle resting pose with active pointer/keyboard parallax smoothly. */
export function blendParallaxInput(
    ambientX: number,
    ambientY: number,
    pointerX: number,
    pointerY: number,
    pointerWeight: number,
): { x: number; y: number } {
    const safeAmbX = clampNorm(ambientX);
    const safeAmbY = clampNorm(ambientY);
    const safePtrX = clampNorm(pointerX);
    const safePtrY = clampNorm(pointerY);
    const w = clamp01(pointerWeight) * HERO_MOTION_CONFIG.pointerWeightMax;
    return {
        x: clampNorm(safeAmbX * (1 - w) + safePtrX * w),
        y: clampNorm(safeAmbY * (1 - w) + safePtrY * w),
    };
}

/** Gentle in-place river-wave bobbing for the moored wooden rowboat (`l7-boat`), locked beside `l6a-pier`. */
export function computeBoatMotion(elapsedSec: number): { offsetX: number; offsetY: number; rotationZ: number } {
    if (!Number.isFinite(elapsedSec)) return { offsetX: 0, offsetY: 0, rotationZ: 0 };
    const t = Math.max(0, elapsedSec);
    return {
        offsetX: Math.sin(t * 0.78) * 0.0007,
        offsetY: Math.sin(t * 1.45 + 0.4) * 0.0026 + Math.sin(t * 2.2) * 0.0006,
        rotationZ: Math.sin(t * 1.15 - 0.3) * 0.0068,
    };
}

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
 * Positions a depth plane along +Z towards the camera while keeping its projected
 * screen size matched to the cover plane, adding overscan only for foreground layers.
 */
export function computeLayerTransform(
    planeW: number,
    planeH: number,
    depth: number,
    cameraZ: number = HERO_PARALLAX_CONFIG.cameraZ,
    frontDepthRatio: number = HERO_PARALLAX_CONFIG.frontDepthRatio,
    frontOverscan: number = HERO_PARALLAX_CONFIG.frontOverscan,
): LayerTransform {
    const safePlaneW = Number.isFinite(planeW) ? Math.max(0.01, planeW) : 1;
    const safePlaneH = Number.isFinite(planeH) ? Math.max(0.01, planeH) : 1;
    const safeDepth = clamp01(depth);
    const safeCameraZ = Number.isFinite(cameraZ) && cameraZ > 0 ? cameraZ : HERO_PARALLAX_CONFIG.cameraZ;
    const safeRatio = Number.isFinite(frontDepthRatio) ? Math.max(0, Math.min(0.6, frontDepthRatio)) : 0;
    const safeOverscan = Number.isFinite(frontOverscan) ? Math.max(0, frontOverscan) : 0;

    const z = safeDepth * safeCameraZ * safeRatio;
    const perspectiveScale = (safeCameraZ - z) / safeCameraZ;
    const overscanScale = 1 + safeDepth * safeOverscan;
    const scale = perspectiveScale * overscanScale;

    return {
        z,
        width: safePlaneW * scale,
        height: safePlaneH * scale,
        scale,
    };
}

/**
 * Off-axis lens-shift parallax (Demolab DepthViewer pattern):
 * translates camera in XY and compensates frustum via setViewOffset so every z=0
 * background/valley/architecture plane stays 100% locked while foreground layers
 * shift richly in 2.5D.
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
    const safeViewW = Number.isFinite(viewW) ? Math.max(0.01, viewW) : 1;
    const safeViewH = Number.isFinite(viewH) ? Math.max(0.01, viewH) : 1;
    const safeVpW = Number.isFinite(viewportW) ? Math.max(1, viewportW) : 1;
    const safeVpH = Number.isFinite(viewportH) ? Math.max(1, viewportH) : 1;
    const safeMax = Number.isFinite(maxShiftNorm) ? Math.max(0, maxShiftNorm) : 0;

    const nx = clampNorm(normX);
    const ny = clampNorm(normY);

    const camX = nx * safeMax * safeViewW;
    const camY = -ny * safeMax * HERO_MOTION_CONFIG.verticalShiftRatio * safeViewH;

    return {
        camX,
        camY,
        viewOffsetX: -(camX / safeViewW) * safeVpW,
        viewOffsetY: (camY / safeViewH) * safeVpH,
    };
}

/** Exponential frame-rate-independent smoothing step. */
export function smoothParallaxStep(
    current: number,
    target: number,
    dtSec: number,
    smoothing: number = HERO_PARALLAX_CONFIG.smoothing,
): number {
    const safeCur = Number.isFinite(current) ? current : 0;
    const safeTarget = clampNorm(target);
    if (!Number.isFinite(dtSec) || dtSec <= 0) return safeCur;
    const safeSmooth = Number.isFinite(smoothing) && smoothing > 0 ? smoothing : HERO_PARALLAX_CONFIG.smoothing;
    const clampedDt = Math.min(dtSec, 0.1);
    const alpha = 1 - Math.exp(-safeSmooth * clampedDt);
    return safeCur + (safeTarget - safeCur) * alpha;
}
