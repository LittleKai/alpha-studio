export type HeroSeasonIcon = 'blossom' | 'sun' | 'rain' | 'leaf' | 'snow';

export type HeroPrimaryParticleKind = 'blossom' | 'sakura' | 'pollen' | 'rain' | 'leaf' | 'snow';
export type HeroSecondaryParticleKind = 'none' | 'blossom' | 'leaf';
export type HeroRiverDriftKind = 'none' | 'blossom' | 'sakura' | 'leaf';
export type HeroRainIntensity = 'none' | 'light' | 'heavy';
export type HeroMoonPhase = 'none' | 'crescent' | 'half' | 'full';
export type HeroBirdFlockStyle = 'none' | 'swallows' | 'geeseV';

export interface HeroSeasonFaunaFlags {
    cat: boolean;
    shiba: boolean;
    rabbit: boolean;
    squirrel: boolean;
    deer: boolean;
    heron: boolean;
    frog: boolean;
    hedgehog: boolean;
    snowFox: boolean;
    redFox: boolean;
    turtle: boolean;
    owl: boolean;
    mandarinDuck: boolean;
    kingfisher: boolean;
    tanuki: boolean;
    crane: boolean;
    snowMonkey: boolean;
    otter: boolean;
}

export interface HeroSeasonProfile {
    month: number; // 1..12
    seasonKey:
        | 'tetSpring'
        | 'springDrizzle'
        | 'sakuraSpring'
        | 'lateSpring'
        | 'summerShower'
        | 'summerGlow'
        | 'summerClouds'
        | 'monsoonRain'
        | 'midAutumn'
        | 'deepAutumn'
        | 'earlyWinter';
    icon: HeroSeasonIcon;
    primaryKind: HeroPrimaryParticleKind;
    /** Vivid high-contrast watercolor palettes for Light vs Dark */
    primaryColorsLight: [string, string, string];
    primaryColorsDark: [string, string, string];
    primaryCountDesktop: number;
    primaryCountMobile: number;
    primarySizeDesktop: number;
    primarySizeMobile: number;
    primaryFallSpeed: number;
    primaryDriftX: number;
    primaryOpacityLight: number;
    primaryOpacityDark: number;
    /** Optional secondary overlay (e.g. spring blossoms in Feb drizzle, or sparse maple leaves in Dec snow) */
    secondaryKind: HeroSecondaryParticleKind;
    secondaryCountDesktop: number;
    secondaryCountMobile: number;
    /** Ambient sun motes (Light) / fireflies (Dark) */
    moteCountDesktop: number;
    moteCountMobile: number;
    moteOpacityLight: number;
    moteOpacityDark: number;
    /** Unified breeze vector & intensity shared across swaying trees, reeds, studio smoke & particles */
    windStrength: number;
    /** Illustrated calligraphic wind ribbons sweeping across valley (0 = off, up to 1.0) */
    windGustStrength: number;
    /** Layered watercolor sky clouds rendered between L0 sky and L1 mountain ridge (copy-safe) */
    cloudCover: number; // 0..1
    cloudColorLight: string;
    cloudShadowLight: string;
    cloudColorDark: string;
    /** Rain classification & surface splashes */
    rainIntensity: HeroRainIntensity;
    rainRippleStrength: number;
    rainSplashStrength: number;
    /** Floating petals / leaves drifting down the stream physically under the L5 wooden bridge */
    riverDriftKind: HeroRiverDriftKind;
    riverDriftCountDesktop: number;
    riverDriftCountMobile: number;
    /** Periodic jumping orange-white watercolor Koi fish interval in seconds (0 = disabled) */
    fishJumpIntervalSec: number;
    /** Copy-safe seasonal atmospheric color grading wash */
    atmosphereColorLight: string;
    atmosphereOpacityLight: number;
    atmosphereColorDark: string;
    atmosphereOpacityDark: number;
    /** Signature per-season visual features */
    godRayStrengthLight: number;
    skyLanternCountDark: number;
    moonPhaseDark: HeroMoonPhase;
    moonGlowDark: number;
    butterflyCountLight: number;
    birdsEnabledLight: boolean;
    birdFlockStyle: HeroBirdFlockStyle;
    egretEnabledLight: boolean;
    swimmingFishCount: number;
    eaveLanternsEnabled: boolean;
    beeCountLight: number;
    dragonflyCountLight: number;
    fauna: HeroSeasonFaunaFlags;
    faunaDark: HeroSeasonFaunaFlags;
    mistOpacityBoost: number;
    smokeOpacityBoost: number;
    studioGlowBoost: number;
}

export function clampMonth(value: number): number {
    if (!Number.isFinite(value)) return 1;
    const rounded = Math.round(value);
    if (rounded < 1) return 1;
    if (rounded > 12) return 12;
    return rounded;
}

export function stepMonth(month: number, delta: number): number {
    const base = clampMonth(month);
    const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
    return ((((base - 1 + step) % 12) + 12) % 12) + 1;
}

export function getCurrentCalendarMonth(now: Date = new Date()): number {
    return clampMonth(now.getMonth() + 1);
}

/** Parse optional `?month=1..12` query parameter cleanly without touching invalid values. */
export function resolveInitialHeroMonth(search: string = '', now: Date = new Date()): number {
    if (search) {
        try {
            const params = new URLSearchParams(search);
            const raw = params.get('month');
            if (raw && /^\d{1,2}$/.test(raw.trim())) {
                const parsed = Number.parseInt(raw.trim(), 10);
                if (parsed >= 1 && parsed <= 12) return parsed;
            }
        } catch {
            // Fall through to system calendar month
        }
    }
    return getCurrentCalendarMonth(now);
}

/**
 * Copy-zone attenuation factor (0..1) keeping the upper-left headline/subtitle pocket
 * serene and high-contrast (WCAG AA) across all 12 months of seasonal particles.
 * Input coords are normalized viewport fractions: x in [0..1] left->right, y in [0..1] top->bottom.
 */
export function computeCopyZoneOpacityFactor(normX: number, normY: number): number {
    const x = Number.isFinite(normX) ? normX : 0.5;
    const y = Number.isFinite(normY) ? normY : 0.5;
    const dx = Math.max(0, (x - 0.34) / 0.14);
    const dy = Math.max(0, (y - 0.44) / 0.16);
    const outside = Math.min(1, Math.hypot(dx, dy));
    return 0.55 + 0.45 * outside;
}

export interface RiverDriftSample {
    /** Normalized image X (0 = left, 1 = right) */
    x: number;
    /** Normalized image Y (0 = top, 1 = bottom) */
    y: number;
    /** Perspective scale factor growing from waterfall pool toward foreground river */
    scale: number;
    /** Smooth fade-in at waterfall pool & fade-out near pier */
    alpha: number;
}

const RIVER_WAYPOINTS: ReadonlyArray<readonly [number, number, number]> = [
    // [imageX, imageY, halfWidth]
    [0.365, 0.635, 0.024], // Waterfall plunge pool
    [0.325, 0.700, 0.032], // Physically beneath L5 wooden bridge arch
    [0.375, 0.785, 0.056], // Wide upper emerald stream bend
    [0.475, 0.865, 0.072], // Broad midground stream
    [0.615, 0.945, 0.068], // Flowing smoothly toward foreground pier & boat
];

/**
 * Evaluate a smooth point along the unobstructed diorama river channel for floating leaves/petals.
 * `progress` is in [0..1] downstream; `lane` is in [-1..1] across the river width.
 */
export function computeRiverDriftPoint(progress: number, lane: number = 0): RiverDriftSample {
    const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
    const l = Math.max(-1, Math.min(1, Number.isFinite(lane) ? lane : 0));
    const segCount = RIVER_WAYPOINTS.length - 1;
    const scaled = t * segCount;
    const idx = Math.min(segCount - 1, Math.floor(scaled));
    const frac = scaled - idx;
    // Smooth Hermite interpolation along segments
    const s = frac * frac * (3 - 2 * frac);

    const a = RIVER_WAYPOINTS[idx];
    const b = RIVER_WAYPOINTS[idx + 1];
    const cx = a[0] + (b[0] - a[0]) * s;
    const cy = a[1] + (b[1] - a[1]) * s;
    const hw = a[2] + (b[2] - a[2]) * s;

    const fadeIn = Math.min(1, t / 0.14);
    const fadeOut = Math.min(1, (1 - t) / 0.16);

    return {
        x: cx + l * hw,
        y: cy + l * hw * 0.14,
        scale: 0.48 + t * 0.78,
        alpha: Math.max(0, Math.min(1, fadeIn * fadeOut)),
    };
}

const SEASON_PROFILES: Record<number, HeroSeasonProfile> = {
    // Month 1: Tết Đầu Xuân — Vivid Dao crimson-pink & Mai golden 5-petal blossoms, gentle spring breeze & floating petals
    1: {
        month: 1,
        seasonKey: 'tetSpring',
        icon: 'blossom',
        primaryKind: 'blossom',
        primaryColorsLight: ['#e11d48', '#eab308', '#f43f5e'],
        primaryColorsDark: ['#fb7185', '#fbbf24', '#f472b6'],
        primaryCountDesktop: 54,
        primaryCountMobile: 27,
        primarySizeDesktop: 0.102,
        primarySizeMobile: 0.118,
        primaryFallSpeed: 0.036,
        primaryDriftX: 0.032,
        primaryOpacityLight: 0.92,
        primaryOpacityDark: 0.78,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 48,
        moteCountMobile: 24,
        moteOpacityLight: 0.36,
        moteOpacityDark: 0.60,
        windStrength: 0.94,
        windGustStrength: 0.36,
        cloudCover: 0.28,
        cloudColorLight: '#fff8ef',
        cloudShadowLight: '#dfd6d8',
        cloudColorDark: '#3b2b4a',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'blossom',
        riverDriftCountDesktop: 11,
        riverDriftCountMobile: 6,
        fishJumpIntervalSec: 0,
        atmosphereColorLight: '#fde68a',
        atmosphereOpacityLight: 0.11,
        atmosphereColorDark: '#7c2d12',
        atmosphereOpacityDark: 0.10,
        godRayStrengthLight: 0.42,
        skyLanternCountDark: 3,
        moonPhaseDark: 'crescent',
        moonGlowDark: 0.78,
        butterflyCountLight: 0,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: false,
        swimmingFishCount: 6,
        eaveLanternsEnabled: true,
        beeCountLight: 0,
        dragonflyCountLight: 0,
        fauna: { cat: false, shiba: true, rabbit: true, squirrel: false, deer: false, heron: true, frog: false, hedgehog: false, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: true, kingfisher: false, tanuki: false, crane: true, snowMonkey: false, otter: false },
        faunaDark: { cat: false, shiba: true, rabbit: true, squirrel: false, deer: false, heron: false, frog: false, hedgehog: false, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: true, snowMonkey: false, otter: false },
        mistOpacityBoost: 0.95,
        smokeOpacityBoost: 1.05,
        studioGlowBoost: 1.12,
    },
    // Month 2: Mưa Xuân Hoa Đào — Delicate light spring drizzle + floating peach blossoms drifting through misty air & river
    2: {
        month: 2,
        seasonKey: 'springDrizzle',
        icon: 'rain',
        primaryKind: 'rain',
        primaryColorsLight: ['#4d708f', '#6086a6', '#7297b5'],
        primaryColorsDark: ['#bae6fd', '#7dd3fc', '#cbd5e1'],
        primaryCountDesktop: 92,
        primaryCountMobile: 46,
        primarySizeDesktop: 0.118,
        primarySizeMobile: 0.135,
        primaryFallSpeed: 0.39,
        primaryDriftX: 0.058,
        primaryOpacityLight: 0.48,
        primaryOpacityDark: 0.38,
        secondaryKind: 'blossom',
        secondaryCountDesktop: 19,
        secondaryCountMobile: 10,
        moteCountDesktop: 20,
        moteCountMobile: 10,
        moteOpacityLight: 0.20,
        moteOpacityDark: 0.42,
        windStrength: 0.88,
        windGustStrength: 0.22,
        cloudCover: 0.56,
        cloudColorLight: '#eef4f8',
        cloudShadowLight: '#b9cad9',
        cloudColorDark: '#263a54',
        rainIntensity: 'light',
        rainRippleStrength: 0.48,
        rainSplashStrength: 0.14,
        riverDriftKind: 'blossom',
        riverDriftCountDesktop: 11,
        riverDriftCountMobile: 6,
        fishJumpIntervalSec: 0,
        atmosphereColorLight: '#e2d4e8',
        atmosphereOpacityLight: 0.13,
        atmosphereColorDark: '#3b1d45',
        atmosphereOpacityDark: 0.11,
        godRayStrengthLight: 0.12,
        skyLanternCountDark: 2,
        moonPhaseDark: 'crescent',
        moonGlowDark: 0.72,
        butterflyCountLight: 0,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: false,
        swimmingFishCount: 5,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 0,
        fauna: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: true, frog: true, hedgehog: false, snowFox: false, redFox: false, turtle: false, owl: false, mandarinDuck: false, kingfisher: false, tanuki: false, crane: true, snowMonkey: true, otter: true },
        faunaDark: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: true, hedgehog: false, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: false, crane: true, snowMonkey: false, otter: true },
        mistOpacityBoost: 1.28,
        smokeOpacityBoost: 1.06,
        studioGlowBoost: 1.14,
    },
    // Month 3: Xuân Anh Đào — Tumbling sakura flurry + curling spring wind ribbons + Hanaikada sakura river + jumping Koi!
    3: {
        month: 3,
        seasonKey: 'sakuraSpring',
        icon: 'blossom',
        primaryKind: 'sakura',
        primaryColorsLight: ['#db2777', '#ec4899', '#f472b6'],
        primaryColorsDark: ['#f9a8d4', '#f472b6', '#fbcfe8'],
        primaryCountDesktop: 105,
        primaryCountMobile: 53,
        primarySizeDesktop: 0.104,
        primarySizeMobile: 0.120,
        primaryFallSpeed: 0.039,
        primaryDriftX: 0.048,
        primaryOpacityLight: 0.94,
        primaryOpacityDark: 0.78,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 44,
        moteCountMobile: 22,
        moteOpacityLight: 0.30,
        moteOpacityDark: 0.54,
        windStrength: 1.16,
        windGustStrength: 0.86,
        cloudCover: 0.32,
        cloudColorLight: '#fff5f8',
        cloudShadowLight: '#e5ced8',
        cloudColorDark: '#36244f',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'sakura',
        riverDriftCountDesktop: 18,
        riverDriftCountMobile: 10,
        fishJumpIntervalSec: 11,
        atmosphereColorLight: '#fbcfe8',
        atmosphereOpacityLight: 0.14,
        atmosphereColorDark: '#4c1d95',
        atmosphereOpacityDark: 0.08,
        godRayStrengthLight: 0.46,
        skyLanternCountDark: 0,
        moonPhaseDark: 'crescent',
        moonGlowDark: 0.80,
        butterflyCountLight: 3,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: false,
        swimmingFishCount: 0,
        eaveLanternsEnabled: false,
        beeCountLight: 5,
        dragonflyCountLight: 0,
        fauna: { cat: true, shiba: false, rabbit: true, squirrel: false, deer: true, heron: false, frog: false, hedgehog: true, snowFox: false, redFox: false, turtle: false, owl: false, mandarinDuck: true, kingfisher: true, tanuki: false, crane: false, snowMonkey: false, otter: false },
        faunaDark: { cat: true, shiba: false, rabbit: true, squirrel: false, deer: false, heron: false, frog: false, hedgehog: true, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: false, snowMonkey: false, otter: false },
        mistOpacityBoost: 1.0,
        smokeOpacityBoost: 0.90,
        studioGlowBoost: 1.02,
    },
    // Month 4: Mây Trắng Nắng Xuân — Fluffy drifting watercolor spring clouds, crisp God-rays, butterflies & jumping Koi
    4: {
        month: 4,
        seasonKey: 'lateSpring',
        icon: 'sun',
        primaryKind: 'pollen',
        primaryColorsLight: ['#d97706', '#f59e0b', '#eab308'],
        primaryColorsDark: ['#fde68a', '#fbbf24', '#61e8ff'],
        primaryCountDesktop: 56,
        primaryCountMobile: 28,
        primarySizeDesktop: 0.056,
        primarySizeMobile: 0.068,
        primaryFallSpeed: 0.018,
        primaryDriftX: 0.025,
        primaryOpacityLight: 0.66,
        primaryOpacityDark: 0.72,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 64,
        moteCountMobile: 32,
        moteOpacityLight: 0.44,
        moteOpacityDark: 0.68,
        windStrength: 0.86,
        windGustStrength: 0.38,
        cloudCover: 0.64,
        cloudColorLight: '#ffffff',
        cloudShadowLight: '#c4d8e8',
        cloudColorDark: '#1e3a5f',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'sakura',
        riverDriftCountDesktop: 6,
        riverDriftCountMobile: 4,
        fishJumpIntervalSec: 10,
        atmosphereColorLight: '#fef3c7',
        atmosphereOpacityLight: 0.13,
        atmosphereColorDark: '#0c4a6e',
        atmosphereOpacityDark: 0.08,
        godRayStrengthLight: 0.76,
        skyLanternCountDark: 0,
        moonPhaseDark: 'crescent',
        moonGlowDark: 0.78,
        butterflyCountLight: 5,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: true,
        swimmingFishCount: 3,
        eaveLanternsEnabled: false,
        beeCountLight: 6,
        dragonflyCountLight: 0,
        fauna: { cat: true, shiba: false, rabbit: false, squirrel: false, deer: true, heron: true, frog: false, hedgehog: false, snowFox: false, redFox: false, turtle: true, owl: false, mandarinDuck: true, kingfisher: true, tanuki: false, crane: false, snowMonkey: false, otter: false },
        faunaDark: { cat: true, shiba: false, rabbit: false, squirrel: false, deer: true, heron: false, frog: true, hedgehog: false, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: false, crane: false, snowMonkey: false, otter: true },
        mistOpacityBoost: 0.88,
        smokeOpacityBoost: 0.82,
        studioGlowBoost: 0.96,
    },
    // Month 5: Mưa Rào Đầu Hạ — Light early-summer sunshower (angled light rain + soft sunbeams + jumping Koi!)
    5: {
        month: 5,
        seasonKey: 'summerShower',
        icon: 'rain',
        primaryKind: 'rain',
        primaryColorsLight: ['#3a6487', '#4e7da3', '#6092b8'],
        primaryColorsDark: ['#93c5fd', '#61e8ff', '#bae6fd'],
        primaryCountDesktop: 122,
        primaryCountMobile: 60,
        primarySizeDesktop: 0.132,
        primarySizeMobile: 0.148,
        primaryFallSpeed: 0.48,
        primaryDriftX: 0.082,
        primaryOpacityLight: 0.56,
        primaryOpacityDark: 0.44,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 42,
        moteCountMobile: 22,
        moteOpacityLight: 0.28,
        moteOpacityDark: 0.54,
        windStrength: 1.04,
        windGustStrength: 0.48,
        cloudCover: 0.70,
        cloudColorLight: '#eef5fa',
        cloudShadowLight: '#9cb7cf',
        cloudColorDark: '#1b3552',
        rainIntensity: 'light',
        rainRippleStrength: 0.74,
        rainSplashStrength: 0.26,
        riverDriftKind: 'leaf',
        riverDriftCountDesktop: 6,
        riverDriftCountMobile: 4,
        fishJumpIntervalSec: 9.5,
        atmosphereColorLight: '#bae6fd',
        atmosphereOpacityLight: 0.15,
        atmosphereColorDark: '#0c4a6e',
        atmosphereOpacityDark: 0.13,
        godRayStrengthLight: 0.34,
        skyLanternCountDark: 0,
        moonPhaseDark: 'half',
        moonGlowDark: 0.82,
        butterflyCountLight: 3,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: true,
        swimmingFishCount: 0,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 3,
        fauna: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: true, frog: true, hedgehog: false, snowFox: false, redFox: false, turtle: true, owl: false, mandarinDuck: false, kingfisher: true, tanuki: false, crane: false, snowMonkey: false, otter: true },
        faunaDark: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: true, hedgehog: true, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: false, crane: false, snowMonkey: false, otter: true },
        mistOpacityBoost: 1.24,
        smokeOpacityBoost: 0.82,
        studioGlowBoost: 1.06,
    },
    // Month 6: Hạ Nắng Đom Đóm — Radiant summer God-rays + 5 hovering butterflies + peak jumping Koi & Dark fireflies
    6: {
        month: 6,
        seasonKey: 'summerGlow',
        icon: 'sun',
        primaryKind: 'pollen',
        primaryColorsLight: ['#d97706', '#f59e0b', '#eab308'],
        primaryColorsDark: ['#fde047', '#fbbf24', '#61e8ff'],
        primaryCountDesktop: 70,
        primaryCountMobile: 35,
        primarySizeDesktop: 0.060,
        primarySizeMobile: 0.072,
        primaryFallSpeed: 0.015,
        primaryDriftX: 0.022,
        primaryOpacityLight: 0.70,
        primaryOpacityDark: 0.88,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 84,
        moteCountMobile: 44,
        moteOpacityLight: 0.48,
        moteOpacityDark: 0.94,
        windStrength: 0.74,
        windGustStrength: 0,
        cloudCover: 0.42,
        cloudColorLight: '#fffdf7',
        cloudShadowLight: '#d1dfeb',
        cloudColorDark: '#16334a',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'none',
        riverDriftCountDesktop: 0,
        riverDriftCountMobile: 0,
        fishJumpIntervalSec: 8,
        atmosphereColorLight: '#fcd34d',
        atmosphereOpacityLight: 0.16,
        atmosphereColorDark: '#064e3b',
        atmosphereOpacityDark: 0.10,
        godRayStrengthLight: 0.95,
        skyLanternCountDark: 0,
        moonPhaseDark: 'half',
        moonGlowDark: 0.88,
        butterflyCountLight: 8,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: true,
        swimmingFishCount: 0,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 6,
        fauna: { cat: true, shiba: false, rabbit: false, squirrel: false, deer: false, heron: true, frog: true, hedgehog: false, snowFox: false, redFox: false, turtle: true, owl: false, mandarinDuck: false, kingfisher: true, tanuki: false, crane: false, snowMonkey: false, otter: true },
        faunaDark: { cat: true, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: true, hedgehog: true, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: false, snowMonkey: false, otter: true },
        mistOpacityBoost: 0.72,
        smokeOpacityBoost: 0.72,
        studioGlowBoost: 0.96,
    },
    // Month 7: Mây Hạ Cuồn Cuộn — Dramatic billowy summer cumulus clouds + warm sunbeams + lively Koi + butterflies
    7: {
        month: 7,
        seasonKey: 'summerClouds',
        icon: 'sun',
        primaryKind: 'pollen',
        primaryColorsLight: ['#d97706', '#f59e0b', '#eab308'],
        primaryColorsDark: ['#fde047', '#fbbf24', '#61e8ff'],
        primaryCountDesktop: 64,
        primaryCountMobile: 32,
        primarySizeDesktop: 0.058,
        primarySizeMobile: 0.070,
        primaryFallSpeed: 0.016,
        primaryDriftX: 0.024,
        primaryOpacityLight: 0.66,
        primaryOpacityDark: 0.86,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 80,
        moteCountMobile: 40,
        moteOpacityLight: 0.45,
        moteOpacityDark: 0.90,
        windStrength: 0.88,
        windGustStrength: 0.50,
        cloudCover: 0.82,
        cloudColorLight: '#ffffff',
        cloudShadowLight: '#aec6db',
        cloudColorDark: '#193550',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'leaf',
        riverDriftCountDesktop: 5,
        riverDriftCountMobile: 3,
        fishJumpIntervalSec: 9,
        atmosphereColorLight: '#fde68a',
        atmosphereOpacityLight: 0.14,
        atmosphereColorDark: '#083344',
        atmosphereOpacityDark: 0.10,
        godRayStrengthLight: 0.78,
        skyLanternCountDark: 0,
        moonPhaseDark: 'half',
        moonGlowDark: 0.84,
        butterflyCountLight: 6,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: false,
        swimmingFishCount: 0,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 5,
        fauna: { cat: true, shiba: false, rabbit: false, squirrel: false, deer: true, heron: false, frog: false, hedgehog: true, snowFox: false, redFox: false, turtle: true, owl: false, mandarinDuck: false, kingfisher: true, tanuki: false, crane: false, snowMonkey: false, otter: true },
        faunaDark: { cat: true, shiba: false, rabbit: false, squirrel: false, deer: true, heron: false, frog: true, hedgehog: true, snowFox: false, redFox: false, turtle: false, owl: false, mandarinDuck: false, kingfisher: false, tanuki: true, crane: false, snowMonkey: false, otter: true },
        mistOpacityBoost: 0.92,
        smokeOpacityBoost: 0.76,
        studioGlowBoost: 1.0,
    },
    // Month 8: Mưa Ngâu Nặng Hạt — Heavy 2-tier monsoon rain (230 streaks!) + dense storm clouds + wind gusts + river splashes
    8: {
        month: 8,
        seasonKey: 'monsoonRain',
        icon: 'rain',
        primaryKind: 'rain',
        primaryColorsLight: ['#23405c', '#2e5273', '#3b658a'],
        primaryColorsDark: ['#93c5fd', '#61e8ff', '#e2e8f0'],
        primaryCountDesktop: 230,
        primaryCountMobile: 115,
        primarySizeDesktop: 0.172,
        primarySizeMobile: 0.188,
        primaryFallSpeed: 0.78,
        primaryDriftX: 0.165,
        primaryOpacityLight: 0.74,
        primaryOpacityDark: 0.58,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 12,
        moteCountMobile: 8,
        moteOpacityLight: 0.12,
        moteOpacityDark: 0.30,
        windStrength: 1.44,
        windGustStrength: 0.95,
        cloudCover: 0.94,
        cloudColorLight: '#d3e0eb',
        cloudShadowLight: '#7691aa',
        cloudColorDark: '#12263d',
        rainIntensity: 'heavy',
        rainRippleStrength: 1.48,
        rainSplashStrength: 0.95,
        riverDriftKind: 'leaf',
        riverDriftCountDesktop: 10,
        riverDriftCountMobile: 5,
        fishJumpIntervalSec: 0,
        atmosphereColorLight: '#476985',
        atmosphereOpacityLight: 0.21,
        atmosphereColorDark: '#0f2942',
        atmosphereOpacityDark: 0.22,
        godRayStrengthLight: 0,
        skyLanternCountDark: 0,
        moonPhaseDark: 'none',
        moonGlowDark: 0,
        butterflyCountLight: 0,
        birdsEnabledLight: false,
        birdFlockStyle: 'none',
        egretEnabledLight: false,
        swimmingFishCount: 0,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 0,
        fauna: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: true, hedgehog: false, snowFox: false, redFox: false, turtle: false, owl: false, mandarinDuck: false, kingfisher: false, tanuki: false, crane: false, snowMonkey: false, otter: true },
        faunaDark: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: true, hedgehog: false, snowFox: false, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: false, crane: false, snowMonkey: false, otter: true },
        mistOpacityBoost: 1.60,
        smokeOpacityBoost: 0.85,
        studioGlowBoost: 1.22,
    },
    // Month 9: Thu Vàng Trung Thu — Golden autumn leaves tumbling + river drift + Koi + Dark Harvest Moon & 7 lanterns
    9: {
        month: 9,
        seasonKey: 'midAutumn',
        icon: 'leaf',
        primaryKind: 'leaf',
        primaryColorsLight: ['#b91c1c', '#d97706', '#ea580c'],
        primaryColorsDark: ['#ea580c', '#f59e0b', '#fbbf24'],
        primaryCountDesktop: 51,
        primaryCountMobile: 26,
        primarySizeDesktop: 0.106,
        primarySizeMobile: 0.122,
        primaryFallSpeed: 0.044,
        primaryDriftX: 0.040,
        primaryOpacityLight: 0.94,
        primaryOpacityDark: 0.78,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 52,
        moteCountMobile: 26,
        moteOpacityLight: 0.34,
        moteOpacityDark: 0.64,
        windStrength: 1.08,
        windGustStrength: 0.58,
        cloudCover: 0.46,
        cloudColorLight: '#fff7e8',
        cloudShadowLight: '#dfc8af',
        cloudColorDark: '#33242b',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'leaf',
        riverDriftCountDesktop: 13,
        riverDriftCountMobile: 7,
        fishJumpIntervalSec: 11,
        atmosphereColorLight: '#f59e0b',
        atmosphereOpacityLight: 0.14,
        atmosphereColorDark: '#451a03',
        atmosphereOpacityDark: 0.12,
        godRayStrengthLight: 0.36,
        skyLanternCountDark: 7,
        moonPhaseDark: 'full',
        moonGlowDark: 0.96,
        butterflyCountLight: 0,
        birdsEnabledLight: true,
        birdFlockStyle: 'swallows',
        egretEnabledLight: false,
        swimmingFishCount: 0,
        eaveLanternsEnabled: true,
        beeCountLight: 0,
        dragonflyCountLight: 0,
        fauna: { cat: true, shiba: false, rabbit: false, squirrel: true, deer: false, heron: false, frog: false, hedgehog: false, snowFox: false, redFox: true, turtle: false, owl: true, mandarinDuck: true, kingfisher: false, tanuki: true, crane: false, snowMonkey: false, otter: false },
        faunaDark: { cat: true, shiba: false, rabbit: true, squirrel: false, deer: false, heron: false, frog: false, hedgehog: false, snowFox: false, redFox: true, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: false, snowMonkey: false, otter: true },
        mistOpacityBoost: 1.0,
        smokeOpacityBoost: 1.02,
        studioGlowBoost: 1.12,
    },
    // Month 10: Gió Thu Lá Phong — Vivid curling autumn wind ribbons + abundant tumbling crimson maple + river leaves + Koi
    10: {
        month: 10,
        seasonKey: 'midAutumn',
        icon: 'leaf',
        primaryKind: 'leaf',
        primaryColorsLight: ['#b91c1c', '#ea580c', '#d97706'],
        primaryColorsDark: ['#ea580c', '#f59e0b', '#fbbf24'],
        primaryCountDesktop: 76,
        primaryCountMobile: 38,
        primarySizeDesktop: 0.110,
        primarySizeMobile: 0.126,
        primaryFallSpeed: 0.048,
        primaryDriftX: 0.048,
        primaryOpacityLight: 0.95,
        primaryOpacityDark: 0.80,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 48,
        moteCountMobile: 24,
        moteOpacityLight: 0.32,
        moteOpacityDark: 0.60,
        windStrength: 1.28,
        windGustStrength: 0.90,
        cloudCover: 0.52,
        cloudColorLight: '#fdf3e7',
        cloudShadowLight: '#d4bca8',
        cloudColorDark: '#2c1f24',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'leaf',
        riverDriftCountDesktop: 18,
        riverDriftCountMobile: 10,
        fishJumpIntervalSec: 12,
        atmosphereColorLight: '#ea580c',
        atmosphereOpacityLight: 0.12,
        atmosphereColorDark: '#431407',
        atmosphereOpacityDark: 0.10,
        godRayStrengthLight: 0.28,
        skyLanternCountDark: 6,
        moonPhaseDark: 'full',
        moonGlowDark: 0.90,
        butterflyCountLight: 0,
        birdsEnabledLight: true,
        birdFlockStyle: 'geeseV',
        egretEnabledLight: false,
        swimmingFishCount: 0,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 0,
        fauna: { cat: true, shiba: true, rabbit: false, squirrel: true, deer: false, heron: false, frog: false, hedgehog: false, snowFox: false, redFox: true, turtle: false, owl: false, mandarinDuck: true, kingfisher: false, tanuki: true, crane: false, snowMonkey: false, otter: false },
        faunaDark: { cat: true, shiba: true, rabbit: false, squirrel: false, deer: false, heron: false, frog: false, hedgehog: false, snowFox: false, redFox: true, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: false, snowMonkey: false, otter: false },
        mistOpacityBoost: 1.06,
        smokeOpacityBoost: 1.08,
        studioGlowBoost: 1.10,
    },
    // Month 11: Chính Thu Gió Lốc — Peak autumn maple storm (136 tumbling leaves + maximum curling wind + dense crimson river drift)
    11: {
        month: 11,
        seasonKey: 'deepAutumn',
        icon: 'leaf',
        primaryKind: 'leaf',
        primaryColorsLight: ['#991b1b', '#dc2626', '#ea580c'],
        primaryColorsDark: ['#dc2626', '#ea580c', '#f59e0b'],
        primaryCountDesktop: 108,
        primaryCountMobile: 54,
        primarySizeDesktop: 0.114,
        primarySizeMobile: 0.130,
        primaryFallSpeed: 0.054,
        primaryDriftX: 0.062,
        primaryOpacityLight: 0.96,
        primaryOpacityDark: 0.82,
        secondaryKind: 'none',
        secondaryCountDesktop: 0,
        secondaryCountMobile: 0,
        moteCountDesktop: 42,
        moteCountMobile: 22,
        moteOpacityLight: 0.28,
        moteOpacityDark: 0.56,
        windStrength: 1.54,
        windGustStrength: 1.0,
        cloudCover: 0.64,
        cloudColorLight: '#f3ebe6',
        cloudShadowLight: '#c2b6b0',
        cloudColorDark: '#262022',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'leaf',
        riverDriftCountDesktop: 21,
        riverDriftCountMobile: 11,
        fishJumpIntervalSec: 0,
        atmosphereColorLight: '#c2410c',
        atmosphereOpacityLight: 0.10,
        atmosphereColorDark: '#1c1917',
        atmosphereOpacityDark: 0.10,
        godRayStrengthLight: 0.18,
        skyLanternCountDark: 0,
        moonPhaseDark: 'crescent',
        moonGlowDark: 0.82,
        butterflyCountLight: 0,
        birdsEnabledLight: true,
        birdFlockStyle: 'geeseV',
        egretEnabledLight: false,
        swimmingFishCount: 5,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 0,
        fauna: { cat: false, shiba: false, rabbit: false, squirrel: true, deer: false, heron: false, frog: false, hedgehog: true, snowFox: false, redFox: true, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: false, crane: true, snowMonkey: true, otter: false },
        faunaDark: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: false, hedgehog: true, snowFox: false, redFox: true, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: false, snowMonkey: true, otter: false },
        mistOpacityBoost: 1.18,
        smokeOpacityBoost: 1.18,
        studioGlowBoost: 1.14,
    },
    // Month 12: Đông Tuyết Rơi Dày — Unmistakable 2-tier crisp snowfall (220/110 varied-size frost-haloed flakes!)
    // backed by cool silver-blue overcast winter clouds + winter wind gusts + 6 last autumn maple leaves + cozy studio glow!
    12: {
        month: 12,
        seasonKey: 'earlyWinter',
        icon: 'snow',
        primaryKind: 'snow',
        primaryColorsLight: ['#ffffff', '#f8fafc', '#e0f2fe'],
        primaryColorsDark: ['#ffffff', '#e0f2fe', '#bae6fd'],
        primaryCountDesktop: 176,
        primaryCountMobile: 88,
        primarySizeDesktop: 0.122,
        primarySizeMobile: 0.136,
        primaryFallSpeed: 0.072,
        primaryDriftX: 0.044,
        primaryOpacityLight: 0.98,
        primaryOpacityDark: 0.92,
        secondaryKind: 'leaf',
        secondaryCountDesktop: 5,
        secondaryCountMobile: 2,
        moteCountDesktop: 18,
        moteCountMobile: 10,
        moteOpacityLight: 0.20,
        moteOpacityDark: 0.44,
        windStrength: 1.08,
        windGustStrength: 0.78,
        cloudCover: 0.84,
        cloudColorLight: '#dbe8f5',
        cloudShadowLight: '#8ea8c4',
        cloudColorDark: '#1e3a5f',
        rainIntensity: 'none',
        rainRippleStrength: 0,
        rainSplashStrength: 0,
        riverDriftKind: 'leaf',
        riverDriftCountDesktop: 6,
        riverDriftCountMobile: 4,
        fishJumpIntervalSec: 0,
        atmosphereColorLight: '#93c5fd',
        atmosphereOpacityLight: 0.17,
        atmosphereColorDark: '#1e3a5f',
        atmosphereOpacityDark: 0.18,
        godRayStrengthLight: 0,
        skyLanternCountDark: 0,
        moonPhaseDark: 'crescent',
        moonGlowDark: 0.84,
        butterflyCountLight: 0,
        birdsEnabledLight: false,
        birdFlockStyle: 'none',
        egretEnabledLight: false,
        swimmingFishCount: 0,
        eaveLanternsEnabled: false,
        beeCountLight: 0,
        dragonflyCountLight: 0,
        fauna: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: false, hedgehog: false, snowFox: true, redFox: false, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: true, snowMonkey: true, otter: false },
        faunaDark: { cat: false, shiba: false, rabbit: false, squirrel: false, deer: false, heron: false, frog: false, hedgehog: false, snowFox: true, redFox: true, turtle: false, owl: true, mandarinDuck: false, kingfisher: false, tanuki: true, crane: false, snowMonkey: true, otter: false },
        mistOpacityBoost: 1.38,
        smokeOpacityBoost: 1.42,
        studioGlowBoost: 1.28,
    },
};

export function getHeroSeasonProfile(month: number): HeroSeasonProfile {
    return SEASON_PROFILES[clampMonth(month)];
}

export type HeroFaunaKey = keyof HeroSeasonFaunaFlags;
export type HeroFaunaPlacementRef = 'val' | 'stu' | 'pier';

export interface HeroFaunaPlacement {
    ref: HeroFaunaPlacementRef;
    x: number;
    y: number;
    heightFrac: number;
    zBias: number;
    renderOrder: number;
    warmRim: number;
}

const spot = (
    ref: HeroFaunaPlacementRef,
    x: number,
    y: number,
    heightFrac: number,
    zBias: number,
    renderOrder: number,
    warmRim = 0,
): HeroFaunaPlacement => ({ ref, x, y, heightFrac, zBias, renderOrder, warmRim });

/**
 * Resolve natural, collision-free fauna spot varying dynamically by month AND Light/Dark time-of-day.
 */
export function getHeroFaunaPlacement(
    key: HeroFaunaKey,
    month: number,
    theme: 'light' | 'dark',
): HeroFaunaPlacement {
    const m = clampMonth(month);
    const isDark = theme === 'dark';

    switch (key) {
        case 'cat':
            if (isDark) {
                return m === 3 || m === 6 || m === 9
                    ? spot('stu', 0.684, 0.628, 0.0384, 0.0130, 13, 0.92)
                    : spot('stu', 0.726, 0.630, 0.0384, 0.0130, 13, 0.88);
            }
            if (m === 4 || m === 10) return spot('stu', 0.684, 0.628, 0.0384, 0.0130, 13, 0.85);
            if (m === 6 || m === 7) return spot('stu', 0.768, 0.626, 0.0384, 0.0130, 13, 0.85);
            return spot('stu', 0.726, 0.630, 0.0384, 0.0130, 13, 0.85);

        case 'shiba':
            if (isDark) {
                return m === 1
                    ? spot('stu', 0.642, 0.664, 0.050, 0.0132, 13, 0.68)
                    : spot('stu', 0.606, 0.668, 0.050, 0.0132, 13, 0.55);
            }
            return m === 10
                ? spot('val', 0.556, 0.668, 0.050, 0.0156, 16, 0.35)
                : spot('stu', 0.606, 0.668, 0.050, 0.0132, 13, 0.55);

        case 'owl':
            if (isDark) {
                if (m === 2 || m === 4 || m === 8) {
                    return spot('val', 0.833, 0.723, 0.038, 0.0166, 17, 0.25);
                }
                if (m === 6 || m === 10 || m === 12) {
                    return spot('stu', 0.778, 0.440, 0.038, 0.0134, 13, 0.35);
                }
                return spot('stu', 0.556, 0.474, 0.038, 0.0134, 13, 0.55);
            }
            return m === 9 || m === 12
                ? spot('stu', 0.778, 0.440, 0.038, 0.0134, 13, 0.35)
                : spot('stu', 0.580, 0.464, 0.038, 0.0134, 13, 0.45);

        case 'snowFox':
            return isDark
                ? spot('stu', 0.648, 0.662, 0.046, 0.0133, 13, 0.65)
                : spot('val', 0.592, 0.676, 0.046, 0.0156, 16, 0.45);

        case 'tanuki':
            if (isDark) {
                return m === 3 || m === 7 || m === 10 || m === 11
                    ? spot('stu', 0.768, 0.682, 0.048, 0.0135, 13, 0.50)
                    : spot('val', 0.865, 0.688, 0.048, 0.0165, 17, 0.35);
            }
            return m === 10
                ? spot('stu', 0.768, 0.682, 0.048, 0.0135, 13, 0.45)
                : spot('val', 0.865, 0.688, 0.048, 0.0165, 17, 0.35);

        case 'kingfisher':
            if (m === 4 || m === 7) return spot('val', 0.398, 0.636, 0.028, 0.0156, 16, 0);
            if (m === 5) return spot('pier', 0.692, 0.878, 0.030, 0.0012, 17, 0);
            return spot('val', 0.833, 0.723, 0.030, 0.0166, 17, 0);

        case 'otter':
            if (isDark) {
                return m === 2 || m === 5 || m === 7 || m === 9
                    ? spot('pier', 0.672, 0.808, 0.038, 0.0011, 17, 0)
                    : spot('val', 0.246, 0.798, 0.036, 0.0161, 16, 0);
            }
            return m === 5 || m === 7
                ? spot('val', 0.562, 0.752, 0.036, 0.0161, 16, 0)
                : spot('val', 0.246, 0.798, 0.036, 0.0161, 16, 0);

        case 'mandarinDuck':
            if (m === 3 || m === 10) return spot('val', 0.438, 0.822, 0.034, 0.0159, 16, 0);
            if (m === 4) return spot('val', 0.565, 0.870, 0.035, 0.0159, 16, 0);
            return spot('val', 0.408, 0.748, 0.032, 0.0159, 16, 0);

        case 'crane':
            if (isDark) {
                return m === 1
                    ? spot('val', 0.238, 0.574, 0.056, 0.0038, 4, 0)
                    : spot('val', 0.312, 0.568, 0.056, 0.0038, 4, 0);
            }
            return m === 2 || m === 12
                ? spot('val', 0.238, 0.574, 0.056, 0.0038, 4, 0)
                : spot('val', 0.312, 0.568, 0.056, 0.0038, 4, 0);

        case 'deer':
            if (isDark) {
                return m === 7
                    ? spot('val', 0.220, 0.542, 0.044, 0.0036, 4, 0)
                    : spot('val', 0.268, 0.550, 0.046, 0.0036, 4, 0);
            }
            return m === 4
                ? spot('val', 0.220, 0.542, 0.044, 0.0036, 4, 0)
                : spot('val', 0.268, 0.550, 0.046, 0.0036, 4, 0);

        case 'snowMonkey':
            if (isDark) {
                return m === 12
                    ? spot('val', 0.532, 0.678, 0.044, 0.0154, 16, 0.35)
                    : spot('val', 0.445, 0.630, 0.044, 0.0154, 16, 0);
            }
            return m === 11
                ? spot('val', 0.532, 0.678, 0.044, 0.0154, 16, 0.25)
                : spot('val', 0.445, 0.630, 0.044, 0.0154, 16, 0);

        case 'redFox':
            if (isDark) {
                return m === 9 || m === 12
                    ? spot('val', 0.214, 0.672, 0.044, 0.0156, 16, 0)
                    : spot('val', 0.158, 0.680, 0.044, 0.0156, 16, 0);
            }
            return m === 10
                ? spot('val', 0.214, 0.672, 0.044, 0.0156, 16, 0)
                : spot('val', 0.158, 0.680, 0.044, 0.0156, 16, 0);

        case 'rabbit':
            if (isDark) {
                return m === 3
                    ? spot('val', 0.194, 0.718, 0.036, 0.0155, 16, 0)
                    : spot('val', 0.132, 0.720, 0.036, 0.0155, 16, 0);
            }
            return m === 3
                ? spot('val', 0.194, 0.718, 0.036, 0.0155, 16, 0)
                : spot('val', 0.132, 0.720, 0.036, 0.0155, 16, 0);

        case 'squirrel':
            return m === 9
                ? spot('val', 0.352, 0.628, 0.034, 0.0155, 16, 0)
                : spot('val', 0.502, 0.742, 0.036, 0.0155, 16, 0);

        case 'hedgehog':
            if (isDark) {
                return m === 3 || m === 6 || m === 11
                    ? spot('val', 0.568, 0.678, 0.028, 0.0152, 16, 0.45)
                    : spot('val', 0.495, 0.628, 0.028, 0.0152, 15, 0.30);
            }
            return m === 7
                ? spot('val', 0.568, 0.678, 0.028, 0.0152, 16, 0.35)
                : spot('val', 0.495, 0.628, 0.028, 0.0152, 15, 0.30);

        case 'turtle':
            return m === 4 || m === 6
                ? spot('val', 0.512, 0.748, 0.030, 0.0157, 16, 0)
                : spot('val', 0.295, 0.784, 0.030, 0.0157, 16, 0);

        case 'frog':
            if (isDark) {
                return m === 2 || m === 5 || m === 7
                    ? spot('val', 0.452, 0.728, 0.025, 0.0158, 16, 0)
                    : spot('val', 0.586, 0.784, 0.025, 0.0158, 16, 0);
            }
            return m === 5
                ? spot('val', 0.452, 0.728, 0.025, 0.0158, 16, 0)
                : spot('val', 0.586, 0.784, 0.025, 0.0158, 16, 0);

        case 'heron':
        default:
            return m === 2 || m === 5
                ? spot('pier', 0.736, 0.812, 0.064, 0.001, 17, 0)
                : spot('pier', 0.654, 0.788, 0.064, 0.001, 17, 0);
    }
}
