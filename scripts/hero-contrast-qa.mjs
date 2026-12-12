#!/usr/bin/env node
/**
 * Hero 5-Gate WCAG Pixel-Contrast & Reduced-Motion QA Runner.
 * Captures live Chromium renders via Puppeteer across desktop & mobile viewports
 * on both Light and Dark themes, then calls py312 pixel analyzer.
 */
import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';

function findBrowserExecutable() {
    const candidates = [
        process.env.PUPPETEER_EXECUTABLE_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ].filter(Boolean);
    return candidates.find((p) => existsSync(p));
}

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const WORKSPACE_ROOT = path.resolve(REPO_ROOT, '..');
const QA_DIR = path.join(WORKSPACE_ROOT, '_tmp', 'hero-qa');
const PYTHON_EXE =
    process.env.HERO_QA_PYTHON ||
    process.env.PYTHON_EXE ||
    'D:\\Dev\\conda-envs\\py312\\python.exe';
const ALLOWED_CORS_HOSTS = new Set(['alpha-studio-backend.fly.dev']);

function isAllowedExternalHost(rawUrl) {
    try {
        return ALLOWED_CORS_HOSTS.has(new URL(rawUrl).hostname);
    } catch {
        return false;
    }
}

function parseNonNegativeMs(raw, flagName) {
    if (typeof raw !== 'string' || !/^\d+(?:\.\d+)?$/.test(raw.trim())) {
        throw new Error(`Invalid ${flagName} value "${raw}"; expected non-negative finite milliseconds`);
    }
    const num = Number(raw.trim());
    if (!Number.isFinite(num) || num < 0) {
        throw new Error(`Invalid ${flagName} value "${raw}"; expected non-negative finite milliseconds`);
    }
    return num;
}

function parseArgs(argv) {
    let url = 'http://127.0.0.1:4173/';
    let settleMs = 2300;
    let help = false;
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') {
            help = true;
            continue;
        }
        const eqIdx = arg.indexOf('=');
        const flag = eqIdx === -1 ? arg : arg.slice(0, eqIdx);
        const inlineVal = eqIdx === -1 ? undefined : arg.slice(eqIdx + 1);
        const take = () => {
            if (inlineVal !== undefined) return inlineVal;
            const nextTok = argv[i + 1];
            if (i + 1 >= argv.length || /^--[a-z]/i.test(nextTok) || nextTok === '-h') throw new Error(`Missing value for ${flag}`);
            return argv[++i];
        };
        if (flag === '--url') url = take();
        else if (flag === '--settle-ms') settleMs = parseNonNegativeMs(take(), '--settle-ms');
        else throw new Error(`Unknown argument: ${arg}`);
    }
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error(`Invalid --url protocol "${parsed.protocol}"; expected http: or https:`);
    }
    return { url: parsed.toString(), settleMs, help };
}

const PY_ANALYZER = `
import json, sys, numpy as np
from PIL import Image

def srgb_to_lum(arr_u8):
    c = arr_u8.astype(np.float64) / 255.0
    lin = np.where(c <= 0.03928, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]

def contrast(l1, l2):
    hi = np.maximum(l1, l2)
    lo = np.minimum(l1, l2)
    return (hi + 0.05) / (lo + 0.05)

spec = json.loads(sys.stdin.read())
bg_img = np.asarray(Image.open(spec["bgPath"]).convert("RGB"))
fg_img = np.asarray(Image.open(spec["fgPath"]).convert("RGB"))
h, w = bg_img.shape[:2]

results = []
all_passed = True

for box in spec["boxes"]:
    x0 = max(0, int(round(box["x"])))
    y0 = max(0, int(round(box["y"])))
    x1 = min(w, int(round(box["x"] + box["width"])))
    y1 = min(h, int(round(box["y"] + box["height"])))
    if x1 <= x0 or y1 <= y0:
        results.append({"name": box["name"], "passed": False, "error": "empty bounding box"})
        all_passed = False
        continue

    req = float(box["req"])
    fg_rgb = np.array(box["fgRgb"], dtype=np.float64)
    fg_lum = float(srgb_to_lum(np.array([[fg_rgb]]))[0, 0])

    if box["mode"] == "backdrop":
        patch = bg_img[y0:y1, x0:x1]
    else:
        # For pill CTA, measure contrast against button background pixels inside box
        # using bg_img patch? Wait - button hides when [data-hero-copy] is hidden, so sample fg_img
        # excluding text ink by taking most frequent/brightest-distance pixels or corner fill!
        patch = fg_img[y0:y1, x0:x1]
        # Mask out pixels close to fg_rgb so we evaluate text against button surface fill
        diff = np.linalg.norm(patch.astype(np.float64) - fg_rgb[None, None, :], axis=-1)
        bg_fill_mask = diff > 25.0
        fill_rgb = np.median(patch[bg_fill_mask], axis=0) if np.any(bg_fill_mask) else np.array(box["ctaBgRgb"], dtype=np.float64)
        patch = np.broadcast_to(fill_rgb.astype(np.uint8), patch.shape)

    bg_lum = srgb_to_lum(patch)
    ratios = contrast(fg_lum, bg_lum)
    flat = ratios.reshape(-1)

    med_ratio = float(np.median(flat))
    worst_p15 = float(np.percentile(flat, 15))
    bg_std = float(np.std(bg_lum))

    bh, bw = ratios.shape
    cell_meds = []
    for r_i in range(2):
        for c_i in range(3):
            ry0, ry1 = (bh * r_i) // 2, (bh * (r_i + 1)) // 2
            cx0, cx1 = (bw * c_i) // 3, (bw * (c_i + 1)) // 3
            cell = ratios[ry0:max(ry0 + 1, ry1), cx0:max(cx0 + 1, cx1)]
            cell_meds.append(float(np.median(cell)))
    worst_cell_med = min(cell_meds)

    bot_start = int(bh * 0.70)
    last_line_p20 = float(np.percentile(ratios[bot_start:max(bot_start + 1, bh), :], 20))

    min_sub = 0.85 * req
    passed = (
        med_ratio >= req
        and worst_p15 >= min_sub
        and worst_cell_med >= min_sub
        and last_line_p20 >= min_sub
        and (box["mode"] != "backdrop" or bg_std <= 0.20)
    )
    if not passed:
        all_passed = False

    results.append({
        "name": box["name"],
        "req": req,
        "medRatio": round(med_ratio, 2),
        "worstP15": round(worst_p15, 2),
        "worstCellMed": round(worst_cell_med, 2),
        "lastLineP20": round(last_line_p20, 2),
        "bgStd": round(bg_std, 4),
        "passed": passed,
    })

print(json.dumps({"passed": all_passed, "results": results}))
`;

async function analyzeContrast(spec) {
    const proc = execFileAsync(PYTHON_EXE, ['-c', PY_ANALYZER], { maxBuffer: 2 * 1024 * 1024 });
    proc.child.stdin.on('error', () => {});
    proc.child.stdin.write(JSON.stringify(spec));
    proc.child.stdin.end();
    const { stdout } = await proc;
    return JSON.parse(stdout.trim());
}

async function runCase(browser, url, theme, width, height) {
    const page = await browser.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const unexpectedFailedRequests = [];
    let ignoredCorsFailures = 0;
    const heroAssetUrls = [];

    page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));
    page.on('requestfailed', (req) => {
        const reqUrl = req.url();
        if (isAllowedExternalHost(reqUrl)) {
            ignoredCorsFailures += 1;
        } else {
            unexpectedFailedRequests.push(`${reqUrl}: ${req.failure()?.errorText || 'failed'}`);
        }
    });
    page.on('response', (res) => {
        const resUrl = res.url();
        if (resUrl.includes('/images/hero-layered/')) {
            heroAssetUrls.push({ url: resUrl, status: res.status() });
        }
    });

    try {
        await page.evaluateOnNewDocument((t) => {
            try {
                localStorage.setItem('theme', t);
            } catch {
                // ignore
            }
        }, theme);

        await page.setViewport({ width, height, deviceScaleFactor: 1 });
        await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
        await page.waitForFunction(() => document.body.dataset.heroReady === '1', { timeout: 25000 });
        await page.evaluate(() => document.fonts?.ready);
        await page.waitForFunction(
            () => {
                const c = document.querySelector('[data-hero-section] canvas');
                return !c || !c.parentElement || getComputedStyle(c.parentElement).opacity === '1';
            },
            { timeout: 3000 },
        ).catch(() => {});
        await new Promise((r) => setTimeout(r, 200));

        const layout = await page.evaluate(() => {
            const resolveRgb = (colorStr) => {
                const c = document.createElement('canvas');
                c.width = 1;
                c.height = 1;
                const ctx = c.getContext('2d');
                if (!ctx) return [0, 0, 0];
                ctx.fillStyle = '#000000';
                ctx.fillStyle = colorStr;
                ctx.fillRect(0, 0, 1, 1);
                const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
                return [r, g, b];
            };

            const heroImgs = [...document.querySelectorAll('[data-hero-section] img')];
            const brokenHeroImgs = heroImgs
                .filter((im) => !im.complete || im.naturalWidth === 0)
                .map((im) => im.src);
            const canvas = document.querySelector('[data-hero-section] canvas');
            const canvasRect = canvas ? canvas.getBoundingClientRect() : null;
            const canvasOpacity = canvas?.parentElement ? getComputedStyle(canvas.parentElement).opacity : null;
            const canvasActive = Boolean(
                canvas &&
                canvas.width > 0 &&
                canvas.height > 0 &&
                canvasRect &&
                canvasRect.width > 0 &&
                canvasRect.height > 0 &&
                canvasOpacity === '1',
            );
            const overflowX = document.documentElement.scrollWidth > window.innerWidth;

            const headingMain = document.querySelector('[data-hero-heading-main]') || document.querySelector('[data-hero-heading]');
            const headingAccent = document.querySelector('[data-hero-heading-accent]');
            const subtitle = document.querySelector('[data-hero-subtitle]');
            const cta = document.querySelector('[data-hero-cta]');

            const boxOf = (el, name, req, mode, colorEl = el) => {
                if (!el) return null;
                const rect = el.getBoundingClientRect();
                const cs = getComputedStyle(colorEl);
                return {
                    name,
                    req,
                    mode,
                    x: rect.left,
                    y: rect.top,
                    width: rect.width,
                    height: rect.height,
                    bottom: rect.bottom,
                    fgRgb: resolveRgb(cs.color),
                    ctaBgRgb: resolveRgb(getComputedStyle(el).backgroundColor),
                };
            };

            const boxes = [
                boxOf(headingMain, 'heading_line1', 3.0, 'backdrop', headingMain),
                headingAccent ? boxOf(headingAccent, 'heading_accent', 3.0, 'backdrop', headingAccent) : null,
                boxOf(subtitle, 'subtitle', 4.5, 'backdrop', subtitle),
                boxOf(cta, 'cta', 4.5, 'pill', cta),
            ].filter(Boolean);

            return {
                brokenHeroImgs,
                canvasActive,
                overflowX,
                scrollWidth: document.documentElement.scrollWidth,
                innerWidth: window.innerWidth,
                innerHeight: window.innerHeight,
                ctaBottom: cta ? cta.getBoundingClientRect().bottom : null,
                boxes,
            };
        });

        const fgPath = path.join(QA_DIR, `hero_${theme}_${width}x${height}.png`);
        const bgPath = path.join(QA_DIR, `_bg_${theme}_${width}x${height}.png`);

        await page.screenshot({ path: fgPath });
        await page.evaluate(() => {
            const copy = document.querySelector('[data-hero-copy]');
            if (copy) copy.style.visibility = 'hidden';
        });
        await page.screenshot({ path: bgPath });
        await page.evaluate(() => {
            const copy = document.querySelector('[data-hero-copy]');
            if (copy) copy.style.visibility = '';
        });

        const contrastReport = await analyzeContrast({ bgPath, fgPath, boxes: layout.boxes });

        const isExpectedExternalCorsConsole = (msg) => {
            if (msg.includes('alpha-studio-backend.fly.dev')) return true;
            if (ignoredCorsFailures > 0 && (msg.includes('Failed to load resource: net::ERR_FAILED') || msg.includes('TypeError: Failed to fetch'))) {
                return unexpectedFailedRequests.length === 0;
            }
            return false;
        };
        const unexpectedConsoleErrors = consoleErrors.filter((msg) => !isExpectedExternalCorsConsole(msg));
        const corsBlockedCount = consoleErrors.length - unexpectedConsoleErrors.length;

        const okAssets = heroAssetUrls.filter((a) => a.status >= 200 && a.status < 400);
        const tierOk = evaluateHeroAssetTier(heroAssetUrls, width);

        const desktopClipFail = width >= 1024 && layout.ctaBottom !== null && layout.ctaBottom > layout.innerHeight - 12;
        const passed =
            unexpectedConsoleErrors.length === 0 &&
            unexpectedFailedRequests.length === 0 &&
            pageErrors.length === 0 &&
            layout.brokenHeroImgs.length === 0 &&
            layout.canvasActive &&
            tierOk &&
            !layout.overflowX &&
            !desktopClipFail &&
            contrastReport.passed;

        return {
            case: `${theme}_${width}x${height}`,
            passed,
            unexpectedConsoleErrors,
            unexpectedFailedRequests,
            corsBlockedCount,
            pageErrors,
            brokenHeroImgs: layout.brokenHeroImgs,
            canvasActive: layout.canvasActive,
            tierOk,
            heroAssetUrls: okAssets.map((a) => new URL(a.url).pathname),
            overflowX: layout.overflowX,
            ctaBottom: layout.ctaBottom ? Math.round(layout.ctaBottom) : null,
            innerHeight: layout.innerHeight,
            desktopClipFail,
            contrast: contrastReport.results,
        };
    } finally {
        await page.close();
    }
}

async function runReducedMotionCheck(browser, url, theme, settleMs) {
    const page = await browser.newPage();
    try {
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        await page.evaluateOnNewDocument((t) => {
            try {
                localStorage.setItem('theme', t);
            } catch {
                // ignore
            }
        }, theme);
        await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
        await page.goto(url, { waitUntil: 'networkidle0', timeout: 45000 });
        await page.waitForFunction(() => document.body.dataset.heroReady === '1', { timeout: 25000 });
        await page.evaluate(() => document.fonts?.ready);
        // Allow idle-loaded Layout FloatingChat (timeout=2000ms) to settle before static motion check.
        await new Promise((r) => setTimeout(r, settleMs));

        const canvasActive = await page.evaluate(() => {
            const canvas = document.querySelector('[data-hero-section] canvas');
            const rect = canvas ? canvas.getBoundingClientRect() : null;
            const opacity = canvas?.parentElement ? getComputedStyle(canvas.parentElement).opacity : null;
            return Boolean(
                canvas &&
                canvas.width > 0 &&
                canvas.height > 0 &&
                rect &&
                rect.width > 0 &&
                rect.height > 0 &&
                opacity === '1',
            );
        });

        const heroEl = await page.$('[data-hero-section]');
        if (!heroEl) throw new Error('Missing [data-hero-section] for reduced-motion check');

        await page.mouse.move(320, 220);
        const frame1 = await heroEl.screenshot();
        await new Promise((r) => setTimeout(r, 1200));
        await page.mouse.move(1100, 620);
        await new Promise((r) => setTimeout(r, 150));
        const frame2 = await heroEl.screenshot();

        const hash1 = crypto.createHash('sha256').update(frame1).digest('hex');
        const hash2 = crypto.createHash('sha256').update(frame2).digest('hex');
        return {
            case: `reduced_motion_${theme}_1440x900`,
            passed: canvasActive && hash1 === hash2,
            canvasActive,
            hash1,
            hash2,
        };
    } finally {
        await page.close();
    }
}

async function main() {
    const { url, settleMs, help } = parseArgs(process.argv.slice(2));
    if (help) {
        console.log('Usage: node hero-contrast-qa.mjs [--url <http-url>] [--settle-ms <ms>] [-h|--help]');
        process.exit(0);
    }
    await mkdir(QA_DIR, { recursive: true });

    const executablePath = findBrowserExecutable();
    const browser = await puppeteer.launch({
        headless: true,
        ...(executablePath ? { executablePath } : {}),
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--use-gl=angle', '--use-angle=swiftshader'],
    });

    try {
        const cases = [];
        for (const theme of ['light', 'dark']) {
            for (const [w, h] of [
                [1440, 900],
                [1366, 768],
                [390, 844],
            ]) {
                cases.push(await runCase(browser, url, theme, w, h));
            }
        }

        const reduced = [];
        for (const theme of ['light', 'dark']) {
            reduced.push(await runReducedMotionCheck(browser, url, theme, settleMs));
        }

        const allPassed = cases.every((c) => c.passed) && reduced.every((r) => r.passed);
        const report = { passed: allPassed, cases, reduced };
        await writeFile(path.join(QA_DIR, 'qa_report.json'), JSON.stringify(report, null, 2), 'utf8');
        console.log(JSON.stringify(report, null, 2));
        process.exit(allPassed ? 0 : 1);
    } finally {
        await browser.close();
    }
}

function toPathname(rawUrl) {
    try {
        return new URL(rawUrl, 'http://localhost').pathname;
    } catch {
        return String(rawUrl || '');
    }
}

export function evaluateHeroAssetTier(heroAssetUrls, width) {
    if (!Array.isArray(heroAssetUrls) || heroAssetUrls.length === 0) return false;
    const expectedTierSuffix = width >= 768 ? '.webp' : '-sm.webp';
    const okAssets = heroAssetUrls.filter((a) => a && a.status >= 200 && a.status < 400);
    if (okAssets.length !== heroAssetUrls.length) return false;

    const tieredPaths = okAssets
        .map((a) => toPathname(a.url))
        .filter((p) => !p.includes('/images/hero-layered/fauna/'));
    return (
        tieredPaths.length >= 3 &&
        tieredPaths.every((p) => (width >= 768 ? !p.endsWith('-sm.webp') : p.endsWith(expectedTierSuffix)))
    );
}

const samePath = (a, b) =>
    process.platform === 'win32'
        ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()
        : path.resolve(a) === path.resolve(b);

const isDirectRun = Boolean(process.argv[1]) && samePath(process.argv[1], fileURLToPath(import.meta.url));

if (isDirectRun) {
    main().catch((err) => {
        console.error(err);
        process.exit(2);
    });
}
