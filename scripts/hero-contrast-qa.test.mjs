import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateHeroAssetTier } from './hero-contrast-qa.mjs';

const makeDesktopAssets = () => [
    { url: 'http://127.0.0.1:4173/images/hero-layered/light/diorama/l0-sky.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/light/diorama/l1-valley.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/light/diorama/l3-studio.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/fauna/l-fauna-cat.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/fauna/l-fauna-snow-fox.webp', status: 200 },
];

const makeMobileAssets = () => [
    { url: 'http://127.0.0.1:4173/images/hero-layered/dark/diorama/l0-sky-sm.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/dark/diorama/l1-valley-sm.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/dark/diorama/l3-studio-sm.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/fauna/l-fauna-cat.webp', status: 200 },
    { url: 'http://127.0.0.1:4173/images/hero-layered/fauna/l-fauna-owl.webp', status: 200 },
];

test('evaluateHeroAssetTier passes on desktop with 2K diorama + shared /fauna/ sprites and rejects -sm.webp leak', () => {
    assert.equal(evaluateHeroAssetTier(makeDesktopAssets(), 1440), true);
    assert.equal(evaluateHeroAssetTier(makeDesktopAssets(), 768), true);
    assert.equal(
        evaluateHeroAssetTier(
            [
                { url: 'http://127.0.0.1:4173/images/hero-layered/light/diorama/l0-sky-sm.webp', status: 200 },
                ...makeDesktopAssets().slice(1),
            ],
            768,
        ),
        false,
    );
});

test('evaluateHeroAssetTier passes at 767px/390px mobile with -sm.webp diorama + shared /fauna/ sprites and rejects missing -sm.webp diorama', () => {
    assert.equal(evaluateHeroAssetTier(makeMobileAssets(), 390), true);
    assert.equal(evaluateHeroAssetTier(makeMobileAssets(), 767), true);
    assert.equal(
        evaluateHeroAssetTier(
            [
                { url: 'http://127.0.0.1:4173/images/hero-layered/dark/diorama/l0-sky.webp', status: 200 },
                ...makeMobileAssets().slice(1),
            ],
            767,
        ),
        false,
    );
});

test('evaluateHeroAssetTier rejects empty lists, <3 tiered diorama plates, and failed /fauna/ responses, while tolerating ?v= query strings', () => {
    assert.equal(evaluateHeroAssetTier([], 1440), false);
    assert.equal(
        evaluateHeroAssetTier(
            [
                makeDesktopAssets()[0],
                makeDesktopAssets()[1],
                makeDesktopAssets()[3],
                makeDesktopAssets()[4],
            ],
            1440,
        ),
        false,
    );

    const brokenDesktop = makeDesktopAssets().map((a) =>
        a.url.includes('/fauna/l-fauna-cat.webp') ? { ...a, status: 404 } : a,
    );
    const brokenMobile = makeMobileAssets().map((a) =>
        a.url.includes('/fauna/l-fauna-owl.webp') ? { ...a, status: 404 } : a,
    );
    assert.equal(evaluateHeroAssetTier(brokenDesktop, 1440), false);
    assert.equal(evaluateHeroAssetTier(brokenMobile, 390), false);

    const withCacheBust = makeMobileAssets().map((a) => ({ ...a, url: `${a.url}?v=123` }));
    assert.equal(evaluateHeroAssetTier(withCacheBust, 390), true);
});
