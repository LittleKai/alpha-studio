import { describe, expect, it } from 'vitest';
import {
    clampMonth,
    computeCopyZoneOpacityFactor,
    computeRiverDriftPoint,
    getHeroFaunaPlacement,
    getHeroSeasonProfile,
    resolveInitialHeroMonth,
    stepMonth,
    type HeroFaunaKey,
} from './heroSeasonalEffects';

describe('heroSeasonalEffects', () => {
    it('defines valid, visually distinct seasonal profiles for every calendar month 1..12', () => {
        for (let m = 1; m <= 12; m++) {
            const p = getHeroSeasonProfile(m);
            expect(p.month).toBe(m);
            expect(p.primaryCountDesktop).toBeGreaterThan(0);
            expect(p.primaryCountMobile).toBeGreaterThan(0);
            expect(p.primaryCountMobile).toBeLessThanOrEqual(p.primaryCountDesktop);
            expect(p.windStrength).toBeGreaterThan(0);
            expect(p.windGustStrength).toBeGreaterThanOrEqual(0);
            expect(p.windGustStrength).toBeLessThanOrEqual(1);
            expect(p.cloudCover).toBeGreaterThanOrEqual(0);
            expect(p.cloudCover).toBeLessThanOrEqual(1);
            expect(p.studioGlowBoost).toBeGreaterThan(0.5);
            expect(p.atmosphereOpacityLight).toBeGreaterThan(0);
            expect(p.atmosphereOpacityLight).toBeLessThanOrEqual(0.25);
        }
    });

    it('distinguishes light drizzle/showers (Feb/May), heavy monsoon rain (Aug), thick snowfall (Dec) & living river/wind features', () => {
        const feb = getHeroSeasonProfile(2);
        const mar = getHeroSeasonProfile(3);
        const may = getHeroSeasonProfile(5);
        const jun = getHeroSeasonProfile(6);
        const jul = getHeroSeasonProfile(7);
        const aug = getHeroSeasonProfile(8);
        const sep = getHeroSeasonProfile(9);
        const nov = getHeroSeasonProfile(11);
        const dec = getHeroSeasonProfile(12);

        // Light rain (Feb & May) vs Heavy monsoon rain (Aug)
        expect(feb.primaryKind).toBe('rain');
        expect(feb.rainIntensity).toBe('light');
        expect(feb.secondaryKind).toBe('blossom');
        expect(feb.secondaryCountDesktop).toBeGreaterThanOrEqual(18);

        expect(may.primaryKind).toBe('rain');
        expect(may.rainIntensity).toBe('light');
        expect(may.godRayStrengthLight).toBeGreaterThan(0.2);

        expect(aug.primaryKind).toBe('rain');
        expect(aug.rainIntensity).toBe('heavy');
        expect(aug.primaryCountDesktop).toBeGreaterThanOrEqual(200);
        expect(aug.primaryCountDesktop).toBeGreaterThan(feb.primaryCountDesktop * 2);
        expect(aug.rainRippleStrength).toBeGreaterThan(may.rainRippleStrength);
        expect(aug.rainSplashStrength).toBeGreaterThan(0.8);
        expect(aug.cloudCover).toBeGreaterThan(0.9);
        expect(aug.fishJumpIntervalSec).toBe(0);
        expect(aug.birdsEnabledLight).toBe(false);

        // Sakura wind + river petals + jumping Koi
        expect(mar.primaryKind).toBe('sakura');
        expect(mar.primaryCountDesktop).toBeGreaterThanOrEqual(100);
        expect(mar.windGustStrength).toBeGreaterThan(0.8);
        expect(mar.riverDriftKind).toBe('sakura');
        expect(mar.fishJumpIntervalSec).toBeGreaterThan(0);

        // Summer sun, clouds & Koi
        expect(jun.godRayStrengthLight).toBeGreaterThan(0.9);
        expect(jun.butterflyCountLight).toBeGreaterThan(0);
        expect(jun.fishJumpIntervalSec).toBeGreaterThan(0);
        expect(jul.cloudCover).toBeGreaterThan(0.75);

        // Mid-Autumn lanterns + Full Moon, Summer Half Moon, Spring/Winter Crescent Moon, Aug hidden
        expect(getHeroSeasonProfile(3).moonPhaseDark).toBe('crescent');
        expect(jun.moonPhaseDark).toBe('half');
        expect(aug.moonPhaseDark).toBe('none');
        expect(sep.moonPhaseDark).toBe('full');
        expect(dec.moonPhaseDark).toBe('crescent');
        expect(sep.skyLanternCountDark).toBeGreaterThanOrEqual(6);
        expect(sep.moonGlowDark).toBeGreaterThan(0.8);
        expect(nov.windStrength).toBeGreaterThan(1.4);
        expect(nov.windGustStrength).toBeGreaterThan(0.9);
        expect(nov.riverDriftKind).toBe('leaf');
        expect(nov.riverDriftCountDesktop).toBeGreaterThanOrEqual(20);

        // December dense 2-tier snow + overcast winter clouds + 6 late autumn leaves
        expect(dec.primaryKind).toBe('snow');
        expect(dec.icon).toBe('snow');
        expect(dec.primaryCountDesktop).toBeGreaterThanOrEqual(170);
        expect(dec.cloudCover).toBeGreaterThan(0.75);
        expect(dec.secondaryKind).toBe('leaf');
        expect(dec.secondaryCountDesktop).toBe(5);
        expect(dec.smokeOpacityBoost).toBeGreaterThan(1.3);
        expect(dec.studioGlowBoost).toBeGreaterThan(1.2);
        expect(dec.fishJumpIntervalSec).toBe(0);
        expect(dec.birdsEnabledLight).toBe(false);
    });

    it('evaluates smooth river drift spline from waterfall pool under L5 bridge toward foreground pier', () => {
        const start = computeRiverDriftPoint(0);
        const underBridge = computeRiverDriftPoint(0.25);
        const midRiver = computeRiverDriftPoint(0.5);
        const end = computeRiverDriftPoint(1);

        expect(start.alpha).toBe(0);
        expect(end.alpha).toBe(0);
        expect(underBridge.alpha).toBeGreaterThan(0.9);
        expect(midRiver.alpha).toBeGreaterThan(0.9);
        expect(midRiver.scale).toBeGreaterThan(start.scale);
        expect(end.scale).toBeGreaterThan(midRiver.scale);
        expect(midRiver.y).toBeGreaterThan(underBridge.y);
        expect(end.x).toBeGreaterThan(underBridge.x);
    });

    it('wraps month stepping cleanly across year boundaries and clamps invalid values', () => {
        expect(stepMonth(12, 1)).toBe(1);
        expect(stepMonth(1, -1)).toBe(12);
        expect(stepMonth(6, 2)).toBe(8);
        expect(clampMonth(0)).toBe(1);
        expect(clampMonth(15)).toBe(12);
        expect(clampMonth(Number.NaN)).toBe(1);
    });

    it('resolves initial month from valid ?month=1..12 query and falls back safely on invalid input', () => {
        const decDate = new Date(2026, 11, 11);
        expect(resolveInitialHeroMonth('', decDate)).toBe(12);
        expect(resolveInitialHeroMonth('?month=3', decDate)).toBe(3);
        expect(resolveInitialHeroMonth('?foo=1&month=8', decDate)).toBe(8);
        expect(resolveInitialHeroMonth('?month=13', decDate)).toBe(12);
        expect(resolveInitialHeroMonth('?month=abc', decDate)).toBe(12);
        expect(resolveInitialHeroMonth('?month=0', decDate)).toBe(12);
    });

    it('gently softens seasonal particle opacity inside the upper-left copy pocket while keeping weather visible behind text', () => {
        const inner = computeCopyZoneOpacityFactor(0.15, 0.2);
        expect(inner).toBeGreaterThanOrEqual(0.5);
        expect(inner).toBeLessThan(0.65);
        expect(computeCopyZoneOpacityFactor(0.75, 0.65)).toBeCloseTo(1, 5);
    });

    it('configures V5 living ecosystem details cleanly per season without storm or snow clutter', () => {
        for (let m = 1; m <= 12; m++) {
            const p = getHeroSeasonProfile(m);
            expect(p.birdsEnabledLight).toBe(p.birdFlockStyle !== 'none');
            expect(p.eaveLanternsEnabled).toBe(m === 1 || m === 9);
            expect(p.beeCountLight > 0).toBe(m === 3 || m === 4);
            expect(p.dragonflyCountLight > 0).toBe(m >= 5 && m <= 7);
            expect(p.egretEnabledLight).toBe(m >= 4 && m <= 6);
            expect(p.birdFlockStyle === 'geeseV').toBe(m === 10 || m === 11);
        }

        // Underwater swimming carp/goldfish active in mild non-Koi months + Apr, silent in Aug storm & Dec snow
        expect(getHeroSeasonProfile(1).swimmingFishCount).toBe(6);
        expect(getHeroSeasonProfile(2).swimmingFishCount).toBe(5);
        expect(getHeroSeasonProfile(4).swimmingFishCount).toBe(3);
        expect(getHeroSeasonProfile(11).swimmingFishCount).toBe(5);
        expect(getHeroSeasonProfile(8).swimmingFishCount).toBe(0);
        expect(getHeroSeasonProfile(12).swimmingFishCount).toBe(0);
    });

    it('rotates all 18 static watercolor fauna seasonally, hiding the cat in rainy/cold months and capping active fauna <= 6', () => {
        const rainyOrColdMonths = new Set([1, 2, 5, 8, 11, 12]);
        const warmDryMonths = new Set([3, 4, 6, 7, 9, 10]);
        const seen = new Set<string>();

        for (let m = 1; m <= 12; m++) {
            const p = getHeroSeasonProfile(m);
            const activeEntries = Object.entries(p.fauna).filter(([, on]) => on);
            for (const [k] of activeEntries) seen.add(k);
            expect(activeEntries.length).toBeLessThanOrEqual(6);
            if (m === 8) {
                expect(activeEntries.map(([k]) => k)).toEqual(['frog', 'otter']);
            }
            if (m === 12) {
                expect(activeEntries.map(([k]) => k)).toEqual(['snowFox', 'owl', 'tanuki', 'crane', 'snowMonkey']);
            }
            if (rainyOrColdMonths.has(m)) {
                expect(p.fauna.cat).toBe(false);
                expect(p.faunaDark.cat).toBe(false);
            }
            if (warmDryMonths.has(m)) {
                expect(p.fauna.cat).toBe(true);
                expect(p.faunaDark.cat).toBe(true);
            }
            const darkActive = Object.entries(p.faunaDark).filter(([, on]) => on).length;
            expect(darkActive).toBeGreaterThanOrEqual(3);
            expect(darkActive).toBeLessThanOrEqual(6);
            expect(p.faunaDark.shiba && p.faunaDark.snowFox).toBe(false);
        }
        expect(seen.size).toBe(18);
    });

    it('varies fauna positions by month and day/night without overlap or Copy-Pocket intrusion', () => {
        const coordsByFauna = new Map<HeroFaunaKey, Set<string>>();

        for (let m = 1; m <= 12; m++) {
            const p = getHeroSeasonProfile(m);
            for (const theme of ['light', 'dark'] as const) {
                const flags = theme === 'dark' ? p.faunaDark : p.fauna;
                const active = (Object.keys(flags) as HeroFaunaKey[])
                    .filter((fk) => flags[fk])
                    .map((fk) => ({ fk, pos: getHeroFaunaPlacement(fk, m, theme) }));

                for (const { fk, pos } of active) {
                    // Keep upper-left headline/subtitle Copy Pocket clean
                    expect(pos.x < 0.42 && pos.y < 0.46).toBe(false);
                    if (!coordsByFauna.has(fk)) coordsByFauna.set(fk, new Set());
                    coordsByFauna.get(fk)!.add(`${pos.x.toFixed(3)},${pos.y.toFixed(3)}`);
                }

                // Pairwise Euclidean separation >= 0.055 so no active creatures collide
                for (let i = 0; i < active.length; i++) {
                    for (let j = i + 1; j < active.length; j++) {
                        const a = active[i];
                        const b = active[j];
                        const dist = Math.hypot(a.pos.x - b.pos.x, a.pos.y - b.pos.y);
                        expect(dist, `${theme} M${m}: ${a.fk} vs ${b.fk}`).toBeGreaterThanOrEqual(0.055);
                    }
                }
            }
        }

        // Every one of the 18 fauna changes position across its active months/themes
        expect(coordsByFauna.size).toBe(18);
        for (const [fk, coords] of coordsByFauna) {
            expect(coords.size, `${fk} should move dynamically`).toBeGreaterThanOrEqual(2);
        }
    });
});
