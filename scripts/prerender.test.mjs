import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dedupeSeoHead } from './prerender.mjs';
import * as prerender from './prerender.mjs';

test('discovers canonical sitemap routes from sitemap XML', () => {
    assert.equal(typeof prerender.getSitemapRoutes, 'function');
    const xml = '<urlset><url><loc>https://giaiphapsangtao.com/</loc></url><url><loc>https://giaiphapsangtao.com/studio/event-library</loc></url><url><loc>https://giaiphapsangtao.com/services</loc></url></urlset>';
    assert.deepEqual(prerender.getSitemapRoutes(xml), ['/', '/studio/event-library', '/services']);
    assert.throws(() => prerender.getSitemapRoutes('<html>Unavailable</html>'));
    assert.throws(() => prerender.getSitemapRoutes('<loc>https://other.example/services</loc>'));
});

test('dedupeSeoHead keeps the rendered Helmet tags and removes static duplicates', () => {
    const html = '<head><title>Alpha Studio — AI Academy &amp; Training Hub</title><title>Rendered</title><meta name="description" content="fallback"><meta name="description" content="rendered"><meta property="og:title" content="fallback title"><meta property="og:title" content="rendered title"><meta property="og:description" content="rendered description"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="rendered twitter title"><link rel="canonical" href="https://example.test/"><link rel="canonical" href="https://example.test/page"></head>';
    const result = dedupeSeoHead(html);
    assert.equal((result.match(/<title>/g) || []).length, 1);
    assert.match(result, /<title>Rendered<\/title>/);
    assert.equal((result.match(/name="description"/g) || []).length, 1);
    assert.match(result, /content="rendered"/);
    assert.match(result, /property="og:title" content="rendered title"/);
    assert.match(result, /property="og:description" content="rendered description"/);
    assert.match(result, /name="twitter:card" content="summary"/);
    assert.match(result, /name="twitter:title" content="rendered twitter title"/);
    assert.match(result, /href="https:\/\/example\.test\/page"/);
});

test('retired URL rules return 410 while preserving landing video paths', () => {
    const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
    const goneRoutes = config.routes.filter((route) => route.status === 410);
    for (const path of ['/event-creative-city', '/event-creative-city/', '/co-loa-living-spiral', '/studio/interior-design', '/studio/interior-design/project-1', '/studio/ai-skills', '/studio/ai-skills/firecrawl', '/studio/skills', '/studio/skills/firecrawl']) {
        assert.ok(goneRoutes.some((route) => new RegExp(route.src).test(path)), path);
    }
    for (const path of ['/event-creative-city/vid/neon/L0.mp4', '/event-creative-city/vid/living-storyboard/L6.mp4', '/studio/event-library']) {
        assert.ok(!goneRoutes.some((route) => new RegExp(route.src).test(path)), path);
    }
});

test('shouldAbortPrerenderRequest blocks local fetched media and external origins while keeping app and backend API reads', () => {
    assert.equal(typeof prerender.shouldAbortPrerenderRequest, 'function');
    const origin = 'http://localhost:4174';
    const backend = 'https://alpha-studio-backend.fly.dev/api';

    // Aborts fetch()-loaded diorama/fauna WebP textures
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/images/hero-layered/light/diorama/l0-sky.webp`, 'fetch', 'GET', origin, backend), true);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/images/hero-layered/fauna/l-fauna-cat.webp?v=2`, 'fetch', 'GET', origin, backend), true);
    // Aborts external stylesheets, CDNs, analytics, and fonts
    assert.equal(prerender.shouldAbortPrerenderRequest('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans', 'stylesheet', 'GET', origin, backend), true);
    assert.equal(prerender.shouldAbortPrerenderRequest('https://cdn.example.com/script.js', 'script', 'GET', origin, backend), true);
    // Aborts image/font/media resource types and write methods
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/crm-logo.webp`, 'image', 'GET', origin, backend), true);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/font.woff2`, 'font', 'GET', origin, backend), true);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/clip.mp4`, 'media', 'GET', origin, backend), true);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${backend}/analytics/track`, 'fetch', 'POST', origin, backend), true);
    assert.equal(prerender.shouldAbortPrerenderRequest('not-a-url', 'fetch', 'GET', origin, backend), true);
    // Allows local HTML/JS/CSS bundles and backend GET/OPTIONS reads
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/`, 'document', 'GET', origin, backend), false);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/assets/index.js`, 'script', 'GET', origin, backend), false);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${origin}/assets/index.css`, 'stylesheet', 'GET', origin, backend), false);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${backend}/courses`, 'fetch', 'GET', origin, backend), false);
    assert.equal(prerender.shouldAbortPrerenderRequest(`${backend}/courses`, 'other', 'OPTIONS', origin, backend), false);
});
