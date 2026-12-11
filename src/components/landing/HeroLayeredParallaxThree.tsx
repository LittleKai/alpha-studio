import React, { useEffect, useMemo, useRef, useState } from 'react';
import type * as ThreeNS from 'three';
import {
    HERO_MOTION_CONFIG,
    HERO_PARALLAX_CONFIG,
    blendParallaxInput,
    computeAmbientDrift,
    computeBoatMotion,
    computeCoverPlaneSize,
    computeLayerTransform,
    computeOffAxisCamera,
    getHeroDioramaUrls,
    smoothParallaxStep,
} from '../../utils/heroParallaxMath';
import {
    computeCopyZoneOpacityFactor,
    computeRiverDriftPoint,
    getHeroSeasonProfile,
    type HeroMoonPhase,
    type HeroPrimaryParticleKind,
    type HeroRiverDriftKind,
    type HeroSeasonProfile,
} from '../../utils/heroSeasonalEffects';

function moonPhaseCode(phase: HeroMoonPhase): number {
    if (phase === 'crescent') return 1;
    if (phase === 'half') return 2;
    if (phase === 'full') return 3;
    return 0;
}

interface HeroLayeredParallaxThreeProps {
    theme: 'light' | 'dark';
    stillAlt: string;
    month: number;
    reduceMotion?: boolean;
}

const FULL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * L0 Far Sky & Distant Misty Mountains shader:
 * Preserves exact sRGB sky, adds delicate pinpoint twinkling stars in nocturnal sky,
 * and paints a crisp 3-phase Washi watercolor moon (crescent / half / full) in the
 * upper-left open starry sky gap — naturally BEHIND drifting clouds & L1 mountain ridge!
 */
const SKY_FRAG = /* glsl */ `
uniform sampler2D uSkyMap;
uniform float uTime;
uniform float uIsDark;
uniform float uMoonPhase;
uniform float uMoonGlow;

varying vec2 vUv;

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
    vec4 base = texture2D(uSkyMap, vUv);

    if (uIsDark > 0.5) {
        // Moon placed cleanly in the open starry upper-center-left sky gap (right of headline, left of cliff pine!)
        vec2 moonCenter = vec2(0.365, 0.872);
        vec2 md = (vUv - moonCenter) * vec2(1.777, 1.0);
        float mr = length(md);
        float R = 0.036;
        float moonOcc = uMoonPhase > 0.5 ? smoothstep(R + 0.004, R - 0.002, mr) : 0.0;

        if (vUv.y > 0.64) {
            vec2 starScale = vec2(170.0, 96.0);
            vec2 cellId = floor(vUv * starScale);
            vec2 cellUv = fract(vUv * starScale) - 0.5;
            float h = hash21(cellId);
            if (h > 0.985) {
                vec2 jitter = vec2(fract(h * 19.7) - 0.5, fract(h * 53.3) - 0.5) * 0.45;
                float dist = length(cellUv - jitter);
                float dotCore = smoothstep(0.16, 0.03, dist);
                float luma = dot(base.rgb, vec3(0.2126, 0.7152, 0.0722));
                float isNightSky = smoothstep(0.11, 0.03, luma);
                float tw = 0.45 + 0.55 * sin(uTime * (1.5 + fract(h * 37.0) * 2.4) + h * 100.0);
                float skyFade = smoothstep(0.64, 0.82, vUv.y);
                base.rgb += vec3(0.76, 0.91, 1.0) * dotCore * isNightSky * tw * skyFade * (1.0 - moonOcc) * 0.40;
            }
        }

        // Crisp illustrated 3-phase watercolor moon (1=crescent, 2=half, 3=full)
        if (uMoonPhase > 0.5 && uMoonGlow > 0.01 && mr < 0.24) {
            float disc = smoothstep(R + 0.0018, R - 0.0015, mr);
            float litMask = 1.0;
            float rimLine = 0.0;

            if (uMoonPhase < 1.5) {
                // Phase 1: Crisp tilted waxing crescent moon (Trăng khuyết lưỡi liềm)
                vec2 cutCenter = vec2(0.0165, 0.0055);
                float cutR = R * 0.90;
                float cutD = length(md - cutCenter);
                litMask = smoothstep(cutR - 0.0016, cutR + 0.0018, cutD);
                rimLine = smoothstep(0.0028, 0.0006, abs(cutD - cutR)) * disc;
            } else if (uMoonPhase < 2.5) {
                // Phase 2: Crisp Japanese half-moon (Trăng bán nguyệt) with gentle spherical terminator
                float termX = -md.x - md.y * 0.14 + 0.0022 * cos(clamp(md.y / R, -1.0, 1.0) * 1.57);
                litMask = smoothstep(-0.0022, 0.0022, termX);
                rimLine = smoothstep(0.0026, 0.0005, abs(termX)) * disc;
            }

            float litDisc = disc * litMask;
            float outerStroke = smoothstep(0.0028, 0.0006, abs(mr - R)) * (0.28 + 0.72 * litMask);

            // Delicate hand-painted watercolor lunar craters & mare shading inside the lit surface
            vec2 mUv = md / R;
            float mare = skyNoise(mUv * 3.4 + vec2(1.8, 2.3)) * 0.60
                       + skyNoise(mUv * 7.2 + vec2(4.1, 0.7)) * 0.40;
            float craterWash = smoothstep(0.42, 0.78, mare);

            vec3 warmIvory = mix(vec3(0.98, 0.96, 0.89), vec3(1.0, 0.96, 0.80), step(2.5, uMoonPhase));
            vec3 craterCol = mix(vec3(0.78, 0.77, 0.70), vec3(0.84, 0.75, 0.56), step(2.5, uMoonPhase));
            vec3 moonSurf = mix(warmIvory, craterCol, craterWash * 0.30);
            // Subtle sunlit edge highlight + crisp ink outline accent
            moonSurf = mix(moonSurf, vec3(0.22, 0.29, 0.40), outerStroke * 0.36 + rimLine * 0.28);

            // Faint dark-side earthshine silhouette for crescent/half so the lunar sphere reads crisply
            float darkSide = disc * (1.0 - litMask);
            vec3 earthshine = vec3(0.10, 0.16, 0.26);
            base.rgb = mix(base.rgb, earthshine, darkSide * 0.44);

            // Soft atmospheric lunar glow smoothly fading to exact 0.0 well inside mr < 0.24 (zero hard halo boundary!)
            float phaseLum = uMoonPhase > 2.5 ? 1.0 : (uMoonPhase > 1.5 ? 0.65 : 0.46);
            float breathe = 0.94 + 0.06 * sin(uTime * 0.6);
            float haloFade = smoothstep(0.23, 0.045, mr);
            float halo = (exp(-mr * 15.0) * 0.30 + exp(-mr * 6.0) * 0.11) * haloFade * phaseLum * uMoonGlow * breathe;
            vec3 haloCol = mix(vec3(0.80, 0.88, 0.98), vec3(0.98, 0.88, 0.64), step(2.5, uMoonPhase));
            base.rgb += haloCol * halo * (1.0 - litDisc * 0.82);

            base.rgb = mix(base.rgb, moonSurf, litDisc * 0.97);
        }
    }

    gl_FragColor = vec4(base.rgb, 1.0);
    #include <colorspace_fragment>
}
`;

/**
 * Root-Anchored Cantilever Wind-Sway + Fine Leaf Flutter Shader for isolated tree & reed layers:
 *   - Pins trunk/roots/rocks at 0.0px below uPivotY
 *   - Smoothly bends upper canopy/reed tips in unified seasonal breeze waves + fine leaf rustle
 *   - Optional horizontal gate [uMinX..uMaxX] lets trail stones/fences/boulders stay 100% rigid!
 */
const WIND_SWAY_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform float uWindStrength;
uniform float uPivotY;
uniform float uCrownH;
uniform float uBendAmp;
uniform float uPhase;
uniform float uMinX;
uniform float uMaxX;
uniform float uInvertY;

varying vec2 vUv;

void main() {
    float rawH = uInvertY > 0.5
        ? (uPivotY - vUv.y) / max(0.05, uCrownH)
        : (vUv.y - uPivotY) / max(0.05, uCrownH);
    float h = pow(clamp(rawH, 0.0, 1.0), 1.42);
    float gateX = smoothstep(uMinX - 0.025, uMinX + 0.025, vUv.x)
                * (1.0 - smoothstep(uMaxX - 0.025, uMaxX + 0.025, vUv.x));
    float w = h * gateX * uWindStrength;

    vec2 uv = vUv;
    if (w > 0.001) {
        float macroWave = sin(uTime * 0.95 + uPhase - vUv.x * 3.0) * 0.65
                        + sin(uTime * 1.85 + uPhase * 1.7 + vUv.y * 2.2) * 0.35;
        float leafFlutter = sin(uTime * 3.1 + vUv.x * 28.0 + vUv.y * 22.0 + uPhase) * 0.00085;
        uv.x -= (macroWave * uBendAmp + leafFlutter) * w;
        uv.y += abs(macroWave) * uBendAmp * 0.16 * w;
    }

    vec4 col = texture2D(uMap, clamp(uv, 0.001, 0.999));
    gl_FragColor = col;
    #include <colorspace_fragment>
}
`;

/**
 * L1 Valley, Unobstructed Stream, Lively Silky 2-Tier Waterfall & Far Background Forest Sway:
 *   R = calm river water ripples + specular glints + dark-mode warm studio window reflection + Aug raindrop rings
 *   G = lively silky unidirectional downward waterfall advection (boosted slightly over V2, zero jitter)
 *   B = subtle breeze on far distant background ridge crowns (hero trees now live on dedicated isolated layers!)
 */
const WATER_VALLEY_FRAG = /* glsl */ `
uniform sampler2D uValleyMap;
uniform sampler2D uFxMask;
uniform float uTime;
uniform float uIsDark;
uniform float uWindStrength;
uniform float uRainRipples;
uniform float uRainSplash;
uniform float uStudioGlowBoost;

varying vec2 vUv;

float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.12);
    return fract(p.x * p.y);
}

void main() {
    vec3 fx = texture2D(uFxMask, vUv).rgb;
    float waterMask = fx.r;
    float fallMask = fx.g;
    float farCrownSway = fx.b;

    vec2 uv = vUv;

    // 1) Calm horizontal river ripples strictly clipped to unobstructed river water
    if (waterMask > 0.01) {
        float w1 = sin(vUv.y * 125.0 - uTime * 1.85 + vUv.x * 15.0);
        float w2 = cos(vUv.y * 210.0 - uTime * 2.65 - vUv.x * 21.0);
        uv.x += (w1 * 0.00135 + w2 * 0.00055) * waterMask;
        uv.y += sin(vUv.x * 60.0 + uTime * 1.25) * 0.00038 * waterMask;
    }

    // 2) Lively silky unidirectional downward 2-tier waterfall advection (boosted energy, smooth silk flow)
    if (fallMask > 0.01) {
        float slowDrift = sin(vUv.y * 46.0 + uTime * 3.6 + vUv.x * 15.0);
        float fineSilk = sin(vUv.y * 92.0 + uTime * 5.2 - vUv.x * 24.0);
        uv.x += slowDrift * 0.00082 * fallMask;
        uv.y += (slowDrift * 0.00145 + fineSilk * 0.00072) * fallMask;
    }

    // 3) Subtle breeze wave strictly on far distant hillside crowns
    if (farCrownSway > 0.01) {
        float breezeWave = sin(uTime * 0.80 - vUv.x * 4.2 + vUv.y * 2.8) * 0.65
                         + sin(uTime * 1.60 - vUv.x * 9.5) * 0.35;
        uv.x += breezeWave * 0.00125 * farCrownSway * uWindStrength;
        uv.y += cos(uTime * 0.90 - vUv.x * 5.0) * 0.00030 * farCrownSway * uWindStrength;
    }

    vec4 base = texture2D(uValleyMap, clamp(uv, 0.001, 0.999));

    // Sunlit / moonlit water specular glints + warm studio light reflection in Dark mode
    if (waterMask > 0.04) {
        float spark = pow(max(0.0, sin(vUv.x * 165.0 + uTime * 2.0 + sin(vUv.y * 86.0)) *
                                   sin(vUv.y * 145.0 - uTime * 1.55 + vUv.x * 30.0)), 6.0);
        vec3 glintCol = mix(vec3(1.0, 0.98, 0.90), vec3(0.42, 0.91, 1.0), uIsDark);
        base.rgb += glintCol * spark * waterMask * mix(0.095, 0.14, uIsDark);

        // Warm golden studio window light shimmering softly across the night river in front of L3 studio
        if (uIsDark > 0.5) {
            float refX = exp(-pow((vUv.x - 0.68) / 0.17, 2.0));
            float refY = smoothstep(0.02, 0.24, vUv.y) * (1.0 - smoothstep(0.24, 0.36, vUv.y));
            float shimmer = 0.60 + 0.40 * sin(vUv.y * 160.0 - uTime * 2.2 + sin(vUv.x * 45.0));
            base.rgb += vec3(1.0, 0.74, 0.36) * refX * refY * shimmer * waterMask * 0.15 * uStudioGlowBoost;
        }

        // Expanding concentric raindrop ripples across the stream (gentle in Feb/May, bold in Aug!)
        if (uRainRipples > 0.01) {
            vec2 rGrid = vUv * vec2(26.0, 14.0);
            vec2 rId = floor(rGrid);
            vec2 rUv = fract(rGrid) - 0.5;
            float rnd = hash21(rId);
            float threshold = mix(0.68, 0.32, clamp(uRainRipples / 1.4, 0.0, 1.0));
            if (rnd > threshold) {
                float cycle = fract(uTime * (0.48 + fract(rnd * 17.3) * 0.42) + rnd * 10.0);
                float radius = cycle * 0.46;
                // Foreshortened elliptical water ring
                float ring = exp(-pow((length(rUv * vec2(1.0, 1.55)) - radius) / 0.055, 2.0))
                           * (1.0 - cycle) * smoothstep(0.0, 0.12, cycle);
                vec3 rCol = mix(vec3(0.96, 0.99, 1.0), vec3(0.55, 0.92, 1.0), uIsDark);
                base.rgb += rCol * ring * waterMask * uRainRipples * mix(0.25, 0.30, uIsDark);
            }
        }

        // Tiny crisp raindrop splash crowns popping off the river surface during heavier rain
        if (uRainSplash > 0.01) {
            vec2 sGrid = vUv * vec2(44.0, 24.0);
            vec2 sId = floor(sGrid);
            vec2 sUv = fract(sGrid) - vec2(0.5, 0.25);
            float sr = hash21(sId + 19.7);
            if (sr > mix(0.84, 0.50, uRainSplash)) {
                float cyc = fract(uTime * (1.8 + fract(sr * 23.1) * 1.4) + sr * 17.0);
                float jumpY = sin(cyc * 3.14159) * 0.36;
                float drop = smoothstep(0.11, 0.02, length((sUv - vec2(0.0, jumpY)) * vec2(1.4, 0.85)));
                float crown = smoothstep(0.16, 0.03, length((sUv - vec2(0.0, 0.02)) * vec2(0.85, 2.1)))
                            * (1.0 - smoothstep(0.0, 0.55, cyc));
                vec3 spCol = mix(vec3(0.95, 0.98, 1.0), vec3(0.72, 0.94, 1.0), uIsDark);
                base.rgb += spCol * (drop * 0.85 + crown * 0.65) * (1.0 - cyc) * waterMask * uRainSplash * 0.42;
            }
        }
    }

    // Lively silky unidirectional downward waterfall foam bands (boosted speed & clarity)
    if (fallMask > 0.04) {
        float p1 = fract(vUv.y * 3.8 + uTime * 0.42 + sin(vUv.x * 55.0) * 0.08);
        float p2 = fract(vUv.y * 6.4 + uTime * 0.64 + 0.5 + cos(vUv.x * 75.0) * 0.06);
        float silk1 = pow(sin(p1 * 3.14159265), 2.6);
        float silk2 = pow(sin(p2 * 3.14159265), 2.6);
        float foam = (silk1 * 0.62 + silk2 * 0.38) * fallMask;
        vec3 foamCol = mix(vec3(0.97, 0.99, 1.0), vec3(0.68, 0.92, 1.0), uIsDark);
        base.rgb += foamCol * foam * mix(0.19, 0.23, uIsDark);
    }

    gl_FragColor = vec4(base.rgb, base.a);
    #include <colorspace_fragment>
}
`;

/**
 * Copy-Pocket-Safe Seasonal Atmosphere Tint Wash:
 * Shifts the lighting mood cleanly across Spring / Summer / Rainy Aug / Golden Autumn / Cool Winter
 * while attenuating smoothly to 0 in the upper-left copy pocket so WCAG headline contrast stays 6/6 green!
 */
const ATMOSPHERE_FRAG = /* glsl */ `
uniform vec3 uTintColor;
uniform float uTintOpacity;
varying vec2 vUv;

void main() {
    // Copy-pocket exclusion: fade tint down to 0 in upper-left headline/subtitle region (x < 0.36, y > 0.54)
    float dx = max(0.0, (vUv.x - 0.32) / 0.20);
    float dy = max(0.0, (0.56 - vUv.y) / 0.22);
    float copySafe = clamp(length(vec2(dx, dy)), 0.0, 1.0);

    float alpha = uTintOpacity * copySafe;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uTintColor, alpha);
    #include <colorspace_fragment>
}
`;

/**
 * Dual-zone Washi Valley Mist + Layered Watercolor Sky Clouds (renders BETWEEN L0 sky and L1 mountain ridge — 0 extra draw calls!).
 * Keeps upper-left headline pocket luminous and high-contrast (WCAG 5-gate safe) while building rich seasonal cloud decks across the open sky.
 */
const MIST_CLOUD_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uCloudCover;
uniform vec3 uCloudColor;
uniform vec3 uCloudShadow;
uniform float uWindStrength;
uniform float uIsDark;
varying vec2 vUv;

float n2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
        v += a * n2(p);
        p = p * 2.03 + vec2(11.3, 4.7);
        a *= 0.5;
    }
    return v;
}

void main() {
    // 1) Lower drifting Washi valley mist between L0 distant mountains and L1 hillside
    float bandY = smoothstep(0.42, 0.64, vUv.y) * (1.0 - smoothstep(0.80, 0.98, vUv.y));
    float bandX = 1.0 - smoothstep(0.44, 0.80, vUv.x);
    vec2 flowUv = vec2(vUv.x * 3.4 - uTime * 0.028, vUv.y * 2.6 + sin(uTime * 0.14) * 0.05);
    float mistDensity = smoothstep(0.35, 0.78, fbm(flowUv));
    float mistAlpha = mistDensity * bandY * bandX * uOpacity;

    // 2) Upper layered watercolor clouds (cumulus puffs in summer, moody overcast in Aug/Dec!)
    float skyBand = smoothstep(0.56, 0.76, vUv.y) * (1.0 - smoothstep(0.97, 1.0, vUv.y));
    float drift = uTime * (0.016 + 0.012 * uWindStrength);
    vec2 cUv1 = vec2(vUv.x * 4.4 - drift, vUv.y * 3.8 + 1.2);
    vec2 cUv2 = vec2(vUv.x * 7.6 - drift * 1.45 + 3.1, vUv.y * 6.2);
    float shape = fbm(cUv1) * 0.72 + fbm(cUv2) * 0.28;
    float lowCut = mix(0.64, 0.30, clamp(uCloudCover, 0.0, 1.0));
    float cloudMask = smoothstep(lowCut, lowCut + 0.28, shape) * skyBand;

    // Watercolor cloud shading (lit upper billow + cool/warm soft underside)
    float litSample = fbm(cUv1 + vec2(0.0, 0.22));
    float lighting = smoothstep(0.34, 0.76, litSample);
    vec3 cloudRgb = mix(uCloudShadow, uCloudColor, lighting);

    // Copy-pocket WCAG protection: keep upper-left headline area bright & crisp on Light mode
    float dx = max(0.0, (vUv.x - 0.30) / 0.18);
    float dy = max(0.0, (0.56 - vUv.y) / 0.20);
    float copySafe = clamp(length(vec2(dx, dy)), 0.0, 1.0);
    if (uIsDark < 0.5) {
        cloudRgb = mix(vec3(0.95, 0.98, 1.0), cloudRgb, 0.22 + 0.78 * copySafe);
    }
    float cloudOpacityScale = mix(0.28, 0.78, uCloudCover) * (0.28 + 0.72 * copySafe) * mix(1.0, 0.72, uIsDark);
    float cloudAlpha = cloudMask * cloudOpacityScale;

    float outAlpha = clamp(mistAlpha + cloudAlpha * (1.0 - mistAlpha), 0.0, 0.92);
    if (outAlpha < 0.004) discard;
    vec3 outCol = mix(uColor, cloudRgb, cloudAlpha / max(0.001, mistAlpha + cloudAlpha));
    gl_FragColor = vec4(outCol, outAlpha);
    #include <colorspace_fragment>
}
`;

/** Warm slanted golden sunbeams (God-rays) streaming from upper-right canopy during spring/summer daytime (kept clear of left copy!). */
const GODRAY_FRAG = /* glsl */ `
uniform float uTime;
uniform float uStrength;
varying vec2 vUv;

void main() {
    if (uStrength <= 0.005) discard;
    vec2 p = vUv - vec2(0.94, 1.06);
    float angle = atan(p.y, p.x);
    float dist = length(p);
    float rays = pow(0.5 + 0.5 * sin(angle * 15.0 + uTime * 0.24), 2.3) * 0.65
               + pow(0.5 + 0.5 * sin(angle * 25.0 - uTime * 0.18 + 1.4), 2.8) * 0.35;
    float radialFade = smoothstep(1.22, 0.14, dist) * smoothstep(0.04, 0.22, dist);
    float copySafe = smoothstep(0.36, 0.58, vUv.x);
    float breathe = 0.86 + 0.14 * sin(uTime * 0.45);
    float alpha = rays * radialFade * copySafe * breathe * uStrength * 0.30;
    gl_FragColor = vec4(1.0, 0.93, 0.70, alpha);
}
`;

/**
 * Periodic Minimalist Ink-Wash Flock of 3 Distant Birds gliding smoothly across the
 * upper-center misty sky gap (between headline and waterfall cliff — 100% clear of copy!).
 */
const BIRD_FLOCK_FRAG = /* glsl */ `
uniform float uTime;
uniform float uEnabled;
varying vec2 vUv;

float drawBird(vec2 uv, vec2 pos, float scale, float flap) {
    vec2 p = (uv - pos) * vec2(1.777, 1.0) / scale;
    if (abs(p.x) > 1.35 || abs(p.y) > 0.9) return 0.0;
    float ax = abs(p.x);
    // Graceful curved swallow/crane wings flapping smoothly
    float wingY = sin(ax * 2.2) * (0.28 + flap * 0.40) - ax * ax * 0.15;
    float thick = mix(0.135, 0.042, clamp(ax, 0.0, 1.0));
    float wing = smoothstep(thick, thick * 0.28, abs(p.y - wingY)) * smoothstep(1.18, 0.72, ax);
    float body = smoothstep(0.17, 0.05, length(p * vec2(1.5, 2.1)));
    return max(wing, body);
}

void main() {
    if (uEnabled < 0.5) discard;
    // 22s peaceful cycle: 14.5s gentle glide across the open upper-center misty sky gap + 7.5s calm pause
    float cycle = mod(uTime + 5.5, 22.0);
    if (cycle > 14.5) discard;
    float t = cycle / 14.5;
    float env = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.84, 1.0, t));

    // Curved arc gliding across the true open sky gap (x: 0.28 -> 0.56, y: 0.80 -> 0.94 UV),
    // cleanly right of the headline and naturally tucking behind the distant mountain ridge!
    vec2 lead = vec2(mix(0.28, 0.56, t), mix(0.80, 0.93, t) + sin(t * 3.14159) * 0.028);
    float b1 = drawBird(vUv, lead, 0.0195, sin(uTime * 5.0));
    float b2 = drawBird(vUv, lead + vec2(-0.036, -0.020), 0.0160, sin(uTime * 5.0 + 1.4));
    float b3 = drawBird(vUv, lead + vec2(-0.064, 0.015), 0.0135, sin(uTime * 5.0 + 2.9));

    float bird = clamp(b1 + b2 * 0.90 + b3 * 0.78, 0.0, 1.0);
    if (bird < 0.01) discard;
    gl_FragColor = vec4(0.16, 0.26, 0.36, bird * env * 0.78);
}
`;

/**
 * Illustrated Calligraphic / Ghibli-Style Curling Wind Ribbons sweeping gracefully across the valley.
 * Automatically fades clear of the upper-left copy pocket and disables cleanly on calm months.
 */
const WIND_GUST_FRAG = /* glsl */ `
uniform float uTime;
uniform float uGustStrength;
uniform float uIsDark;
varying vec2 vUv;

float windRibbon(vec2 uv, float baseY, float amp, float freq, float phase, float cycleLen, float timeOffset, float curlSide) {
    float cyc = mod(uTime + timeOffset, cycleLen);
    float dur = cycleLen * 0.56;
    if (cyc > dur) return 0.0;
    float t = cyc / dur;
    float env = smoothstep(0.0, 0.14, t) * (1.0 - smoothstep(0.78, 1.0, t));

    // Graceful S-wave sweeping right-to-left across valley (x: 1.02 -> 0.26)
    float headX = mix(1.02, 0.24, t);
    float tailLen = 0.29;
    float u = (uv.x - headX) / tailLen; // 0 at leading crest, 1 at trailing wisp
    float ribbonMask = 0.0;

    if (u >= 0.0 && u <= 1.0) {
        float waveY = baseY + sin(uv.x * freq + phase) * amp + cos(uv.x * freq * 0.55 - 1.2) * amp * 0.42;
        float taper = sin(u * 3.14159265);
        float thick = mix(0.0014, 0.0056, pow(taper, 0.82));
        float dist = abs(uv.y - waveY);
        ribbonMask = smoothstep(thick, thick * 0.22, dist) * taper;
    }

    // Expressive Japanese calligraphic spiral curl anchored cleanly at the leading crest
    float crestX = headX + 0.042;
    float crestY = baseY + sin(crestX * freq + phase) * amp + cos(crestX * freq * 0.55 - 1.2) * amp * 0.42;
    vec2 curlCenter = vec2(crestX, crestY + curlSide * 0.032);
    vec2 cp = (uv - curlCenter) * vec2(1.777, 1.0);
    float cr = length(cp);
    if (cr < 0.088) {
        float ang = atan(cp.y, cp.x);
        float uAng = fract((ang * curlSide + 1.5708) / 6.283185);
        float spiralR = 0.009 + uAng * 0.044;
        float arcMask = smoothstep(0.064, 0.012, cr) * smoothstep(0.004, 0.011, cr);
        float seamTaper = smoothstep(0.0, 0.10, uAng) * (1.0 - smoothstep(0.88, 1.0, uAng));
        float spiral = smoothstep(0.0064, 0.0016, abs(cr - spiralR)) * arcMask * seamTaper;
        // Inner delicate second loop
        float innerR = 0.006 + uAng * 0.019;
        float innerLoop = smoothstep(0.0048, 0.0014, abs(cr - innerR)) * smoothstep(0.032, 0.008, cr) * seamTaper * 0.78;
        ribbonMask = max(ribbonMask, max(spiral * 0.94, innerLoop));
    }

    return ribbonMask * env;
}

void main() {
    if (uGustStrength <= 0.01) discard;
    // Copy-pocket exclusion: fade softly to 0 over upper-left headline/subtitle
    float dx = max(0.0, (vUv.x - 0.32) / 0.16);
    float dy = max(0.0, (0.54 - vUv.y) / 0.18);
    float copySafe = clamp(length(vec2(dx, dy)), 0.0, 1.0);
    if (copySafe <= 0.01) discard;

    float r1 = windRibbon(vUv, 0.72, 0.048, 11.2, 0.4, 8.2, 1.8, 1.0);
    float r2 = windRibbon(vUv, 0.45, 0.038, 12.6, 2.2, 9.4, 5.4, -1.0);
    float r3 = windRibbon(vUv, 0.29, 0.028, 13.0, 4.1, 10.6, 3.5, 1.0);

    float stroke = clamp(r1 + r2 * 0.90 + r3 * 0.78, 0.0, 1.0);
    if (stroke < 0.01) discard;

    // Subtle dual-tone Washi brushstroke: soft ivory core with faint slate-ink tint on Light; lunar silver on Dark
    vec3 colLight = mix(vec3(0.46, 0.62, 0.76), vec3(0.98, 0.99, 1.0), smoothstep(0.18, 0.75, stroke));
    vec3 colDark = vec3(0.76, 0.91, 1.0);
    vec3 col = mix(colLight, colDark, uIsDark);
    float alpha = stroke * copySafe * uGustStrength * mix(0.56, 0.46, uIsDark);
    gl_FragColor = vec4(col, alpha);
}
`;

/**
 * Localized Procedural Orange-White Watercolor Koi Fish Jumping Out of the Emerald River!
 * Renders strictly on a small ~24%x20% quad over the open river bend between bridge & pier (~0 GPU fill cost).
 * Includes parabolic spine-curved Kohaku Koi silhouette, delicate sumi-e ink outline, takeoff ring,
 * and splashdown water droplets + dual expanding concentric ripples.
 */
const RIVER_FISH_FRAG = /* glsl */ `
uniform float uTime;
uniform float uInterval;
uniform float uIsDark;
varying vec2 vUv;

float ringGlow(vec2 p, vec2 c, float radius, float thickness) {
    vec2 d = (p - c) * vec2(1.0, 2.55); // Perspective-foreshortened river surface ellipse
    float r = length(d);
    return exp(-pow((r - radius) / thickness, 2.0));
}

void main() {
    if (uInterval <= 0.5) discard;

    // Offset start so visitor witnesses a peaceful Koi jump ~1.6s after opening, then periodically every uInterval sec
    float shifted = uTime + max(0.0, uInterval - 1.6);
    float cycleIdx = floor(shifted / uInterval);
    float localT = mod(shifted, uInterval);
    float jumpDur = 1.75;
    if (localT > jumpDur) discard;

    float t = localT / jumpDur;
    float flipDir = mod(cycleIdx, 2.0) > 0.5 ? -1.0 : 1.0;

    // Alternate between two natural open-river spots so the animation stays organic
    float waterY = flipDir > 0.0 ? 0.40 : 0.30;
    float startX = flipDir > 0.0 ? 0.24 : 0.78;
    float endX = flipDir > 0.0 ? 0.66 : 0.34;
    float peakH = flipDir > 0.0 ? 0.34 : 0.31;

    vec3 outCol = vec3(0.0);
    float outAlpha = 0.0;

    // 1) Takeoff water ripple ring & splash droplets (t: 0.00..0.55)
    if (t < 0.55) {
        float rt = t / 0.55;
        float rEnv = (1.0 - rt) * smoothstep(0.0, 0.12, rt);
        float takeRing = ringGlow(vUv, vec2(startX, waterY), 0.02 + rt * 0.16, 0.015) * rEnv;
        vec3 foamCol = mix(vec3(0.95, 0.99, 1.0), vec3(0.68, 0.92, 1.0), uIsDark);
        outCol = foamCol;
        outAlpha = max(outAlpha, takeRing * 0.68);
    }

    // 2) Orange-White Kohaku Koi leaping in parabolic arc (t: 0.05..0.72, clipped cleanly above waterY)
    if (t >= 0.05 && t <= 0.72 && vUv.y >= waterY - 0.018) {
        float jt = (t - 0.05) / 0.67;
        float fx = mix(startX, endX, jt);
        float fy = waterY - 0.045 + 4.0 * peakH * jt * (1.0 - jt);
        float dx = endX - startX;
        float dy = 4.0 * peakH * (1.0 - 2.0 * jt);
        float ang = atan(dy, dx);

        vec2 rel = vUv - vec2(fx, fy);
        float ca = cos(-ang);
        float sa = sin(-ang);
        vec2 p = vec2(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca);
        p *= 0.82; // Slightly larger, crisper Kohaku Koi silhouette readable from full hero view
        p.x *= 1.15;

        // Live sinuous spine & tail wag mid-air
        float spineWiggle = sin(p.x * 24.0 - uTime * 16.0) * 0.010 * clamp((0.06 - p.x) * 6.0, 0.0, 1.0);
        p.y -= spineWiggle;

        // Tapered Koi body profile (head at +x, forked tail fin at -x)
        float bodyMask = 0.0;
        float outlineMask = 0.0;
        if (p.x > -0.075 && p.x < 0.095) {
            float u = (p.x + 0.075) / 0.170; // 0 tail base -> 1 nose tip
            float halfW = 0.032 * sin(pow(u, 0.72) * 3.14159265) * (0.72 + 0.35 * smoothstep(0.35, 0.78, u));
            float dBody = abs(p.y) - halfW;
            bodyMask = smoothstep(0.0045, -0.0025, dBody);
            outlineMask = smoothstep(0.0085, 0.0025, abs(dBody)) * smoothstep(-0.002, 0.008, dBody + 0.005);
        }

        // Delicate forked Koi tail fin (-0.135 < p.x <= -0.062)
        float finMask = 0.0;
        if (p.x > -0.138 && p.x <= -0.058) {
            float tu = clamp((-0.058 - p.x) / 0.080, 0.0, 1.0);
            float spread = 0.007 + tu * 0.034;
            float notch = tu * 0.014;
            float ay = abs(p.y);
            float inFin = smoothstep(spread + 0.005, spread - 0.003, ay)
                        * smoothstep(notch - 0.004, notch + 0.005, ay)
                        * smoothstep(1.0, 0.72, tu);
            finMask = max(finMask, inFin * 0.88);
        }

        // Small pectoral side fin
        vec2 fp = p - vec2(0.018, -0.024);
        float pecFin = smoothstep(0.022, 0.006, length(fp * vec2(0.95, 1.8))) * smoothstep(0.0, -0.012, p.y);
        finMask = max(finMask, pecFin * 0.75);

        float fishShape = clamp(max(bodyMask, finMask), 0.0, 1.0);
        if (fishShape > 0.02 || outlineMask > 0.02) {
            // Classic Kohaku Koi (creamy porcelain white + bold vermilion-orange dorsal markings)
            float patch1 = smoothstep(0.044, 0.014, length((p - vec2(0.052, 0.006)) * vec2(1.0, 1.25)));
            float patch2 = smoothstep(0.046, 0.014, length((p - vec2(-0.010, 0.009)) * vec2(0.85, 1.35)));
            float orangePatch = clamp(patch1 + patch2, 0.0, 1.0);

            vec3 whiteCol = mix(vec3(0.99, 0.96, 0.91), vec3(0.84, 0.88, 0.94), uIsDark);
            vec3 orangeCol = mix(vec3(0.92, 0.34, 0.12), vec3(0.98, 0.48, 0.22), uIsDark);
            vec3 finTint = mix(vec3(0.99, 0.91, 0.82), vec3(0.78, 0.84, 0.92), uIsDark);
            vec3 fishRgb = mix(whiteCol, orangeCol, orangePatch * bodyMask);
            fishRgb = mix(finTint, fishRgb, bodyMask);

            // Subtle underside belly shadow & dorsal sunlit highlight
            fishRgb *= 0.88 + 0.18 * smoothstep(-0.028, 0.024, p.y);

            // Tiny dark ink eye near snout
            float eye = smoothstep(0.0075, 0.0030, length(p - vec2(0.064, 0.008)));
            vec3 inkCol = mix(vec3(0.18, 0.11, 0.08), vec3(0.08, 0.12, 0.18), uIsDark);
            fishRgb = mix(fishRgb, inkCol, max(eye * bodyMask, outlineMask * 0.65));

            // Soft waterline fade right at surface breach
            float aboveWater = smoothstep(waterY - 0.015, waterY + 0.014, vUv.y);
            float fAlpha = clamp(max(fishShape, outlineMask * 0.70), 0.0, 1.0) * aboveWater * 0.96;
            outCol = mix(outCol, fishRgb, fAlpha / max(0.001, outAlpha + fAlpha));
            outAlpha = clamp(outAlpha + fAlpha * (1.0 - outAlpha), 0.0, 1.0);
        }
    }

    // 3) Splashdown twin concentric ripples + rising/falling water spray droplets (t: 0.64..1.00)
    if (t >= 0.64) {
        float st = (t - 0.64) / 0.36;
        float sEnv = (1.0 - st) * smoothstep(0.0, 0.10, st);
        float ring1 = ringGlow(vUv, vec2(endX, waterY), 0.018 + st * 0.24, 0.016) * sEnv;
        float ring2 = ringGlow(vUv, vec2(endX, waterY), max(0.0, (st - 0.16) * 0.20), 0.013) * sEnv * smoothstep(0.14, 0.26, st);

        // 5 miniature watercolor splash droplets arcing up from splashdown point
        float drops = 0.0;
        if (st < 0.85) {
            float dtNorm = st / 0.85;
            for (int k = 0; k < 5; k++) {
                float fk = float(k) - 2.0;
                float vx = fk * 0.055;
                float vy = 0.13 + (2.0 - abs(fk)) * 0.035;
                vec2 dp = vec2(endX + vx * dtNorm, waterY + vy * dtNorm - 0.17 * dtNorm * dtNorm);
                drops += smoothstep(0.015, 0.004, length(vUv - dp)) * (1.0 - dtNorm);
            }
        }
        float splashVal = clamp(ring1 * 0.82 + ring2 * 0.62 + drops * 0.85, 0.0, 1.0);
        vec3 foamCol = mix(vec3(0.96, 0.99, 1.0), vec3(0.72, 0.94, 1.0), uIsDark);
        outCol = mix(outCol, foamCol, splashVal / max(0.001, outAlpha + splashVal));
        outAlpha = clamp(outAlpha + splashVal * (1.0 - outAlpha), 0.0, 1.0);
    }

    if (outAlpha < 0.01) discard;
    gl_FragColor = vec4(outCol, outAlpha);
}
`;

/**
 * Custom GPU Points Shader supporting true perspective pixel sizing, per-particle rotation,
 * optional 3D leaf/petal tumbling foreshortening & copy-zone alpha attenuation (1 draw call for up to 240 particles!).
 */
const PARTICLE_VERT = /* glsl */ `
attribute float aSize;
attribute float aRot;
attribute float aTilt;
attribute float aAlpha;

uniform float uProjScale;

varying vec3 vColor;
varying float vRot;
varying float vTilt;
varying float vAlpha;

void main() {
    vColor = color;
    vRot = aRot;
    vTilt = aTilt;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = clamp(aSize * uProjScale / max(0.5, -mvPosition.z), 2.5, 110.0);
}
`;

const PARTICLE_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform float uTumble;

varying vec3 vColor;
varying float vRot;
varying float vTilt;
varying float vAlpha;

void main() {
    if (vAlpha <= 0.005) discard;
    vec2 p = gl_PointCoord - 0.5;
    float ca = cos(vRot);
    float sa = sin(vRot);
    vec2 rp = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
    if (uTumble > 0.5) {
        rp.y /= (0.44 + 0.56 * abs(vTilt));
    }
    vec2 uv = rp + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
    vec4 tex = texture2D(uMap, uv);
    float alpha = tex.a * vAlpha * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(tex.rgb * vColor, alpha);
    #include <colorspace_fragment>
}
`;

/**
 * Perspective-foreshortened Floating River Leaves / Sakura Petals Shader (renderOrder = 4, physically under L5 bridge!):
 * Flattens sprites onto the water plane (aspect ~2.1:1) and paints a delicate sunlit water wake ring underneath.
 */
const RIVER_DRIFT_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity;
uniform float uIsDark;

varying vec3 vColor;
varying float vRot;
varying float vTilt;
varying float vAlpha;

void main() {
    if (vAlpha <= 0.005) discard;
    vec2 p = gl_PointCoord - 0.5;

    // Subtle water wake glint hugging the underside of the floating leaf/petal
    vec2 wp = p * vec2(1.05, 2.35) + vec2(0.0, 0.06);
    float wr = length(wp);
    float wake = exp(-pow((wr - 0.34) / 0.08, 2.0)) * 0.28;

    // Foreshorten sprite onto flat water surface and rotate slowly with stream eddies
    vec2 fp = vec2(p.x, p.y * 2.05);
    float ca = cos(vRot);
    float sa = sin(vRot);
    vec2 uv = vec2(fp.x * ca - fp.y * sa, fp.x * sa + fp.y * ca) + 0.5;

    vec4 tex = (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0)
        ? texture2D(uMap, uv)
        : vec4(0.0);

    vec3 wakeCol = mix(vec3(0.95, 0.99, 1.0), vec3(0.55, 0.88, 1.0), uIsDark);
    float leafA = tex.a * uOpacity;
    float outA = clamp((leafA + wake * (1.0 - leafA)) * vAlpha, 0.0, 1.0);
    if (outA < 0.01) discard;
    vec3 col = mix(wakeCol, tex.rgb * vColor, leafA / max(0.001, leafA + wake));
    gl_FragColor = vec4(col, outA);
    #include <colorspace_fragment>
}
`;

/** Organic curling rising wisp shader (studio chimney smoke, waterfall plunge spray & teacup steam). */
const WISP_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
uniform float uSpeed;
uniform float uSeed;
varying vec2 vUv;

float n2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
    float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
    float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
    float sway = sin(vUv.y * 5.0 - uTime * uSpeed + uSeed) * (0.07 + vUv.y * 0.16);
    float dx = abs((vUv.x - 0.5) - sway);
    float width = mix(0.08, 0.38, vUv.y);
    float core = 1.0 - smoothstep(0.0, width, dx);
    float fadeY = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
    float wisp = n2(vec2(vUv.x * 4.4 + uSeed, vUv.y * 4.0 - uTime * uSpeed * 0.8)) * 0.65
               + n2(vec2(vUv.x * 8.2 - uSeed, vUv.y * 7.8 - uTime * uSpeed * 1.35)) * 0.35;
    float alpha = core * fadeY * smoothstep(0.25, 0.78, wisp) * uOpacity;
    gl_FragColor = vec4(uColor, alpha);
    #include <colorspace_fragment>
}
`;

/** Soft radial glow sprite for sun motes & fireflies */
function createSoftDotTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.82)');
        grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.22)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/** Crisp 6-point crystalline snowflake with cool slate-blue rim contrast so every flake pops clearly on BOTH Light & Dark! */
function createSnowflakeTexture(THREE: typeof ThreeNS, isDark: boolean): ThreeNS.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.translate(32, 32);
        // Distinct icy rim halo so white snowflakes remain super clear over bright morning skies on Light mode
        const halo = ctx.createRadialGradient(0, 0, 5, 0, 0, 29);
        halo.addColorStop(0, isDark ? 'rgba(224, 242, 254, 0.95)' : 'rgba(58, 92, 130, 0.62)');
        halo.addColorStop(0.55, isDark ? 'rgba(186, 230, 253, 0.40)' : 'rgba(72, 108, 146, 0.28)');
        halo.addColorStop(1, 'rgba(72, 108, 146, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, 29, 0, Math.PI * 2);
        ctx.fill();

        const drawArms = (stroke: string, width: number) => {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = width;
            ctx.lineCap = 'round';
            for (let k = 0; k < 6; k++) {
                ctx.save();
                ctx.rotate((k * Math.PI) / 3);
                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.lineTo(0, -21);
                ctx.moveTo(0, -12.5);
                ctx.lineTo(-5.5, -16.5);
                ctx.moveTo(0, -12.5);
                ctx.lineTo(5.5, -16.5);
                ctx.stroke();
                ctx.restore();
            }
        };

        if (!isDark) {
            drawArms('rgba(52, 82, 118, 0.58)', 5.4);
        }
        drawArms('#ffffff', 3.4);

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 5.4, 0, Math.PI * 2);
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/** Ink-outlined 5-lobe maple leaf popping sharply on watercolor Light & Dark skies */
function createMapleLeafTexture(THREE: typeof ThreeNS, isDark: boolean): ThreeNS.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.translate(32, 34);
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(7, -8);
        ctx.lineTo(22, -11);
        ctx.lineTo(11, 2);
        ctx.lineTo(17, 15);
        ctx.lineTo(3, 10);
        ctx.lineTo(0, 22);
        ctx.lineTo(-3, 10);
        ctx.lineTo(-17, 15);
        ctx.lineTo(-11, 2);
        ctx.lineTo(-22, -11);
        ctx.lineTo(-7, -8);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        if (!isDark) {
            ctx.strokeStyle = 'rgba(72, 28, 12, 0.52)';
            ctx.lineWidth = 2.0;
            ctx.stroke();
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/** Ink-outlined 5-petal Tet blossom OR notched Sakura petal popping clearly on bright skies */
function createBlossomTexture(THREE: typeof ThreeNS, mode: 'blossom' | 'sakura', isDark: boolean): ThreeNS.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.translate(32, 32);
        if (mode === 'blossom') {
            // Crisp 5-petal spring flower (Dao/Mai) with warm ink outline + golden center
            for (let k = 0; k < 5; k++) {
                ctx.save();
                ctx.rotate((k * Math.PI * 2) / 5);
                ctx.beginPath();
                ctx.ellipse(0, -11, 7.5, 11, 0, 0, Math.PI * 2);
                ctx.fillStyle = '#ffffff';
                ctx.fill();
                if (!isDark) {
                    ctx.strokeStyle = 'rgba(130, 32, 58, 0.45)';
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                }
                ctx.restore();
            }
            ctx.fillStyle = isDark ? '#fef08a' : '#b45309';
            ctx.beginPath();
            ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // Notched Sakura petal with crisp rose-ink edge
            ctx.rotate(-0.38);
            ctx.beginPath();
            ctx.moveTo(0, 22);
            ctx.bezierCurveTo(19, 12, 21, -10, 7, -22);
            ctx.lineTo(0, -14);
            ctx.lineTo(-7, -22);
            ctx.bezierCurveTo(-21, -10, -19, 12, 0, 22);
            ctx.closePath();
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            if (!isDark) {
                ctx.strokeStyle = 'rgba(157, 23, 77, 0.48)';
                ctx.lineWidth = 2.0;
                ctx.stroke();
            }
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function createRainStreakTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.translate(32, 32);
        // Upright tapered streak — exact wind slant angle is applied per-season in PARTICLE_FRAG!
        const grad = ctx.createLinearGradient(0, -30, 0, 30);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.22, 'rgba(255,255,255,0.82)');
        grad.addColorStop(0.84, 'rgba(255,255,255,1)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -29);
        ctx.lineTo(0, 29);
        ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/** Delicate watercolor summer butterfly sprite (visible on Light mode months 3..7) */
function createButterflyTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        ctx.translate(32, 32);
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = 'rgba(120, 53, 15, 0.72)';
        ctx.lineWidth = 2.0;
        // Upper wings
        ctx.beginPath();
        ctx.ellipse(-11, -7, 13, 9, -0.45, 0, Math.PI * 2);
        ctx.ellipse(11, -7, 13, 9, 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Lower wings
        ctx.beginPath();
        ctx.ellipse(-8, 9, 9, 7, 0.35, 0, Math.PI * 2);
        ctx.ellipse(8, 9, 9, 7, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Body
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.ellipse(0, 1, 2.5, 11, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function createSkyLanternTexture(THREE: typeof ThreeNS): ThreeNS.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const halo = ctx.createRadialGradient(32, 34, 2, 32, 34, 30);
        halo.addColorStop(0, 'rgba(255, 244, 200, 1)');
        halo.addColorStop(0.34, 'rgba(255, 178, 66, 0.85)');
        halo.addColorStop(0.72, 'rgba(245, 115, 28, 0.28)');
        halo.addColorStop(1, 'rgba(245, 115, 28, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, 64, 64);

        ctx.fillStyle = '#fff7db';
        ctx.beginPath();
        ctx.ellipse(32, 31, 8.5, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

function markHeroReady(isActive: () => boolean): void {
    requestAnimationFrame(() => {
        if (!isActive()) return;
        requestAnimationFrame(() => {
            if (!isActive()) return;
            document.body.dataset.heroReady = '1';
        });
    });
}

function useMediaQuery(query: string): boolean {
    const [matches, setMatches] = useState(() =>
        typeof window !== 'undefined' ? window.matchMedia(query).matches : false,
    );

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mql = window.matchMedia(query);
        const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
        setMatches(mql.matches);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    }, [query]);

    return matches;
}

const MAX_PRIMARY_PARTICLES = 240;
const MAX_SECONDARY_PARTICLES = 28;
const MAX_RIVER_DRIFT = 28;
const MAX_MOTES = 56;
const MAX_LANTERNS = 8;
const MAX_BUTTERFLIES = 5;

const TAN_HALF_FOV = Math.tan((HERO_PARALLAX_CONFIG.fovDeg * Math.PI) / 360);

/**
 * 17-Layer Pure Clean-Plate Single Living Diorama Hero (V3):
 *   - Foreground-only mouse parallax: valley, hills, trees, studio, bridge & boat shed stay 100% locked (depth 0);
 *     pier/boat shift subtly (0.14/0.16); foreground reeds (0.50), overhanging maple canopy (0.82) & desk (0.96)
 *     deliver crisp 3D depth on mouse movement.
 *   - Dedicated WIND_SWAY_FRAG cantilever wind-bend + leaf flutter on 8 isolated flora layers
 *     (cliff pine, yellow ginkgo, tall pine, red maple, left maple, left pine crown, reed tips & overhanging canopy).
 *   - Lively silky downward 2-tier waterfall + calm stream + dark studio water reflection + Aug raindrop rings.
 *   - Periodic minimalist ink-wash flock of 3 flapping birds across upper-center misty sky gap (Light mode).
 *   - Vivid 3-tier 12-month seasonal engine (copy-safe atmosphere tint + ink-outlined sprites + per-season features).
 */
const HeroLayeredParallaxThree: React.FC<HeroLayeredParallaxThreeProps> = ({
    theme,
    stillAlt,
    month,
    reduceMotion: reduceMotionProp,
}) => {
    const hostRef = useRef<HTMLDivElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const mountedRef = useRef(true);
    const monthRef = useRef<number>(month);
    const applySeasonRef = useRef<((profile: HeroSeasonProfile) => void) | null>(null);

    const useSmall = useMediaQuery('(max-width: 767px)');
    const mediaReduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
    const reduceMotion = Boolean(reduceMotionProp || mediaReduceMotion);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);

    const urls = useMemo(() => getHeroDioramaUrls(theme, useSmall), [theme, useSmall]);

    useEffect(() => {
        monthRef.current = month;
        applySeasonRef.current?.(getHeroSeasonProfile(month));
    }, [month]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (!hostRef.current) return;

        let disposed = false;
        const cleanups: Array<() => void> = [];
        const cleanup = () => {
            applySeasonRef.current = null;
            while (cleanups.length > 0) {
                const fn = cleanups.pop();
                try {
                    fn?.();
                } catch {
                    // Best-effort GPU teardown
                }
            }
        };

        setReady(false);
        setFailed(false);
        delete document.body.dataset.heroReady;

        (async () => {
            if (disposed || !hostRef.current) return;

            try {
                const THREE = await import('three');
                if (disposed || !hostRef.current) return;

                const container = hostRef.current;
                const initW = Math.max(1, container.clientWidth);
                const initH = Math.max(1, container.clientHeight);
                const dpr = Math.min(window.devicePixelRatio || 1, 2);

                const renderer = new THREE.WebGLRenderer({
                    alpha: false,
                    antialias: true,
                    powerPreference: 'high-performance',
                });
                cleanups.push(() => {
                    renderer.setAnimationLoop(null);
                    renderer.dispose();
                    renderer.forceContextLoss();
                    renderer.domElement.remove();
                });

                renderer.setPixelRatio(dpr);
                renderer.outputColorSpace = THREE.SRGBColorSpace;
                renderer.toneMapping = THREE.NoToneMapping;
                const clearCss = getComputedStyle(document.documentElement)
                    .getPropertyValue('--bg-primary')
                    .trim();
                renderer.setClearColor(
                    new THREE.Color(clearCss || (theme === 'light' ? '#eef7fb' : '#07111f')),
                    1,
                );
                renderer.setSize(initW, initH, false);

                const canvas = renderer.domElement;
                canvas.style.display = 'block';
                canvas.style.width = '100%';
                canvas.style.height = '100%';
                canvas.setAttribute('aria-hidden', 'true');
                const onContextLost = () => {
                    if (disposed) return;
                    disposed = true;
                    cleanup();
                    setReady(false);
                    setFailed(true);
                };
                canvas.addEventListener('webglcontextlost', onContextLost);
                cleanups.push(() => canvas.removeEventListener('webglcontextlost', onContextLost));
                container.appendChild(canvas);

                const loader = new THREE.ImageBitmapLoader();
                loader.setOptions({
                    imageOrientation: 'flipY',
                    premultiplyAlpha: 'none',
                });

                const assetList = [
                    urls.sky,
                    urls.valley,
                    urls.fxMask,
                    urls.cliffPine,
                    urls.ginkgo,
                    urls.tallPine,
                    urls.redMaple,
                    urls.terrace,
                    urls.studio,
                    urls.studioGlow,
                    urls.leftMaple,
                    urls.leftPine,
                    urls.bridge,
                    urls.boatShed,
                    urls.pier,
                    urls.boat,
                    urls.reeds,
                    urls.canopy,
                    urls.desk,
                ];
                const settled = await Promise.allSettled(assetList.map((u) => loader.loadAsync(u)));

                const bitmaps: ImageBitmap[] = [];
                let loadFailed = false;
                for (const item of settled) {
                    if (item.status === 'fulfilled') bitmaps.push(item.value);
                    else loadFailed = true;
                }

                if (disposed || !hostRef.current || loadFailed || bitmaps.length !== assetList.length) {
                    for (const bmp of bitmaps) bmp.close();
                    if (!disposed) throw new Error('Failed to load 17-layer Living Diorama WebP assets');
                    return;
                }
                cleanups.push(() => {
                    for (const bmp of bitmaps) bmp.close();
                });

                const [
                    skyBmp,
                    valleyBmp,
                    fxMaskBmp,
                    cliffPineBmp,
                    ginkgoBmp,
                    tallPineBmp,
                    redMapleBmp,
                    terraceBmp,
                    studioBmp,
                    studioGlowBmp,
                    leftMapleBmp,
                    leftPineBmp,
                    bridgeBmp,
                    boatShedBmp,
                    pierBmp,
                    boatBmp,
                    reedsBmp,
                    canopyBmp,
                    deskBmp,
                ] = bitmaps;

                const imageAspect =
                    skyBmp.width > 0 && skyBmp.height > 0 ? skyBmp.width / skyBmp.height : 16 / 9;

                const makeTex = (bmp: ImageBitmap, srgb: boolean) => {
                    const tex = new THREE.Texture(bmp);
                    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
                    tex.wrapS = THREE.ClampToEdgeWrapping;
                    tex.wrapT = THREE.ClampToEdgeWrapping;
                    tex.minFilter = THREE.LinearFilter;
                    tex.magFilter = THREE.LinearFilter;
                    tex.generateMipmaps = false;
                    tex.needsUpdate = true;
                    cleanups.push(() => tex.dispose());
                    return tex;
                };

                const texSky = makeTex(skyBmp, true);
                const texValley = makeTex(valleyBmp, true);
                const texFxMask = makeTex(fxMaskBmp, false);
                const texCliffPine = makeTex(cliffPineBmp, true);
                const texGinkgo = makeTex(ginkgoBmp, true);
                const texTallPine = makeTex(tallPineBmp, true);
                const texRedMaple = makeTex(redMapleBmp, true);
                const texTerrace = makeTex(terraceBmp, true);
                const texStudio = makeTex(studioBmp, true);
                const texStudioGlow = makeTex(studioGlowBmp, true);
                const texLeftMaple = makeTex(leftMapleBmp, true);
                const texLeftPine = makeTex(leftPineBmp, true);
                const texBridge = makeTex(bridgeBmp, true);
                const texBoatShed = makeTex(boatShedBmp, true);
                const texPier = makeTex(pierBmp, true);
                const texBoat = makeTex(boatBmp, true);
                const texReeds = makeTex(reedsBmp, true);
                const texCanopy = makeTex(canopyBmp, true);
                const texDesk = makeTex(deskBmp, true);

                const scene = new THREE.Scene();
                const camera = new THREE.PerspectiveCamera(
                    HERO_PARALLAX_CONFIG.fovDeg,
                    initW / initH,
                    0.1,
                    100,
                );
                const geoFull = new THREE.PlaneGeometry(1, 1);
                const isDark = theme === 'dark';

                const makePlane = (tex: ThreeNS.Texture, order: number, additive = false, opacity = 1) => {
                    const mat = new THREE.MeshBasicMaterial({
                        map: tex,
                        transparent: true,
                        opacity,
                        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
                        depthWrite: false,
                        depthTest: false,
                    });
                    const mesh = new THREE.Mesh(geoFull, mat);
                    mesh.renderOrder = order;
                    cleanups.push(() => mat.dispose());
                    return { mesh, mat };
                };

                let activeSeason = getHeroSeasonProfile(monthRef.current);

                const swayMaterials: ThreeNS.ShaderMaterial[] = [];
                const makeSwayPlane = (
                    tex: ThreeNS.Texture,
                    order: number,
                    cfg: {
                        pivotY: number;
                        crownH: number;
                        bendAmp: number;
                        phase: number;
                        minX?: number;
                        maxX?: number;
                        invertY?: boolean;
                    },
                ) => {
                    const mat = new THREE.ShaderMaterial({
                        uniforms: {
                            uMap: { value: tex },
                            uTime: { value: 0 },
                            uWindStrength: { value: reduceMotion ? 0 : activeSeason.windStrength },
                            uPivotY: { value: cfg.pivotY },
                            uCrownH: { value: cfg.crownH },
                            uBendAmp: { value: cfg.bendAmp },
                            uPhase: { value: cfg.phase },
                            uMinX: { value: cfg.minX ?? 0.0 },
                            uMaxX: { value: cfg.maxX ?? 1.0 },
                            uInvertY: { value: cfg.invertY ? 1.0 : 0.0 },
                        },
                        vertexShader: FULL_VERT,
                        fragmentShader: WIND_SWAY_FRAG,
                        transparent: true,
                        depthWrite: false,
                        depthTest: false,
                    });
                    const mesh = new THREE.Mesh(geoFull, mat);
                    mesh.renderOrder = order;
                    swayMaterials.push(mat);
                    cleanups.push(() => mat.dispose());
                    return { mesh, mat };
                };

                // ─── L0: Far Sky, Distant Misty Mountains & Crisp 3-Phase Moon (depth 0.00, behind clouds & L1 ridge!)
                const skyMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uSkyMap: { value: texSky },
                        uTime: { value: 0 },
                        uIsDark: { value: isDark ? 1.0 : 0.0 },
                        uMoonPhase: { value: isDark ? moonPhaseCode(activeSeason.moonPhaseDark) : 0.0 },
                        uMoonGlow: { value: isDark ? activeSeason.moonGlowDark : 0.0 },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: SKY_FRAG,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshSky = new THREE.Mesh(geoFull, skyMat);
                meshSky.renderOrder = 0;

                // ─── Periodic Ink-Wash Flock of 3 Distant Birds (Light mode, behind L1 hillside, clear of headline!)
                const birdMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uTime: { value: 0 },
                        uEnabled: { value: !isDark && !reduceMotion && activeSeason.birdsEnabledLight ? 1.0 : 0.0 },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: BIRD_FLOCK_FRAG,
                    transparent: true,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshBirds = new THREE.Mesh(geoFull, birdMat);
                meshBirds.renderOrder = 1;

                // ─── L0.5: Drifting Washi Valley Mist + Layered Watercolor Sky Clouds BETWEEN L0 peaks and L1 ridge
                const mistBaseOpacity = isDark ? 0.18 : 0.26;
                const mistMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uTime: { value: 0 },
                        uColor: { value: new THREE.Color(isDark ? '#1e3a5f' : '#f4fbff') },
                        uOpacity: { value: mistBaseOpacity * activeSeason.mistOpacityBoost },
                        uCloudCover: { value: activeSeason.cloudCover },
                        uCloudColor: {
                            value: new THREE.Color(
                                isDark ? activeSeason.cloudColorDark : activeSeason.cloudColorLight,
                            ),
                        },
                        uCloudShadow: {
                            value: new THREE.Color(
                                isDark ? '#0b192c' : activeSeason.cloudShadowLight,
                            ),
                        },
                        uWindStrength: { value: activeSeason.windStrength },
                        uIsDark: { value: isDark ? 1.0 : 0.0 },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: MIST_CLOUD_FRAG,
                    transparent: true,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshMist = new THREE.Mesh(geoFull, mistMat);
                meshMist.renderOrder = 2;

                // ─── L1: Midground Valley, Boosted Silky Waterfall, Unobstructed Stream & Rain Ripples/Splashes (depth 0.00)
                const valleyMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uValleyMap: { value: texValley },
                        uFxMask: { value: texFxMask },
                        uTime: { value: 0 },
                        uIsDark: { value: isDark ? 1.0 : 0.0 },
                        uWindStrength: { value: activeSeason.windStrength },
                        uRainRipples: { value: reduceMotion ? 0 : activeSeason.rainRippleStrength },
                        uRainSplash: { value: reduceMotion ? 0 : activeSeason.rainSplashStrength },
                        uStudioGlowBoost: { value: activeSeason.studioGlowBoost },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: WATER_VALLEY_FRAG,
                    transparent: true,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshValley = new THREE.Mesh(geoFull, valleyMat);
                meshValley.renderOrder = 3;

                // ─── Localized Orange-White Watercolor Koi Fish Jumping Out of Open River Bend (renderOrder 16)
                const koiFishMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uTime: { value: 0 },
                        uInterval: { value: reduceMotion ? 0 : activeSeason.fishJumpIntervalSec },
                        uIsDark: { value: isDark ? 1.0 : 0.0 },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: RIVER_FISH_FRAG,
                    transparent: true,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshKoiFish = new THREE.Mesh(geoFull, koiFishMat);
                meshKoiFish.renderOrder = 16;
                meshKoiFish.visible = !reduceMotion && activeSeason.fishJumpIntervalSec > 0.5;

                // ─── Copy-Safe Seasonal Atmosphere Tint Wash (renders above landscape, below foreground particles)
                const atmoMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uTintColor: {
                            value: new THREE.Color(
                                isDark ? activeSeason.atmosphereColorDark : activeSeason.atmosphereColorLight,
                            ),
                        },
                        uTintOpacity: {
                            value: isDark ? activeSeason.atmosphereOpacityDark : activeSeason.atmosphereOpacityLight,
                        },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: ATMOSPHERE_FRAG,
                    transparent: true,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshAtmo = new THREE.Mesh(geoFull, atmoMat);
                meshAtmo.renderOrder = 21;

                // ─── Spring/Summer Daytime Slanted Golden Sunbeams (God-rays, right/center only)
                const godRayMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uTime: { value: 0 },
                        uStrength: { value: isDark ? 0 : activeSeason.godRayStrengthLight },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: GODRAY_FRAG,
                    transparent: true,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshGodRays = new THREE.Mesh(geoFull, godRayMat);
                meshGodRays.renderOrder = 22;

                // ─── Illustrated Calligraphic / Ghibli Curling Wind Ribbons (copy-safe, active on breezy/stormy months)
                const windGustMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uTime: { value: 0 },
                        uGustStrength: { value: reduceMotion ? 0 : activeSeason.windGustStrength },
                        uIsDark: { value: isDark ? 1.0 : 0.0 },
                    },
                    vertexShader: FULL_VERT,
                    fragmentShader: WIND_GUST_FRAG,
                    transparent: true,
                    depthWrite: false,
                    depthTest: false,
                });
                const meshWindGust = new THREE.Mesh(geoFull, windGustMat);
                meshWindGust.renderOrder = 22;
                meshWindGust.visible = !reduceMotion && activeSeason.windGustStrength > 0.01;

                // ─── Procedural Wisps (Waterfall plunge spray, Studio chimney smoke, Teacup steam)
                const createWisp = (colorHex: string, opacity: number, speed: number, seed: number, order: number) => {
                    const mat = new THREE.ShaderMaterial({
                        uniforms: {
                            uTime: { value: 0 },
                            uColor: { value: new THREE.Color(colorHex) },
                            uOpacity: { value: opacity },
                            uSpeed: { value: speed },
                            uSeed: { value: seed },
                        },
                        vertexShader: FULL_VERT,
                        fragmentShader: WISP_FRAG,
                        transparent: true,
                        depthWrite: false,
                        depthTest: false,
                    });
                    const mesh = new THREE.Mesh(geoFull, mat);
                    mesh.renderOrder = order;
                    cleanups.push(() => mat.dispose());
                    return { mesh, mat, baseOpacity: opacity };
                };

                const waterfallSpray = createWisp(isDark ? '#7ec8e3' : '#f0f9ff', isDark ? 0.22 : 0.30, 0.92, 3.7, 4);
                const chimneySmoke = createWisp(isDark ? '#dcebfa' : '#f8fafc', isDark ? 0.64 : 0.48, 0.92, 1.2, 11);
                const teacupSteam = createWisp(isDark ? '#cbd5e1' : '#ffffff', isDark ? 0.40 : 0.48, 1.25, 6.4, 26);

                // ─── Isolated Root-Anchored Swaying Hillside & Grove Trees (depth 0.00 — immune to mouse!)
                // Note: UV y=0 is bottom of image, y=1 is top (flipY=true)
                const pCliffPine = makeSwayPlane(texCliffPine, 5, {
                    pivotY: 0.74,
                    crownH: 0.14,
                    bendAmp: 0.0034,
                    phase: 0.4,
                });
                const pTallPine = makeSwayPlane(texTallPine, 6, {
                    pivotY: 0.50,
                    crownH: 0.40,
                    bendAmp: 0.0038,
                    phase: 1.5,
                });
                const pGinkgo = makeSwayPlane(texGinkgo, 7, {
                    pivotY: 0.48,
                    crownH: 0.36,
                    bendAmp: 0.0044,
                    phase: 2.3,
                });
                const pRedMaple = makeSwayPlane(texRedMaple, 8, {
                    pivotY: 0.43,
                    crownH: 0.22,
                    bendAmp: 0.0042,
                    phase: 3.2,
                });
                const pTerrace = makePlane(texTerrace, 9);
                const pStudio = makePlane(texStudio, 10);
                const glowBaseOpacity = isDark ? 0.50 : 0.22;
                const pStudioGlow = makePlane(texStudioGlow, 12, true, glowBaseOpacity * activeSeason.studioGlowBoost);
                const pLeftMaple = makeSwayPlane(texLeftMaple, 13, {
                    pivotY: 0.43,
                    crownH: 0.26,
                    bendAmp: 0.0042,
                    phase: 0.9,
                });
                // Left pine: bend ONLY the overhanging pine foliage crown (y > 0.38, x > 0.06); trail stones & fence stay 100% rigid!
                const pLeftPine = makeSwayPlane(texLeftPine, 14, {
                    pivotY: 0.38,
                    crownH: 0.19,
                    bendAmp: 0.0036,
                    phase: 1.9,
                    minX: 0.06,
                    maxX: 0.23,
                });
                const pBridge = makePlane(texBridge, 15);
                const pBoatShed = makePlane(texBoatShed, 16);

                // ─── Foreground-Only Mouse-Parallax Planes (pier 0.14, boat 0.16, reeds 0.50, canopy 0.82, desk 0.96)
                const pPier = makePlane(texPier, 17);
                const pBoat = makePlane(texBoat, 18);
                // Reeds: boulders below y=0.14 stay rigid, tall reed tips (y: 0.14..0.34, x < 0.38) wave softly in wind!
                const pReeds = makeSwayPlane(texReeds, 19, {
                    pivotY: 0.14,
                    crownH: 0.19,
                    bendAmp: 0.0045,
                    phase: 2.8,
                    minX: 0.02,
                    maxX: 0.38,
                });
                // Overhanging upper-right maple canopy: anchored near upper-right edge, hanging tips sway gently!
                const pCanopy = makeSwayPlane(texCanopy, 20, {
                    pivotY: 0.96,
                    crownH: 0.42,
                    bendAmp: 0.0032,
                    phase: 4.1,
                    invertY: true,
                });
                const pDesk = makePlane(texDesk, 25);

                scene.add(
                    meshSky,
                    meshBirds,
                    meshMist,
                    meshValley,
                    waterfallSpray.mesh,
                    pCliffPine.mesh,
                    pTallPine.mesh,
                    pGinkgo.mesh,
                    pRedMaple.mesh,
                    pTerrace.mesh,
                    pStudio.mesh,
                    chimneySmoke.mesh,
                    pStudioGlow.mesh,
                    pLeftMaple.mesh,
                    pLeftPine.mesh,
                    pBridge.mesh,
                    pBoatShed.mesh,
                    meshKoiFish,
                    pPier.mesh,
                    pBoat.mesh,
                    pReeds.mesh,
                    pCanopy.mesh,
                    meshAtmo,
                    meshGodRays,
                    meshWindGust,
                    pDesk.mesh,
                    teacupSteam.mesh,
                );
                cleanups.push(() => {
                    geoFull.dispose();
                    skyMat.dispose();
                    birdMat.dispose();
                    mistMat.dispose();
                    valleyMat.dispose();
                    koiFishMat.dispose();
                    atmoMat.dispose();
                    godRayMat.dispose();
                    windGustMat.dispose();
                });

                let curViewportW = initW;
                let curViewportH = initH;
                let curViewW = 1;
                let curViewH = 1;
                let curPlaneW = 1;
                let curPlaneH = 1;
                let curValleyW = 1;
                let curValleyH = 1;
                let curValleyZ = 0;
                let curProjScale = (initH * dpr * 0.5) / TAN_HALF_FOV;

                const updateBoatTransform = (tSec: number) => {
                    const tfBoat = computeLayerTransform(curPlaneW, curPlaneH, HERO_PARALLAX_CONFIG.depths.boat);
                    const bMot = reduceMotion ? { offsetX: 0, offsetY: 0, rotationZ: 0 } : computeBoatMotion(tSec);
                    pBoat.mesh.position.set(
                        bMot.offsetX * tfBoat.width,
                        bMot.offsetY * tfBoat.height,
                        tfBoat.z,
                    );
                    pBoat.mesh.rotation.z = bMot.rotationZ;
                    pBoat.mesh.scale.set(
                        tfBoat.width * HERO_MOTION_CONFIG.baseCoverScale,
                        tfBoat.height * HERO_MOTION_CONFIG.baseCoverScale,
                        1,
                    );
                };

                const syncLayout = (tSec: number) => {
                    const fit = computeCoverPlaneSize(
                        curViewportW,
                        curViewportH,
                        imageAspect,
                        HERO_PARALLAX_CONFIG.cameraZ,
                        HERO_PARALLAX_CONFIG.fovDeg,
                    );
                    curViewW = fit.viewW;
                    curViewH = fit.viewH;
                    curPlaneW = fit.planeW;
                    curPlaneH = fit.planeH;
                    curProjScale = (curViewportH * dpr * 0.5) / TAN_HALF_FOV;

                    const baseScale = HERO_MOTION_CONFIG.baseCoverScale;
                    const D = HERO_PARALLAX_CONFIG.depths;
                    const wind = activeSeason.windStrength;

                    const placePlane = (mesh: ThreeNS.Mesh, depth: number, zBias = 0) => {
                        const tf = computeLayerTransform(curPlaneW, curPlaneH, depth);
                        const w = tf.width * baseScale;
                        const h = tf.height * baseScale;
                        mesh.position.set(0, 0, tf.z + zBias);
                        mesh.scale.set(w, h, 1);
                        return { tf, w, h };
                    };

                    // All background, valley, hillside trees & architecture sit rock-steady at depth = 0.00!
                    placePlane(meshSky, D.sky);
                    placePlane(meshBirds, D.sky, 0.0005);
                    placePlane(meshMist, D.mist, 0.001);

                    const val = placePlane(meshValley, D.valley, 0.002);
                    curValleyW = val.w;
                    curValleyH = val.h;
                    curValleyZ = val.tf.z;
                    waterfallSpray.mesh.position.set(
                        (0.380 - 0.5) * val.w,
                        (0.5 - 0.570) * val.h,
                        val.tf.z + 0.004,
                    );
                    waterfallSpray.mesh.scale.set(val.w * 0.12, val.h * 0.12, 1);

                    // Localized Orange-White Koi fish jumping quad locked to open emerald river bend between bridge & pier
                    meshKoiFish.position.set(
                        (0.440 - 0.5) * val.w,
                        (0.5 - 0.815) * val.h,
                        val.tf.z + 0.0165,
                    );
                    meshKoiFish.scale.set(val.w * 0.24, val.h * 0.21, 1);

                    placePlane(pCliffPine.mesh, D.cliffPine, 0.005);
                    placePlane(pTallPine.mesh, D.tallPine, 0.006);
                    placePlane(pGinkgo.mesh, D.ginkgo, 0.007);
                    placePlane(pRedMaple.mesh, D.redMaple, 0.008);
                    placePlane(pTerrace.mesh, D.terrace, 0.009);

                    const stu = placePlane(pStudio.mesh, D.studio, 0.010);
                    placePlane(pStudioGlow.mesh, D.studio, 0.012);
                    chimneySmoke.mesh.position.set(
                        (0.710 - 0.5) * stu.w,
                        (0.5 - 0.228) * stu.h,
                        stu.tf.z + 0.011,
                    );
                    chimneySmoke.mesh.scale.set(stu.w * (isDark ? 0.140 : 0.125), stu.h * (isDark ? 0.245 : 0.215), 1);
                    chimneySmoke.mesh.rotation.z = -0.34 - wind * 0.06;

                    placePlane(pLeftMaple.mesh, D.leftMaple, 0.013);
                    placePlane(pLeftPine.mesh, D.leftPine, 0.014);
                    placePlane(pBridge.mesh, D.bridge, 0.015);
                    placePlane(pBoatShed.mesh, D.boatShed, 0.016);

                    // Foreground-only mouse-parallax layers!
                    placePlane(pPier.mesh, D.pier);
                    updateBoatTransform(tSec);

                    placePlane(pReeds.mesh, D.reeds);
                    placePlane(pCanopy.mesh, D.canopy);

                    // Full-frame atmosphere, sunbeams & wind ribbons locked cleanly to viewport depth 0
                    placePlane(meshAtmo, 0, 0.018);
                    placePlane(meshGodRays, 0, 0.019);
                    placePlane(meshWindGust, 0, 0.0195);

                    const dsk = placePlane(pDesk.mesh, D.desk);
                    teacupSteam.mesh.position.set(
                        (0.325 - 0.5) * dsk.w,
                        (0.5 - 0.818) * dsk.h,
                        dsk.tf.z + 0.004,
                    );
                    teacupSteam.mesh.scale.set(dsk.w * 0.046, dsk.h * 0.12, 1);
                };

                let normX = 0;
                let normY = 0;

                const syncCamera = () => {
                    const cam = computeOffAxisCamera(
                        curViewW,
                        curViewH,
                        curViewportW,
                        curViewportH,
                        normX,
                        normY,
                    );
                    camera.position.set(cam.camX, cam.camY, HERO_PARALLAX_CONFIG.cameraZ);
                    camera.setViewOffset(
                        curViewportW,
                        curViewportH,
                        cam.viewOffsetX,
                        cam.viewOffsetY,
                        curViewportW,
                        curViewportH,
                    );
                    camera.updateProjectionMatrix();
                };

                renderer.setSize(curViewportW, curViewportH, false);
                camera.aspect = curViewportW / curViewportH;
                syncLayout(0);
                syncCamera();

                if (reduceMotion) {
                    chimneySmoke.mesh.visible = false;
                    waterfallSpray.mesh.visible = false;
                    teacupSteam.mesh.visible = false;
                    meshGodRays.visible = false;
                    meshBirds.visible = false;
                    meshWindGust.visible = false;
                    meshKoiFish.visible = false;
                    applySeasonRef.current = (profile: HeroSeasonProfile) => {
                        activeSeason = profile;
                        mistMat.uniforms.uOpacity.value = mistBaseOpacity * profile.mistOpacityBoost;
                        mistMat.uniforms.uCloudCover.value = profile.cloudCover;
                        mistMat.uniforms.uCloudColor.value.set(
                            isDark ? profile.cloudColorDark : profile.cloudColorLight,
                        );
                        mistMat.uniforms.uCloudShadow.value.set(
                            isDark ? '#0b192c' : profile.cloudShadowLight,
                        );
                        pStudioGlow.mat.opacity = glowBaseOpacity * profile.studioGlowBoost;
                        valleyMat.uniforms.uStudioGlowBoost.value = profile.studioGlowBoost;
                        atmoMat.uniforms.uTintColor.value.set(
                            isDark ? profile.atmosphereColorDark : profile.atmosphereColorLight,
                        );
                        atmoMat.uniforms.uTintOpacity.value = isDark
                            ? profile.atmosphereOpacityDark
                            : profile.atmosphereOpacityLight;
                        skyMat.uniforms.uMoonPhase.value = isDark ? moonPhaseCode(profile.moonPhaseDark) : 0;
                        skyMat.uniforms.uMoonGlow.value = isDark ? profile.moonGlowDark : 0;
                        renderer.render(scene, camera);
                    };
                    const resizeObserver = new ResizeObserver(() => {
                        if (disposed || !hostRef.current) return;
                        curViewportW = Math.max(1, hostRef.current.clientWidth);
                        curViewportH = Math.max(1, hostRef.current.clientHeight);
                        renderer.setSize(curViewportW, curViewportH, false);
                        camera.aspect = curViewportW / curViewportH;
                        syncLayout(0);
                        syncCamera();
                        renderer.render(scene, camera);
                    });
                    resizeObserver.observe(container);
                    cleanups.push(() => resizeObserver.disconnect());

                    renderer.render(scene, camera);
                    setReady(true);
                    markHeroReady(() => !disposed && mountedRef.current);
                    return;
                }

                // ─── Seasonal Procedural Particle Engine (High-Contrast Ink-Outlined Light Sprites + Instant Month Switching)
                const seedAt = (i: number, k: number) => {
                    const s = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
                    return s - Math.floor(s);
                };

                const spriteTextures: Record<HeroPrimaryParticleKind, ThreeNS.CanvasTexture> = {
                    blossom: createBlossomTexture(THREE, 'blossom', isDark),
                    sakura: createBlossomTexture(THREE, 'sakura', isDark),
                    pollen: createSoftDotTexture(THREE),
                    rain: createRainStreakTexture(THREE),
                    leaf: createMapleLeafTexture(THREE, isDark),
                    snow: createSnowflakeTexture(THREE, isDark),
                };
                const lanternTex = createSkyLanternTexture(THREE);
                const butterflyTex = createButterflyTexture(THREE);
                const moteTex = spriteTextures.pollen;
                cleanups.push(() => {
                    for (const tex of Object.values(spriteTextures)) tex.dispose();
                    lanternTex.dispose();
                    butterflyTex.dispose();
                });

                // 1) Primary seasonal particle pool — GPU ShaderMaterial (1 draw call for up to 240 tumbling/depth-sized particles!)
                const priPos = new Float32Array(MAX_PRIMARY_PARTICLES * 3);
                const priCol = new Float32Array(MAX_PRIMARY_PARTICLES * 3);
                const priSize = new Float32Array(MAX_PRIMARY_PARTICLES);
                const priRot = new Float32Array(MAX_PRIMARY_PARTICLES);
                const priTilt = new Float32Array(MAX_PRIMARY_PARTICLES);
                const priAlpha = new Float32Array(MAX_PRIMARY_PARTICLES);
                const priSeed = new Float32Array(MAX_PRIMARY_PARTICLES * 5); // [phase, spdMul, driftMul, sizeMul, spinSpd]

                const resetPrimary = (i: number, randomY: boolean) => {
                    // Uniform natural coverage across the entire viewport width (including behind & left of hero headline!)
                    const xFrac = -0.02 + seedAt(i, 21) * 1.06;
                    priPos[i * 3] = (xFrac - 0.5) * curViewW;
                    priPos[i * 3 + 1] = randomY
                        ? (-0.48 + seedAt(i, 12) * 0.98) * curViewH
                        : (0.48 + seedAt(i, 13) * 0.16) * curViewH;
                    // 2 depth tiers: 55% distant fine layer, 45% rich near/foreground layer
                    const isNear = seedAt(i, 19) > 0.55;
                    priPos[i * 3 + 2] = isNear
                        ? 0.55 + seedAt(i, 14) * 0.75
                        : 0.06 + seedAt(i, 14) * 0.42;
                };
                for (let i = 0; i < MAX_PRIMARY_PARTICLES; i++) {
                    resetPrimary(i, true);
                    const isNear = seedAt(i, 19) > 0.55;
                    priSeed[i * 5] = seedAt(i, 15) * Math.PI * 2;
                    priSeed[i * 5 + 1] = isNear ? 0.92 + seedAt(i, 16) * 0.52 : 0.58 + seedAt(i, 16) * 0.40;
                    priSeed[i * 5 + 2] = 0.65 + seedAt(i, 17) * 0.85;
                    priSeed[i * 5 + 3] = isNear ? 1.05 + seedAt(i, 18) * 0.72 : 0.48 + seedAt(i, 18) * 0.42;
                    priSeed[i * 5 + 4] = (seedAt(i, 23) < 0.5 ? -1 : 1) * (0.9 + seedAt(i, 24) * 1.9);
                    priRot[i] = priSeed[i * 5];
                    priTilt[i] = 1.0;
                    const initNx = priPos[i * 3] / Math.max(0.01, curViewW) + 0.5;
                    const initNy = 0.5 - priPos[i * 3 + 1] / Math.max(0.01, curViewH);
                    priAlpha[i] = computeCopyZoneOpacityFactor(initNx, initNy);
                }
                const priGeo = new THREE.BufferGeometry();
                const priPosAttr = new THREE.BufferAttribute(priPos, 3);
                const priColAttr = new THREE.BufferAttribute(priCol, 3);
                const priSizeAttr = new THREE.BufferAttribute(priSize, 1);
                const priRotAttr = new THREE.BufferAttribute(priRot, 1);
                const priTiltAttr = new THREE.BufferAttribute(priTilt, 1);
                const priAlphaAttr = new THREE.BufferAttribute(priAlpha, 1);
                priPosAttr.setUsage(THREE.DynamicDrawUsage);
                priRotAttr.setUsage(THREE.DynamicDrawUsage);
                priTiltAttr.setUsage(THREE.DynamicDrawUsage);
                priAlphaAttr.setUsage(THREE.DynamicDrawUsage);
                priGeo.setAttribute('position', priPosAttr);
                priGeo.setAttribute('color', priColAttr);
                priGeo.setAttribute('aSize', priSizeAttr);
                priGeo.setAttribute('aRot', priRotAttr);
                priGeo.setAttribute('aTilt', priTiltAttr);
                priGeo.setAttribute('aAlpha', priAlphaAttr);
                const priMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uMap: { value: spriteTextures[activeSeason.primaryKind] },
                        uOpacity: {
                            value: isDark ? activeSeason.primaryOpacityDark : activeSeason.primaryOpacityLight,
                        },
                        uProjScale: { value: curProjScale },
                        uTumble: { value: 0 },
                    },
                    vertexShader: PARTICLE_VERT,
                    fragmentShader: PARTICLE_FRAG,
                    vertexColors: true,
                    transparent: true,
                    depthTest: false,
                    depthWrite: false,
                });
                const priPoints = new THREE.Points(priGeo, priMat);
                priPoints.renderOrder = 23;
                priPoints.frustumCulled = false;
                scene.add(priPoints);
                cleanups.push(() => {
                    scene.remove(priPoints);
                    priGeo.dispose();
                    priMat.dispose();
                });

                // 2) Secondary seasonal overlay (e.g. tumbling peach blossoms in Feb spring drizzle, or 6 late maple leaves in Dec snow!)
                const secPos = new Float32Array(MAX_SECONDARY_PARTICLES * 3);
                const secCol = new Float32Array(MAX_SECONDARY_PARTICLES * 3);
                const secSize = new Float32Array(MAX_SECONDARY_PARTICLES);
                const secRot = new Float32Array(MAX_SECONDARY_PARTICLES);
                const secTilt = new Float32Array(MAX_SECONDARY_PARTICLES);
                const secAlpha = new Float32Array(MAX_SECONDARY_PARTICLES);
                const secSeed = new Float32Array(MAX_SECONDARY_PARTICLES * 4);
                const resetSecondary = (i: number, randomY: boolean) => {
                    secPos[i * 3] = (-0.50 + seedAt(i, 41) * 1.02) * curViewW;
                    secPos[i * 3 + 1] = randomY
                        ? (-0.44 + seedAt(i, 42) * 0.90) * curViewH
                        : (0.46 + seedAt(i, 43) * 0.14) * curViewH;
                    secPos[i * 3 + 2] = 0.35 + seedAt(i, 44) * 0.72;
                };
                for (let i = 0; i < MAX_SECONDARY_PARTICLES; i++) {
                    resetSecondary(i, true);
                    secSeed[i * 4] = seedAt(i, 45) * Math.PI * 2;
                    secSeed[i * 4 + 1] = 0.036 + seedAt(i, 46) * 0.028;
                    secSeed[i * 4 + 2] = 0.024 + seedAt(i, 47) * 0.024;
                    secSeed[i * 4 + 3] = 0.75 + seedAt(i, 48) * 0.55;
                    secSize[i] = 0.068 * secSeed[i * 4 + 3];
                    secRot[i] = secSeed[i * 4];
                    secTilt[i] = 1.0;
                    secAlpha[i] = 1.0;
                }
                const secGeo = new THREE.BufferGeometry();
                const secPosAttr = new THREE.BufferAttribute(secPos, 3);
                const secColAttr = new THREE.BufferAttribute(secCol, 3);
                const secSizeAttr = new THREE.BufferAttribute(secSize, 1);
                const secRotAttr = new THREE.BufferAttribute(secRot, 1);
                const secTiltAttr = new THREE.BufferAttribute(secTilt, 1);
                const secAlphaAttr = new THREE.BufferAttribute(secAlpha, 1);
                secPosAttr.setUsage(THREE.DynamicDrawUsage);
                secRotAttr.setUsage(THREE.DynamicDrawUsage);
                secTiltAttr.setUsage(THREE.DynamicDrawUsage);
                secAlphaAttr.setUsage(THREE.DynamicDrawUsage);
                secGeo.setAttribute('position', secPosAttr);
                secGeo.setAttribute('color', secColAttr);
                secGeo.setAttribute('aSize', secSizeAttr);
                secGeo.setAttribute('aRot', secRotAttr);
                secGeo.setAttribute('aTilt', secTiltAttr);
                secGeo.setAttribute('aAlpha', secAlphaAttr);
                const secMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uMap: { value: spriteTextures.leaf },
                        uOpacity: { value: isDark ? 0.78 : 0.94 },
                        uProjScale: { value: curProjScale },
                        uTumble: { value: 1.0 },
                    },
                    vertexShader: PARTICLE_VERT,
                    fragmentShader: PARTICLE_FRAG,
                    vertexColors: true,
                    transparent: true,
                    depthTest: false,
                    depthWrite: false,
                });
                const secPoints = new THREE.Points(secGeo, secMat);
                secPoints.renderOrder = 23;
                secPoints.frustumCulled = false;
                scene.add(secPoints);
                cleanups.push(() => {
                    scene.remove(secPoints);
                    secGeo.dispose();
                    secMat.dispose();
                });

                // 2b) Floating River Leaves / Sakura Petals drifting downstream physically UNDER the L5 wooden bridge (renderOrder 4!)
                const riverPos = new Float32Array(MAX_RIVER_DRIFT * 3);
                const riverCol = new Float32Array(MAX_RIVER_DRIFT * 3);
                const riverSize = new Float32Array(MAX_RIVER_DRIFT);
                const riverRot = new Float32Array(MAX_RIVER_DRIFT);
                const riverTilt = new Float32Array(MAX_RIVER_DRIFT);
                const riverAlpha = new Float32Array(MAX_RIVER_DRIFT);
                const riverProg = new Float32Array(MAX_RIVER_DRIFT);
                const riverSeed = new Float32Array(MAX_RIVER_DRIFT * 4); // [lane, speed, rotOffset, sizeMul]
                for (let i = 0; i < MAX_RIVER_DRIFT; i++) {
                    riverProg[i] = (i / MAX_RIVER_DRIFT + seedAt(i, 81) * 0.05) % 1;
                    riverSeed[i * 4] = (seedAt(i, 82) * 2 - 1) * 0.78;
                    riverSeed[i * 4 + 1] = 0.022 + seedAt(i, 83) * 0.015;
                    riverSeed[i * 4 + 2] = seedAt(i, 84) * Math.PI * 2;
                    riverSeed[i * 4 + 3] = 0.76 + seedAt(i, 85) * 0.48;
                    riverTilt[i] = 1.0;
                }
                const riverGeo = new THREE.BufferGeometry();
                const riverPosAttr = new THREE.BufferAttribute(riverPos, 3);
                const riverColAttr = new THREE.BufferAttribute(riverCol, 3);
                const riverSizeAttr = new THREE.BufferAttribute(riverSize, 1);
                const riverRotAttr = new THREE.BufferAttribute(riverRot, 1);
                const riverAlphaAttr = new THREE.BufferAttribute(riverAlpha, 1);
                riverPosAttr.setUsage(THREE.DynamicDrawUsage);
                riverSizeAttr.setUsage(THREE.DynamicDrawUsage);
                riverRotAttr.setUsage(THREE.DynamicDrawUsage);
                riverAlphaAttr.setUsage(THREE.DynamicDrawUsage);
                riverGeo.setAttribute('position', riverPosAttr);
                riverGeo.setAttribute('color', riverColAttr);
                riverGeo.setAttribute('aSize', riverSizeAttr);
                riverGeo.setAttribute('aRot', riverRotAttr);
                riverGeo.setAttribute('aTilt', new THREE.BufferAttribute(riverTilt, 1));
                riverGeo.setAttribute('aAlpha', riverAlphaAttr);
                const riverMat = new THREE.ShaderMaterial({
                    uniforms: {
                        uMap: { value: spriteTextures.leaf },
                        uOpacity: { value: isDark ? 0.80 : 0.92 },
                        uProjScale: { value: curProjScale },
                        uIsDark: { value: isDark ? 1.0 : 0.0 },
                    },
                    vertexShader: PARTICLE_VERT,
                    fragmentShader: RIVER_DRIFT_FRAG,
                    vertexColors: true,
                    transparent: true,
                    depthTest: false,
                    depthWrite: false,
                });
                const riverPoints = new THREE.Points(riverGeo, riverMat);
                riverPoints.renderOrder = 4; // Above L1 water (3), physically UNDER L5 wooden bridge (15) & L6a pier (17)!
                riverPoints.frustumCulled = false;
                scene.add(riverPoints);
                cleanups.push(() => {
                    scene.remove(riverPoints);
                    riverGeo.dispose();
                    riverMat.dispose();
                });

                // 3) Ambient Sun Motes (Light) / Summer & Night Fireflies (Dark)
                const motePos = new Float32Array(MAX_MOTES * 3);
                const moteCol = new Float32Array(MAX_MOTES * 3);
                const moteSeed = new Float32Array(MAX_MOTES * 4);
                const lightMoteA = new THREE.Color('#f59e0b');
                const lightMoteB = new THREE.Color('#fef08a');
                const darkMoteAmber = new THREE.Color('#fde047');
                const darkMoteCyan = new THREE.Color('#61e8ff');
                const tmpCol = new THREE.Color();

                const resetMote = (i: number, randomY: boolean) => {
                    motePos[i * 3] = (-0.06 + seedAt(i, 1) * 0.58) * curViewW;
                    motePos[i * 3 + 1] = randomY
                        ? (-0.46 + seedAt(i, 2) * 0.88) * curViewH
                        : isDark
                          ? -0.46 * curViewH
                          : 0.44 * curViewH;
                    motePos[i * 3 + 2] = 0.18 + seedAt(i, 3) * 0.75;
                };
                for (let i = 0; i < MAX_MOTES; i++) {
                    resetMote(i, true);
                    moteSeed[i * 4] = seedAt(i, 4) * Math.PI * 2;
                    moteSeed[i * 4 + 1] = 0.025 + seedAt(i, 5) * 0.032;
                    moteSeed[i * 4 + 2] = 0.012 + seedAt(i, 6) * 0.022;
                    moteSeed[i * 4 + 3] = 0.7 + seedAt(i, 7) * 1.1;
                    if (isDark) {
                        tmpCol.copy(seedAt(i, 8) < 0.34 ? darkMoteCyan : darkMoteAmber);
                    } else {
                        tmpCol.copy(lightMoteA).lerp(lightMoteB, seedAt(i, 8));
                    }
                    moteCol[i * 3] = tmpCol.r;
                    moteCol[i * 3 + 1] = tmpCol.g;
                    moteCol[i * 3 + 2] = tmpCol.b;
                }
                const moteGeo = new THREE.BufferGeometry();
                const motePosAttr = new THREE.BufferAttribute(motePos, 3);
                motePosAttr.setUsage(THREE.DynamicDrawUsage);
                moteGeo.setAttribute('position', motePosAttr);
                moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
                const moteMat = new THREE.PointsMaterial({
                    map: moteTex,
                    size: isDark ? (useSmall ? 0.062 : 0.052) : useSmall ? 0.044 : 0.036,
                    vertexColors: true,
                    transparent: true,
                    opacity: isDark ? activeSeason.moteOpacityDark : activeSeason.moteOpacityLight,
                    blending: isDark ? THREE.AdditiveBlending : THREE.NormalBlending,
                    depthTest: false,
                    depthWrite: false,
                    sizeAttenuation: true,
                });
                const motePoints = new THREE.Points(moteGeo, moteMat);
                motePoints.renderOrder = 24;
                motePoints.frustumCulled = false;
                scene.add(motePoints);
                cleanups.push(() => {
                    scene.remove(motePoints);
                    moteGeo.dispose();
                    moteMat.dispose();
                });

                // 4) Summer Hovering Watercolor Butterflies near stream & wooden bridge (Light mode months 3..7)
                const bfPos = new Float32Array(MAX_BUTTERFLIES * 3);
                const bfBase = new Float32Array(MAX_BUTTERFLIES * 3);
                for (let i = 0; i < MAX_BUTTERFLIES; i++) {
                    // Hover peacefully over lower river & wooden bridge area (well below headline!)
                    bfBase[i * 3] = (-0.22 + seedAt(i, 71) * 0.56) * curViewW;
                    bfBase[i * 3 + 1] = (-0.32 + seedAt(i, 72) * 0.28) * curViewH;
                    bfBase[i * 3 + 2] = seedAt(i, 73) * Math.PI * 2;
                    bfPos[i * 3] = bfBase[i * 3];
                    bfPos[i * 3 + 1] = bfBase[i * 3 + 1];
                    bfPos[i * 3 + 2] = 0.25 + seedAt(i, 74) * 0.35;
                }
                const bfGeo = new THREE.BufferGeometry();
                const bfPosAttr = new THREE.BufferAttribute(bfPos, 3);
                bfPosAttr.setUsage(THREE.DynamicDrawUsage);
                bfGeo.setAttribute('position', bfPosAttr);
                const bfMat = new THREE.PointsMaterial({
                    map: butterflyTex,
                    size: useSmall ? 0.095 : 0.082,
                    transparent: true,
                    opacity: 0.90,
                    depthTest: false,
                    depthWrite: false,
                    sizeAttenuation: true,
                });
                const bfPoints = new THREE.Points(bfGeo, bfMat);
                bfPoints.renderOrder = 24;
                bfPoints.frustumCulled = false;
                scene.add(bfPoints);
                cleanups.push(() => {
                    scene.remove(bfPoints);
                    bfGeo.dispose();
                    bfMat.dispose();
                });

                // 5) Distant Mid-Autumn / Tet Sky Lanterns floating behind L1 ridge / in front of L0 mountains (Dark mode)
                const lanPos = new Float32Array(MAX_LANTERNS * 3);
                const lanSeed = new Float32Array(MAX_LANTERNS * 3);
                const resetLantern = (i: number, randomY: boolean) => {
                    lanPos[i * 3] = (-0.02 + seedAt(i, 61) * 0.44) * curViewW;
                    lanPos[i * 3 + 1] = randomY
                        ? (0.06 + seedAt(i, 62) * 0.42) * curViewH
                        : -0.02 * curViewH;
                    lanPos[i * 3 + 2] = 0.0008;
                };
                for (let i = 0; i < MAX_LANTERNS; i++) {
                    resetLantern(i, true);
                    lanSeed[i * 3] = seedAt(i, 64) * Math.PI * 2;
                    lanSeed[i * 3 + 1] = 0.018 + seedAt(i, 65) * 0.014;
                    lanSeed[i * 3 + 2] = 0.008 + seedAt(i, 66) * 0.009;
                }
                const lanGeo = new THREE.BufferGeometry();
                const lanPosAttr = new THREE.BufferAttribute(lanPos, 3);
                lanPosAttr.setUsage(THREE.DynamicDrawUsage);
                lanGeo.setAttribute('position', lanPosAttr);
                const lanMat = new THREE.PointsMaterial({
                    map: lanternTex,
                    size: useSmall ? 0.17 : 0.145,
                    transparent: true,
                    opacity: 0.94,
                    blending: THREE.AdditiveBlending,
                    depthTest: false,
                    depthWrite: false,
                    sizeAttenuation: true,
                });
                const lanPoints = new THREE.Points(lanGeo, lanMat);
                lanPoints.renderOrder = 1;
                lanPoints.frustumCulled = false;
                scene.add(lanPoints);
                cleanups.push(() => {
                    scene.remove(lanPoints);
                    lanGeo.dispose();
                    lanMat.dispose();
                });

                let activePriCount = 0;
                let activeSecCount = 0;
                let activeRiverCount = 0;
                let activeMoteCount = 0;
                let activeLanCount = 0;
                let activeBfCount = 0;

                const riverPaletteForKind = (kind: HeroRiverDriftKind): ThreeNS.Color[] => {
                    if (kind === 'blossom') {
                        return isDark
                            ? [new THREE.Color('#fb7185'), new THREE.Color('#fbbf24'), new THREE.Color('#f472b6')]
                            : [new THREE.Color('#e11d48'), new THREE.Color('#eab308'), new THREE.Color('#f43f5e')];
                    }
                    if (kind === 'sakura') {
                        return isDark
                            ? [new THREE.Color('#f9a8d4'), new THREE.Color('#f472b6'), new THREE.Color('#fbcfe8')]
                            : [new THREE.Color('#db2777'), new THREE.Color('#ec4899'), new THREE.Color('#f472b6')];
                    }
                    return isDark
                        ? [new THREE.Color('#ea580c'), new THREE.Color('#f59e0b'), new THREE.Color('#dc2626')]
                        : [new THREE.Color('#b91c1c'), new THREE.Color('#ea580c'), new THREE.Color('#d97706')];
                };

                const sizeScaleForKind = (profile: HeroSeasonProfile): number => {
                    if (profile.primaryKind === 'rain') {
                        return profile.rainIntensity === 'heavy' ? 1.12 : 0.88;
                    }
                    if (profile.primaryKind === 'snow') return 0.58;
                    if (profile.primaryKind === 'pollen') return 0.62;
                    return 0.66;
                };

                const applySeasonProfile = (profile: HeroSeasonProfile) => {
                    activeSeason = profile;
                    activePriCount = Math.min(
                        MAX_PRIMARY_PARTICLES,
                        useSmall ? profile.primaryCountMobile : profile.primaryCountDesktop,
                    );
                    activeSecCount =
                        profile.secondaryKind === 'none'
                            ? 0
                            : Math.min(
                                  MAX_SECONDARY_PARTICLES,
                                  useSmall ? profile.secondaryCountMobile : profile.secondaryCountDesktop,
                              );
                    activeRiverCount =
                        profile.riverDriftKind === 'none'
                            ? 0
                            : Math.min(
                                  MAX_RIVER_DRIFT,
                                  useSmall ? profile.riverDriftCountMobile : profile.riverDriftCountDesktop,
                              );
                    activeMoteCount = Math.min(
                        MAX_MOTES,
                        useSmall ? profile.moteCountMobile : profile.moteCountDesktop,
                    );
                    activeLanCount = isDark ? Math.min(MAX_LANTERNS, profile.skyLanternCountDark) : 0;
                    activeBfCount = !isDark ? Math.min(MAX_BUTTERFLIES, profile.butterflyCountLight) : 0;

                    const basePriSize =
                        (useSmall ? profile.primarySizeMobile : profile.primarySizeDesktop) * sizeScaleForKind(profile);
                    const shouldTumble =
                        profile.primaryKind === 'leaf' ||
                        profile.primaryKind === 'sakura' ||
                        profile.primaryKind === 'blossom';

                    priGeo.setDrawRange(0, activePriCount);
                    priMat.uniforms.uMap.value = spriteTextures[profile.primaryKind];
                    priMat.uniforms.uOpacity.value = isDark ? profile.primaryOpacityDark : profile.primaryOpacityLight;
                    priMat.uniforms.uTumble.value = shouldTumble ? 1.0 : 0.0;
                    priMat.uniforms.uProjScale.value = curProjScale;
                    priMat.blending =
                        isDark && profile.primaryKind === 'pollen'
                            ? THREE.AdditiveBlending
                            : THREE.NormalBlending;
                    priMat.needsUpdate = true;

                    const palHex = isDark ? profile.primaryColorsDark : profile.primaryColorsLight;
                    const palCols = palHex.map((hx) => new THREE.Color(hx));
                    for (let i = 0; i < MAX_PRIMARY_PARTICLES; i++) {
                        const c = palCols[i % palCols.length];
                        priCol[i * 3] = c.r;
                        priCol[i * 3 + 1] = c.g;
                        priCol[i * 3 + 2] = c.b;
                        priSize[i] = basePriSize * priSeed[i * 5 + 3];
                    }
                    priColAttr.needsUpdate = true;
                    priSizeAttr.needsUpdate = true;

                    // Secondary overlay (Feb peach blossoms in spring drizzle, or Dec late autumn maple leaves in snow)
                    secGeo.setDrawRange(0, activeSecCount);
                    secPoints.visible = activeSecCount > 0;
                    if (profile.secondaryKind !== 'none') {
                        secMat.uniforms.uMap.value = spriteTextures[profile.secondaryKind];
                        secMat.uniforms.uProjScale.value = curProjScale;
                        const secPal = riverPaletteForKind(profile.secondaryKind);
                        for (let i = 0; i < MAX_SECONDARY_PARTICLES; i++) {
                            const c = secPal[i % secPal.length];
                            secCol[i * 3] = c.r;
                            secCol[i * 3 + 1] = c.g;
                            secCol[i * 3 + 2] = c.b;
                            secSize[i] = (useSmall ? 0.072 : 0.064) * secSeed[i * 4 + 3];
                        }
                        secColAttr.needsUpdate = true;
                        secSizeAttr.needsUpdate = true;
                    }

                    // River drift floating petals & maple leaves (renderOrder 4 — passes under L5 wooden bridge!)
                    riverGeo.setDrawRange(0, activeRiverCount);
                    riverPoints.visible = activeRiverCount > 0;
                    if (profile.riverDriftKind !== 'none') {
                        riverMat.uniforms.uMap.value = spriteTextures[profile.riverDriftKind];
                        riverMat.uniforms.uProjScale.value = curProjScale;
                        const rPal = riverPaletteForKind(profile.riverDriftKind);
                        for (let i = 0; i < MAX_RIVER_DRIFT; i++) {
                            const c = rPal[i % rPal.length];
                            riverCol[i * 3] = c.r;
                            riverCol[i * 3 + 1] = c.g;
                            riverCol[i * 3 + 2] = c.b;
                        }
                        riverColAttr.needsUpdate = true;
                    }

                    moteGeo.setDrawRange(0, activeMoteCount);

                    bfGeo.setDrawRange(0, activeBfCount);
                    bfPoints.visible = activeBfCount > 0;

                    lanGeo.setDrawRange(0, activeLanCount);
                    lanPoints.visible = activeLanCount > 0;

                    for (const sm of swayMaterials) {
                        sm.uniforms.uWindStrength.value = profile.windStrength;
                    }
                    birdMat.uniforms.uEnabled.value = !isDark && profile.birdsEnabledLight ? 1.0 : 0.0;
                    valleyMat.uniforms.uWindStrength.value = profile.windStrength;
                    valleyMat.uniforms.uRainRipples.value = profile.rainRippleStrength;
                    valleyMat.uniforms.uRainSplash.value = profile.rainSplashStrength;
                    valleyMat.uniforms.uStudioGlowBoost.value = profile.studioGlowBoost;
                    mistMat.uniforms.uOpacity.value = mistBaseOpacity * profile.mistOpacityBoost;
                    mistMat.uniforms.uCloudCover.value = profile.cloudCover;
                    mistMat.uniforms.uCloudColor.value.set(
                        isDark ? profile.cloudColorDark : profile.cloudColorLight,
                    );
                    mistMat.uniforms.uCloudShadow.value.set(isDark ? '#0b192c' : profile.cloudShadowLight);
                    mistMat.uniforms.uWindStrength.value = profile.windStrength;

                    windGustMat.uniforms.uGustStrength.value = profile.windGustStrength;
                    meshWindGust.visible = profile.windGustStrength > 0.01;

                    koiFishMat.uniforms.uInterval.value = profile.fishJumpIntervalSec;
                    meshKoiFish.visible = profile.fishJumpIntervalSec > 0.5;

                    chimneySmoke.mat.uniforms.uOpacity.value = chimneySmoke.baseOpacity * profile.smokeOpacityBoost;
                    chimneySmoke.mesh.rotation.z = -0.34 - profile.windStrength * 0.06;
                    teacupSteam.mat.uniforms.uOpacity.value = teacupSteam.baseOpacity * profile.smokeOpacityBoost;
                    godRayMat.uniforms.uStrength.value = isDark ? 0 : profile.godRayStrengthLight;
                    meshGodRays.visible = !isDark && profile.godRayStrengthLight > 0.005;

                    atmoMat.uniforms.uTintColor.value.set(
                        isDark ? profile.atmosphereColorDark : profile.atmosphereColorLight,
                    );
                    atmoMat.uniforms.uTintOpacity.value = isDark
                        ? profile.atmosphereOpacityDark
                        : profile.atmosphereOpacityLight;
                    skyMat.uniforms.uMoonPhase.value = isDark ? moonPhaseCode(profile.moonPhaseDark) : 0;
                    skyMat.uniforms.uMoonGlow.value = isDark ? profile.moonGlowDark : 0;
                };

                applySeasonProfile(activeSeason);
                applySeasonRef.current = applySeasonProfile;

                let elapsedSec = 0;
                const resizeObserver = new ResizeObserver(() => {
                    if (disposed || !hostRef.current) return;
                    const prevW = curViewW;
                    const prevH = curViewH;
                    curViewportW = Math.max(1, hostRef.current.clientWidth);
                    curViewportH = Math.max(1, hostRef.current.clientHeight);
                    renderer.setSize(curViewportW, curViewportH, false);
                    camera.aspect = curViewportW / curViewportH;
                    syncLayout(elapsedSec);
                    priMat.uniforms.uProjScale.value = curProjScale;
                    secMat.uniforms.uProjScale.value = curProjScale;
                    riverMat.uniforms.uProjScale.value = curProjScale;
                    if (prevW > 0 && prevH > 0) {
                        const sx = curViewW / prevW;
                        const sy = curViewH / prevH;
                        for (let i = 0; i < MAX_PRIMARY_PARTICLES; i++) {
                            priPos[i * 3] *= sx;
                            priPos[i * 3 + 1] *= sy;
                        }
                        for (let i = 0; i < MAX_SECONDARY_PARTICLES; i++) {
                            secPos[i * 3] *= sx;
                            secPos[i * 3 + 1] *= sy;
                        }
                        for (let i = 0; i < MAX_MOTES; i++) {
                            motePos[i * 3] *= sx;
                            motePos[i * 3 + 1] *= sy;
                        }
                        for (let i = 0; i < MAX_BUTTERFLIES; i++) {
                            bfBase[i * 3] *= sx;
                            bfBase[i * 3 + 1] *= sy;
                            bfPos[i * 3] *= sx;
                            bfPos[i * 3 + 1] *= sy;
                        }
                        for (let i = 0; i < MAX_LANTERNS; i++) {
                            lanPos[i * 3] *= sx;
                            lanPos[i * 3 + 1] *= sy;
                        }
                        priPosAttr.needsUpdate = true;
                        secPosAttr.needsUpdate = true;
                        motePosAttr.needsUpdate = true;
                        bfPosAttr.needsUpdate = true;
                        lanPosAttr.needsUpdate = true;
                    }
                    syncCamera();
                });
                resizeObserver.observe(container);
                cleanups.push(() => resizeObserver.disconnect());

                let inView = true;
                let running = false;
                let lastTickMs = performance.now();
                let pointerNormX = 0;
                let pointerNormY = 0;
                let pointerWeight = 0;
                let pointerActive = false;

                renderer.render(scene, camera);

                const tick = (nowMs: number) => {
                    const rawDt = (nowMs - lastTickMs) / 1000;
                    lastTickMs = nowMs;
                    const dt = Number.isFinite(rawDt) && rawDt > 0 ? Math.min(rawDt, 0.1) : 0;
                    elapsedSec += dt;

                    // 1) Rock-steady camera when idle; foreground-only parallax held smoothly while pointer stays on hero
                    pointerWeight = smoothParallaxStep(pointerWeight, pointerActive ? 1 : 0, dt, 4.5);
                    const idle = computeAmbientDrift(elapsedSec);
                    const blended = blendParallaxInput(
                        idle.x,
                        idle.y,
                        pointerNormX,
                        pointerNormY,
                        pointerWeight,
                    );
                    normX = smoothParallaxStep(normX, blended.x, dt);
                    normY = smoothParallaxStep(normY, blended.y, dt);
                    syncCamera();

                    // 2) Update all living shaders (sky, birds, clouds/mist, valley water/waterfall, Koi fish, wind gusts, 8 swaying flora planes)
                    skyMat.uniforms.uTime.value = elapsedSec;
                    birdMat.uniforms.uTime.value = elapsedSec;
                    valleyMat.uniforms.uTime.value = elapsedSec;
                    mistMat.uniforms.uTime.value = elapsedSec;
                    koiFishMat.uniforms.uTime.value = elapsedSec;
                    godRayMat.uniforms.uTime.value = elapsedSec;
                    windGustMat.uniforms.uTime.value = elapsedSec;
                    chimneySmoke.mat.uniforms.uTime.value = elapsedSec;
                    waterfallSpray.mat.uniforms.uTime.value = elapsedSec;
                    teacupSteam.mat.uniforms.uTime.value = elapsedSec;

                    // Synchronize subtle breeze gust pulse with illustrated curling wind ribbons!
                    const gustPulse =
                        activeSeason.windGustStrength > 0.01
                            ? Math.max(0, Math.sin(((elapsedSec + 1.4) / 8.2) * Math.PI * 2)) *
                              activeSeason.windGustStrength *
                              0.32
                            : 0;
                    const liveWind = activeSeason.windStrength + gustPulse;
                    for (const sm of swayMaterials) {
                        sm.uniforms.uTime.value = elapsedSec;
                        sm.uniforms.uWindStrength.value = liveWind;
                    }
                    valleyMat.uniforms.uWindStrength.value = liveWind;
                    pStudioGlow.mat.opacity =
                        glowBaseOpacity *
                        activeSeason.studioGlowBoost *
                        (0.86 + 0.14 * Math.sin(elapsedSec * 1.25));

                    updateBoatTransform(elapsedSec);

                    // 3) Step primary seasonal particles with per-particle 3D tumble, rain slant & Copy-Zone alpha attenuation
                    const isRain = activeSeason.primaryKind === 'rain';
                    const isPollen = activeSeason.primaryKind === 'pollen';
                    const isSnow = activeSeason.primaryKind === 'snow';
                    const rainSlantRad =
                        activeSeason.rainIntensity === 'heavy'
                            ? 0.28
                            : activeSeason.month === 5
                              ? 0.19
                              : 0.12;
                    for (let i = 0; i < activePriCount; i++) {
                        const phase = priSeed[i * 5];
                        const spdMul = priSeed[i * 5 + 1];
                        const driftMul = priSeed[i * 5 + 2];
                        const spinSpd = priSeed[i * 5 + 4];
                        const fallSpd = activeSeason.primaryFallSpeed * spdMul;
                        const driftX = activeSeason.primaryDriftX * driftMul * liveWind;

                        if (isRain) {
                            priPos[i * 3] -= driftX * dt;
                            priPos[i * 3 + 1] -= fallSpd * dt;
                            priRot[i] = rainSlantRad;
                            priTilt[i] = 1.0;
                        } else if (isPollen) {
                            priPos[i * 3] += Math.sin(elapsedSec * 0.75 + phase) * driftX * dt;
                            priPos[i * 3 + 1] += (isDark ? 1 : -0.55) * fallSpd * dt;
                            priRot[i] = 0;
                            priTilt[i] = 1.0;
                        } else if (isSnow) {
                            priPos[i * 3] -= (driftX + Math.sin(elapsedSec * 1.15 + phase) * 0.030) * dt;
                            priPos[i * 3 + 1] -= (fallSpd + Math.cos(elapsedSec * 1.40 + phase) * 0.012) * dt;
                            priRot[i] = phase + elapsedSec * spinSpd * 0.45;
                            priTilt[i] = 1.0;
                        } else {
                            // Blossoms, sakura petals & maple leaves: lively curling gusts + 3D tumbling spin!
                            priPos[i * 3] -= (driftX + Math.sin(elapsedSec * 1.25 + phase) * 0.032) * dt;
                            priPos[i * 3 + 1] -= (fallSpd + Math.cos(elapsedSec * 1.65 + phase) * 0.014) * dt;
                            priRot[i] = phase + elapsedSec * spinSpd;
                            priTilt[i] = Math.cos(elapsedSec * Math.abs(spinSpd) * 1.35 + phase);
                        }

                        if (
                            priPos[i * 3 + 1] < -0.54 * curViewH ||
                            priPos[i * 3 + 1] > 0.64 * curViewH ||
                            priPos[i * 3] < -0.56 * curViewW ||
                            priPos[i * 3] > 0.56 * curViewW
                        ) {
                            resetPrimary(i, false);
                        }

                        const nx = priPos[i * 3] / Math.max(0.01, curViewW) + 0.5;
                        const ny = 0.5 - priPos[i * 3 + 1] / Math.max(0.01, curViewH);
                        const copyAtten = computeCopyZoneOpacityFactor(nx, ny);
                        const depthFade = isSnow ? 0.72 + 0.28 * Math.min(1, priPos[i * 3 + 2]) : 1.0;
                        priAlpha[i] = copyAtten * depthFade;
                    }
                    priPosAttr.needsUpdate = true;
                    priRotAttr.needsUpdate = true;
                    priTiltAttr.needsUpdate = true;
                    priAlphaAttr.needsUpdate = true;

                    // 4) Step secondary seasonal overlay (Feb peach blossoms in drizzle / Dec sparse maple leaves in snow)
                    if (activeSecCount > 0) {
                        for (let i = 0; i < activeSecCount; i++) {
                            const phase = secSeed[i * 4];
                            secPos[i * 3] -= (secSeed[i * 4 + 2] * liveWind + Math.sin(elapsedSec * 1.1 + phase) * 0.020) * dt;
                            secPos[i * 3 + 1] -= (secSeed[i * 4 + 1] + Math.cos(elapsedSec * 1.55 + phase) * 0.010) * dt;
                            secRot[i] = phase + elapsedSec * (i % 2 === 0 ? 1.45 : -1.35);
                            secTilt[i] = Math.cos(elapsedSec * 1.9 + phase);
                            if (secPos[i * 3 + 1] < -0.52 * curViewH || secPos[i * 3] < -0.54 * curViewW) {
                                resetSecondary(i, false);
                            }
                            const nx = secPos[i * 3] / Math.max(0.01, curViewW) + 0.5;
                            const ny = 0.5 - secPos[i * 3 + 1] / Math.max(0.01, curViewH);
                            secAlpha[i] = computeCopyZoneOpacityFactor(nx, ny);
                        }
                        secPosAttr.needsUpdate = true;
                        secRotAttr.needsUpdate = true;
                        secTiltAttr.needsUpdate = true;
                        secAlphaAttr.needsUpdate = true;
                    }

                    // 4b) Step floating river leaves & sakura petals flowing downstream physically UNDER L5 wooden bridge!
                    if (activeRiverCount > 0) {
                        const flowBoost = activeSeason.rainIntensity === 'heavy' ? 1.55 : 1.0;
                        const baseRiverSize = useSmall ? 0.072 : 0.062;
                        for (let i = 0; i < activeRiverCount; i++) {
                            const lane = riverSeed[i * 4];
                            const spd = riverSeed[i * 4 + 1] * flowBoost;
                            const rotOff = riverSeed[i * 4 + 2];
                            const sMul = riverSeed[i * 4 + 3];
                            riverProg[i] = (riverProg[i] + spd * dt) % 1;
                            const meander = lane + Math.sin(elapsedSec * 0.8 + rotOff) * 0.14;
                            const sample = computeRiverDriftPoint(riverProg[i], meander);
                            riverPos[i * 3] = (sample.x - 0.5) * curValleyW;
                            riverPos[i * 3 + 1] = (0.5 - sample.y) * curValleyH;
                            riverPos[i * 3 + 2] = curValleyZ + 0.003;
                            riverSize[i] = baseRiverSize * sample.scale * sMul;
                            riverRot[i] = rotOff + elapsedSec * (i % 2 === 0 ? 0.42 : -0.36);
                            riverAlpha[i] = sample.alpha;
                        }
                        riverPosAttr.needsUpdate = true;
                        riverSizeAttr.needsUpdate = true;
                        riverRotAttr.needsUpdate = true;
                        riverAlphaAttr.needsUpdate = true;
                    }

                    // 5) Step sun motes / nocturnal fireflies
                    for (let i = 0; i < activeMoteCount; i++) {
                        const phase = moteSeed[i * 4];
                        const spdY = moteSeed[i * 4 + 1];
                        const sway = moteSeed[i * 4 + 2];
                        if (isDark) {
                            motePos[i * 3] += Math.sin(elapsedSec * 0.8 + phase) * sway * dt;
                            motePos[i * 3 + 1] += spdY * dt;
                            if (motePos[i * 3 + 1] > 0.46 * curViewH) resetMote(i, false);
                        } else {
                            motePos[i * 3] += (sway * 0.35 + Math.sin(elapsedSec * 0.55 + phase) * sway * 0.3) * dt;
                            motePos[i * 3 + 1] -= spdY * 0.5 * dt;
                            if (motePos[i * 3 + 1] < -0.48 * curViewH || motePos[i * 3] > 0.54 * curViewW) {
                                resetMote(i, false);
                            }
                        }
                    }
                    motePosAttr.needsUpdate = true;
                    const baseMoteOp = isDark ? activeSeason.moteOpacityDark : activeSeason.moteOpacityLight;
                    moteMat.opacity = baseMoteOp * (0.84 + 0.16 * Math.sin(elapsedSec * 1.35));

                    // 6) Step summer fluttering butterflies hovering over river & bridge (Light mode)
                    if (activeBfCount > 0) {
                        for (let i = 0; i < activeBfCount; i++) {
                            const ph = bfBase[i * 3 + 2];
                            bfPos[i * 3] = bfBase[i * 3] + Math.sin(elapsedSec * 0.55 + ph) * 0.075 * curViewW;
                            bfPos[i * 3 + 1] =
                                bfBase[i * 3 + 1] +
                                Math.sin(elapsedSec * 1.35 + ph * 1.6) * 0.035 * curViewH +
                                Math.sin(elapsedSec * 6.5 + ph) * 0.004 * curViewH;
                        }
                        bfPosAttr.needsUpdate = true;
                    }

                    // 7) Step distant Mid-Autumn / Tet sky lanterns behind L1 ridge (Dark mode)
                    if (activeLanCount > 0) {
                        for (let i = 0; i < activeLanCount; i++) {
                            const ph = lanSeed[i * 3];
                            lanPos[i * 3] += Math.sin(elapsedSec * 0.35 + ph) * lanSeed[i * 3 + 2] * dt;
                            lanPos[i * 3 + 1] += lanSeed[i * 3 + 1] * dt;
                            if (lanPos[i * 3 + 1] > 0.52 * curViewH) resetLantern(i, false);
                        }
                        lanPosAttr.needsUpdate = true;
                        lanMat.opacity = 0.84 + 0.14 * Math.sin(elapsedSec * 1.7);
                    }

                    renderer.render(scene, camera);
                };

                const syncLoop = () => {
                    if (disposed) return;
                    const shouldRun = inView && !document.hidden;
                    if (shouldRun && !running) {
                        running = true;
                        lastTickMs = performance.now();
                        renderer.setAnimationLoop(tick);
                    } else if (!shouldRun && running) {
                        running = false;
                        renderer.setAnimationLoop(null);
                    }
                };

                const intersectionObserver = new IntersectionObserver(
                    ([entry]) => {
                        inView = entry.isIntersecting;
                        syncLoop();
                    },
                    { threshold: 0.05 },
                );
                intersectionObserver.observe(container);

                const onVisibilityChange = () => syncLoop();
                const onPointerMove = (event: PointerEvent) => {
                    if (!inView || document.hidden) return;
                    pointerNormX = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
                    pointerNormY = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
                    pointerActive = true;
                };
                const onPointerLeave = () => {
                    pointerActive = false;
                };
                const onKeyDown = (event: KeyboardEvent) => {
                    if (!inView || document.hidden) return;
                    if (event.key === 'ArrowLeft') pointerNormX = Math.max(-1, pointerNormX - 0.25);
                    else if (event.key === 'ArrowRight') pointerNormX = Math.min(1, pointerNormX + 0.25);
                    else if (event.key === 'ArrowUp') pointerNormY = Math.max(-1, pointerNormY - 0.25);
                    else if (event.key === 'ArrowDown') pointerNormY = Math.min(1, pointerNormY + 0.25);
                    else return;
                    pointerActive = true;
                };

                document.addEventListener('visibilitychange', onVisibilityChange);
                window.addEventListener('pointermove', onPointerMove, { passive: true });
                document.documentElement.addEventListener('pointerleave', onPointerLeave);
                window.addEventListener('keydown', onKeyDown, { passive: true });
                cleanups.push(() => {
                    intersectionObserver.disconnect();
                    document.removeEventListener('visibilitychange', onVisibilityChange);
                    window.removeEventListener('pointermove', onPointerMove);
                    document.documentElement.removeEventListener('pointerleave', onPointerLeave);
                    window.removeEventListener('keydown', onKeyDown);
                });

                syncLoop();
                setReady(true);
                markHeroReady(() => !disposed && mountedRef.current);
            } catch {
                cleanup();
                if (!disposed) setFailed(true);
            }
        })();

        return () => {
            disposed = true;
            delete document.body.dataset.heroReady;
            cleanup();
        };
    }, [theme, urls, useSmall, reduceMotion]);

    useEffect(() => {
        if (failed && (!imgRef.current || imgRef.current.complete)) {
            markHeroReady(() => mountedRef.current);
        }
    }, [failed]);

    return (
        <div className="absolute inset-0 z-0 overflow-hidden select-none pointer-events-none bg-[var(--bg-primary)]">
            <img
                ref={imgRef}
                src={urls.poster}
                alt={stillAlt}
                fetchPriority="high"
                onLoad={() => {
                    if (failed) markHeroReady(() => mountedRef.current);
                }}
                onError={() => {
                    if (failed) markHeroReady(() => mountedRef.current);
                }}
                className="absolute inset-0 w-full h-full object-cover"
            />
            {!failed && (
                <div
                    ref={hostRef}
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                        opacity: ready ? 1 : 0,
                        transition: reduceMotion ? 'none' : 'opacity 220ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                />
            )}
        </div>
    );
};

export default HeroLayeredParallaxThree;
