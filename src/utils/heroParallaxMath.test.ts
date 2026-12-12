import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
    HERO_MOTION_CONFIG,
    HERO_PARALLAX_CONFIG,
    blendParallaxInput,
    clampNorm,
    computeAmbientDrift,
    computeBoatMotion,
    computeCoverPlaneSize,
    computeLayerTransform,
    computeOffAxisCamera,
    getHeroDioramaUrls,
    smoothParallaxStep,
} from './heroParallaxMath';

function hexLuminance(hex: string): number {
    const clean = hex.replace('#', '');
    const rgb = [0, 2, 4].map((idx) => {
        const s = Number.parseInt(clean.slice(idx, idx + 2), 16) / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function wcagContrast(hexA: string, hexB: string): number {
    const l1 = hexLuminance(hexA);
    const l2 = hexLuminance(hexB);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe('heroParallaxMath', () => {
    it('covers ultrawide, laptop, and portrait viewports while preserving 16:9 aspect ratio', () => {
        const cases: Array<[number, number]> = [
            [2560, 1080],
            [1440, 900],
            [1366, 768],
            [390, 844],
        ];
        for (const [w, h] of cases) {
            const fit = computeCoverPlaneSize(w, h, 16 / 9);
            expect(fit.planeW).toBeGreaterThanOrEqual(fit.viewW - 1e-6);
            expect(fit.planeH).toBeGreaterThanOrEqual(fit.viewH - 1e-6);
            expect(fit.planeW / fit.planeH).toBeCloseTo(16 / 9, 5);
        }
    });

    it('locks valley/trees/architecture at z=0 and applies foreground-only parallax strictly to near planes', () => {
        const d = HERO_PARALLAX_CONFIG.depths;
        // All background, valley, hillside trees & buildings stay unaffected by mouse (depth === 0)
        expect(d.sky).toBe(0);
        expect(d.valley).toBe(0);
        expect(d.cliffPine).toBe(0);
        expect(d.ginkgo).toBe(0);
        expect(d.tallPine).toBe(0);
        expect(d.redMaple).toBe(0);
        expect(d.studio).toBe(0);
        expect(d.leftMaple).toBe(0);
        expect(d.leftPine).toBe(0);
        expect(d.bridge).toBe(0);
        expect(d.boatShed).toBe(0);

        // Foreground-only layers increase monotonically toward the viewer
        const fgOrdered = [d.pier, d.boat, d.reeds, d.canopy, d.desk];
        expect(fgOrdered[0]).toBeGreaterThan(0);
        for (let i = 1; i < fgOrdered.length; i++) {
            expect(fgOrdered[i]).toBeGreaterThan(fgOrdered[i - 1]);
        }

        const fit = computeCoverPlaneSize(1440, 900, 16 / 9);
        const sky = computeLayerTransform(fit.planeW, fit.planeH, d.sky);
        const desk = computeLayerTransform(fit.planeW, fit.planeH, d.desk);

        expect(sky.z).toBe(0);
        expect(sky.width).toBeCloseTo(fit.planeW, 6);
        expect(sky.height).toBeCloseTo(fit.planeH, 6);
        expect(desk.z).toBeGreaterThan(0);
        expect(desk.z).toBeLessThan(HERO_PARALLAX_CONFIG.cameraZ * 0.5);
        expect(HERO_MOTION_CONFIG.baseCoverScale).toBe(1);

        // Overscan half-margin in planeW units on foreground layers must exceed max off-axis corner shift
        for (const fgDepth of [d.canopy, d.desk]) {
            const layer = computeLayerTransform(fit.planeW, fit.planeH, fgDepth);
            const perspectiveScale = (HERO_PARALLAX_CONFIG.cameraZ - layer.z) / HERO_PARALLAX_CONFIG.cameraZ;
            const overscanHalfMargin = (layer.scale * HERO_MOTION_CONFIG.baseCoverScale - perspectiveScale) * 0.5;
            const maxLayerShift = HERO_PARALLAX_CONFIG.maxShiftNorm * HERO_PARALLAX_CONFIG.frontDepthRatio * fgDepth;
            expect(overscanHalfMargin).toBeGreaterThan(maxLayerShift);
        }
    });

    it('locks z=0 world origin to the exact center screen pixel under off-axis lens shift', () => {
        const vpW = 1440;
        const vpH = 900;
        const fit = computeCoverPlaneSize(vpW, vpH, 16 / 9);
        const cam = computeOffAxisCamera(fit.viewW, fit.viewH, vpW, vpH, 0.75, -0.5);

        const left = -fit.viewW / 2 + (cam.viewOffsetX / vpW) * fit.viewW;
        const right = left + fit.viewW;
        const top = fit.viewH / 2 - (cam.viewOffsetY / vpH) * fit.viewH;
        const bottom = top - fit.viewH;

        const worldCenterInCamX = -cam.camX;
        const worldCenterInCamY = -cam.camY;
        const ndcX = (2 * worldCenterInCamX - (right + left)) / (right - left);
        const ndcY = (2 * worldCenterInCamY - (top + bottom)) / (top - bottom);

        expect(ndcX).toBeCloseTo(0, 6);
        expect(ndcY).toBeCloseTo(0, 6);
    });

    it('smooths pointer lag safely on zero, normal, and huge dt spikes', () => {
        expect(smoothParallaxStep(0.2, 1, 0)).toBe(0.2);
        const step = smoothParallaxStep(0, 1, 1 / 60);
        expect(step).toBeGreaterThan(0);
        expect(step).toBeLessThan(0.25);

        const hugeDtStep = smoothParallaxStep(0, 1, 30);
        const cappedStep = smoothParallaxStep(0, 1, 0.1);
        expect(hugeDtStep).toBeCloseTo(cappedStep, 6);
    });

    it('guards non-finite and out-of-range inputs safely', () => {
        expect(clampNorm(Number.NaN)).toBe(0);
        expect(clampNorm(Number.POSITIVE_INFINITY)).toBe(0);
        expect(clampNorm(-2.5)).toBe(-1);
        expect(clampNorm(2.5)).toBe(1);

        const zeroFit = computeCoverPlaneSize(0, 0, Number.NaN);
        expect(Number.isFinite(zeroFit.planeW)).toBe(true);
        expect(Number.isFinite(zeroFit.planeH)).toBe(true);
        expect(zeroFit.planeW / zeroFit.planeH).toBeCloseTo(16 / 9, 5);

        const negDepth = computeLayerTransform(10, 5, -0.5);
        const maxDepth = computeLayerTransform(10, 5, 1.5);
        expect(negDepth.z).toBe(0);
        expect(maxDepth).toEqual(computeLayerTransform(10, 5, 1));
    });

    it('keeps --hero-accent vs --hero-on-accent CTA contrast >= 4.5:1 in index.html for both themes', () => {
        const indexHtml = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');
        const darkAccent = indexHtml.match(/:root\s*\{[^}]*?--hero-accent:\s*(#[0-9a-fA-F]{6})/);
        const darkOnAccent = indexHtml.match(/:root\s*\{[^}]*?--hero-on-accent:\s*(#[0-9a-fA-F]{6})/);
        const lightAccent = indexHtml.match(/html\[data-theme="light"\]\s*\{[^}]*?--hero-accent:\s*(#[0-9a-fA-F]{6})/);
        const lightOnAccent = indexHtml.match(/html\[data-theme="light"\]\s*\{[^}]*?--hero-on-accent:\s*(#[0-9a-fA-F]{6})/);

        expect(darkAccent?.[1]).toBeTruthy();
        expect(darkOnAccent?.[1]).toBeTruthy();
        expect(lightAccent?.[1]).toBeTruthy();
        expect(lightOnAccent?.[1]).toBeTruthy();

        expect(wcagContrast(darkAccent![1], darkOnAccent![1])).toBeGreaterThanOrEqual(4.5);
        expect(wcagContrast(lightAccent![1], lightOnAccent![1])).toBeGreaterThanOrEqual(4.5);
    });

    it('resolves all 20 Living Diorama V3 (17-layer + fallback poster) asset URLs across themes and -sm mobile tier', () => {
        const lightUrls = getHeroDioramaUrls('light', false);
        expect(lightUrls.cliffPine).toBe('/images/hero-layered/light/diorama/l1b-cliffpine.webp');
        expect(lightUrls.ginkgo).toBe('/images/hero-layered/light/diorama/l1c-ginkgo.webp');
        expect(lightUrls.tallPine).toBe('/images/hero-layered/light/diorama/l1d-tallpine.webp');
        expect(lightUrls.studio).toBe('/images/hero-layered/light/diorama/l3-studio.webp');
        expect(lightUrls.bridge).toBe('/images/hero-layered/light/diorama/l5-bridge.webp');
        expect(lightUrls.poster).toBe('/images/hero-layered/light/diorama/l0-poster.webp');

        const darkSm = getHeroDioramaUrls('dark', true);
        expect(darkSm.cliffPine).toBe('/images/hero-layered/dark/diorama/l1b-cliffpine-sm.webp');
        expect(darkSm.ginkgo).toBe('/images/hero-layered/dark/diorama/l1c-ginkgo-sm.webp');
        expect(darkSm.tallPine).toBe('/images/hero-layered/dark/diorama/l1d-tallpine-sm.webp');
        expect(darkSm.poster).toBe('/images/hero-layered/dark/diorama/l0-poster-sm.webp');
        expect(lightUrls.fauna.cat).toBe('/images/hero-layered/fauna/l-fauna-cat.webp');
        expect(lightUrls.fauna.frog).toBe('/images/hero-layered/fauna/l-fauna-frog.webp');
        expect(lightUrls.fauna.redFox).toBe('/images/hero-layered/fauna/l-fauna-red-fox.webp');
        expect(darkSm.fauna.heron).toBe('/images/hero-layered/fauna/l-fauna-heron.webp');
        expect(darkSm.fauna.snowFox).toBe('/images/hero-layered/fauna/l-fauna-snow-fox.webp');
        expect(darkSm.fauna.owl).toBe('/images/hero-layered/fauna/l-fauna-owl.webp');
        expect(lightUrls.fauna.mandarinDuck).toBe('/images/hero-layered/fauna/l-fauna-mandarin-duck.webp');
        expect(lightUrls.fauna.kingfisher).toBe('/images/hero-layered/fauna/l-fauna-kingfisher.webp');
        expect(lightUrls.fauna.tanuki).toBe('/images/hero-layered/fauna/l-fauna-tanuki.webp');
        expect(darkSm.fauna.crane).toBe('/images/hero-layered/fauna/l-fauna-crane.webp');
        expect(darkSm.fauna.snowMonkey).toBe('/images/hero-layered/fauna/l-fauna-snow-monkey.webp');
        expect(darkSm.fauna.otter).toBe('/images/hero-layered/fauna/l-fauna-otter.webp');
    });

    it('keeps idle camera rock-steady at origin and bounds pointer blend and gentle boat wave motion', () => {
        expect(computeAmbientDrift(0)).toEqual({ x: 0, y: 0 });
        expect(computeAmbientDrift(12.34)).toEqual({ x: 0, y: 0 });

        const idleBlend = blendParallaxInput(0, 0, 0.9, -0.7, 0);
        expect(idleBlend).toEqual({ x: 0, y: 0 });

        const activeBlend = blendParallaxInput(0, 0, 0.9, -0.7, 1);
        expect(activeBlend.x).toBeCloseTo(0.9 * HERO_MOTION_CONFIG.pointerWeightMax, 5);
        expect(activeBlend.y).toBeCloseTo(-0.7 * HERO_MOTION_CONFIG.pointerWeightMax, 5);

        const boat = computeBoatMotion(2.5);
        expect(Math.abs(boat.offsetY)).toBeLessThan(0.005);
        expect(Math.abs(boat.rotationZ)).toBeLessThan(0.012);
        expect(computeBoatMotion(Number.NaN)).toEqual({ offsetX: 0, offsetY: 0, rotationZ: 0 });
    });
});
