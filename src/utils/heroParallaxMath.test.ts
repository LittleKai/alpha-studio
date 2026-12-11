import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
    HERO_PARALLAX_CONFIG,
    clampNorm,
    computeCoverPlaneSize,
    computeLayerTransform,
    computeOffAxisCamera,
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
        const viewports: Array<[number, number]> = [
            [2560, 1080],
            [1440, 900],
            [1366, 768],
            [390, 844],
        ];

        for (const [vw, vh] of viewports) {
            const fit = computeCoverPlaneSize(vw, vh, 16 / 9);
            expect(fit.planeW).toBeGreaterThanOrEqual(fit.viewW - 1e-6);
            expect(fit.planeH).toBeGreaterThanOrEqual(fit.viewH - 1e-6);
            expect(fit.planeW / fit.planeH).toBeCloseTo(16 / 9, 5);
        }
    });

    it('keeps scene layer unscaled at z=0 and applies perspective scaling + overscan to foreground layers', () => {
        const fit = computeCoverPlaneSize(1440, 900, 16 / 9);
        const scene = computeLayerTransform(fit.planeW, fit.planeH, 0);
        const mid = computeLayerTransform(fit.planeW, fit.planeH, HERO_PARALLAX_CONFIG.depths.mid);
        const near = computeLayerTransform(fit.planeW, fit.planeH, HERO_PARALLAX_CONFIG.depths.near);

        expect(scene.z).toBe(0);
        expect(scene.scale).toBe(1);
        expect(scene.width).toBeCloseTo(fit.planeW, 6);

        expect(mid.z).toBeGreaterThan(0);
        expect(near.z).toBeGreaterThan(mid.z);
        expect(mid.scale).toBeCloseTo(
            ((HERO_PARALLAX_CONFIG.cameraZ - mid.z) / HERO_PARALLAX_CONFIG.cameraZ) *
                (1 + HERO_PARALLAX_CONFIG.frontOverscan * HERO_PARALLAX_CONFIG.depths.mid),
            6,
        );
    });

    it('locks z=0 world origin to the exact center screen pixel under off-axis lens shift', () => {
        const viewportW = 1440;
        const viewportH = 900;
        const fit = computeCoverPlaneSize(viewportW, viewportH, 16 / 9);

        const shifted = computeOffAxisCamera(fit.viewW, fit.viewH, viewportW, viewportH, 0.75, -0.5);
        expect(shifted.camX / fit.viewW + shifted.viewOffsetX / viewportW).toBeCloseTo(0, 6);
        expect(shifted.camY / fit.viewH - shifted.viewOffsetY / viewportH).toBeCloseTo(0, 6);

        const clamped = computeOffAxisCamera(fit.viewW, fit.viewH, viewportW, viewportH, 9, -9);
        const edge = computeOffAxisCamera(fit.viewW, fit.viewH, viewportW, viewportH, 1, -1);
        expect(clamped).toEqual(edge);
    });

    it('smooths pointer lag safely on zero, normal, and huge dt spikes', () => {
        expect(smoothParallaxStep(0.25, 1.0, 0)).toBe(0.25);
        const step = smoothParallaxStep(0, 1, 0.016);
        expect(step).toBeGreaterThan(0);
        expect(step).toBeLessThan(1);

        const clampedSpike = smoothParallaxStep(0, 1, 10);
        const tenthSec = smoothParallaxStep(0, 1, 0.1);
        expect(clampedSpike).toBeCloseTo(tenthSec, 6);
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

        const nanFit = computeCoverPlaneSize(Number.NaN, Number.NaN);
        expect(Number.isFinite(nanFit.viewW)).toBe(true);
        expect(Number.isFinite(nanFit.viewH)).toBe(true);

        const negDepth = computeLayerTransform(10, 5, -0.5);
        const maxDepth = computeLayerTransform(10, 5, 1.5);
        const nanDepth = computeLayerTransform(10, 5, Number.NaN);
        expect(negDepth.z).toBe(0);
        expect(nanDepth.z).toBe(0);
        expect(maxDepth).toEqual(computeLayerTransform(10, 5, 1));

        expect(smoothParallaxStep(0.4, 1, -0.5)).toBe(0.4);
        expect(smoothParallaxStep(0.4, 1, Number.NaN)).toBe(0.4);
    });

    it('keeps --hero-accent vs --hero-on-accent CTA contrast >= 4.5:1 in index.html for both themes', () => {
        const indexHtml = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../index.html'), 'utf8');
        const darkAccent = indexHtml.match(/:root\s*\{[\s\S]*?--hero-accent:\s*(#[0-9a-fA-F]{6})/);
        const darkOnAccent = indexHtml.match(/:root\s*\{[\s\S]*?--hero-on-accent:\s*(#[0-9a-fA-F]{6})/);
        const lightAccent = indexHtml.match(/html\[data-theme="light"\]\s*\{[\s\S]*?--hero-accent:\s*(#[0-9a-fA-F]{6})/);
        const lightOnAccent = indexHtml.match(/html\[data-theme="light"\]\s*\{[\s\S]*?--hero-on-accent:\s*(#[0-9a-fA-F]{6})/);

        expect(darkAccent?.[1]).toBeTruthy();
        expect(darkOnAccent?.[1]).toBeTruthy();
        expect(lightAccent?.[1]).toBeTruthy();
        expect(lightOnAccent?.[1]).toBeTruthy();

        expect(wcagContrast(darkAccent![1], darkOnAccent![1])).toBeGreaterThanOrEqual(4.5);
        expect(wcagContrast(lightAccent![1], lightOnAccent![1])).toBeGreaterThanOrEqual(4.5);
    });
});
