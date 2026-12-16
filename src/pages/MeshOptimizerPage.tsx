import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../i18n/context';
import {
    FALLBACK_MESH_OPTIMIZER_RELEASE,
    fetchLatestMeshOptimizerRelease,
    formatFileSize,
    type MeshOptimizerReleaseInfo,
} from '../services/meshOptimizerReleaseService';
import { trackToolDownload } from '../services/toolDownloadService';
import StudioBackButton from '../components/studio/StudioBackButton';
import SEOHead from '../components/ui/SEOHead';
import { buildBreadcrumbJsonLd } from '../utils/seoMeta';

const formatReleaseDate = (value: string, locale: string): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(locale);
};

interface FeatureCardProps {
    title: string;
    description: string;
    tone: string;
    titleColor?: string;
    icon: React.ReactNode;
}

const FeatureCard: React.FC<FeatureCardProps> = ({ title, description, tone, titleColor, icon }) => (
    <div className="glass-card rounded-2xl p-5 relative overflow-hidden group hover:-translate-y-1 transition-all duration-300">
        <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${tone}`}>
            {icon}
        </div>
        <h3 className={`text-base font-black ${titleColor || 'text-[var(--text-primary)]'}`}>{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
    </div>
);

const SHOTS = [
    {
        src: '/images/mesh-optimizer/mesh-optimizer-preview-1.webp',
        captionKey: 'studio.hub.cards.meshOptimizer.page.shot1',
    },
    {
        src: '/images/mesh-optimizer/mesh-optimizer-preview-2.webp',
        captionKey: 'studio.hub.cards.meshOptimizer.page.shot2',
    },
    {
        src: '/images/mesh-optimizer/mesh-optimizer-preview-3.webp',
        captionKey: 'studio.hub.cards.meshOptimizer.page.shot3',
    },
    {
        src: '/images/mesh-optimizer/mesh-optimizer-preview-4.webp',
        captionKey: 'studio.hub.cards.meshOptimizer.page.shot4',
    },
];

const MeshOptimizerPage: React.FC = () => {
    const { t, language } = useTranslation();
    const [release, setRelease] = useState<MeshOptimizerReleaseInfo>(FALLBACK_MESH_OPTIMIZER_RELEASE);
    const [releaseLoading, setReleaseLoading] = useState(true);
    const [releaseFallback, setReleaseFallback] = useState(false);
    const [slide, setSlide] = useState(0);
    const [showZoomModal, setShowZoomModal] = useState(false);
    const [showComparisonModal, setShowComparisonModal] = useState(false);
    const [isMacVisitor, setIsMacVisitor] = useState(false);

    useEffect(() => {
        if (typeof navigator !== 'undefined') {
            const ua = navigator.platform || navigator.userAgent || '';
            setIsMacVisitor(/mac/i.test(ua) && (navigator.maxTouchPoints ?? 0) < 2);
        }
    }, []);

    const goPrev = useCallback(() => setSlide((i) => (i - 1 + SHOTS.length) % SHOTS.length), []);
    const goNext = useCallback(() => setSlide((i) => (i + 1) % SHOTS.length), []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'ArrowLeft') goPrev();
            if (e.key === 'ArrowRight') goNext();
            if (e.key === 'Escape') {
                setShowZoomModal(false);
                setShowComparisonModal(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [goPrev, goNext]);

    const loadRelease = useCallback(async () => {
        try {
            setReleaseLoading(true);
            const result = await fetchLatestMeshOptimizerRelease();
            setRelease(result.release);
            setReleaseFallback(result.isFallback);
        } catch {
            setRelease(FALLBACK_MESH_OPTIMIZER_RELEASE);
            setReleaseFallback(true);
        } finally {
            setReleaseLoading(false);
        }
    }, []);

    useEffect(() => {
        loadRelease();
    }, [loadRelease]);

    const publishedDate = formatReleaseDate(release.publishedAt, language === 'vi' ? 'vi-VN' : 'en-US');
    const primaryWinUrl = release.windowsInstallerUrl || release.windowsZipUrl;
    const primaryWinSize = release.windowsInstallerUrl ? release.installerSize : release.windowsSize;
    const primarySizeLabel = formatFileSize(
        isMacVisitor && release.macosSize ? release.macosSize : primaryWinSize,
    );
    const macSizeLabel = formatFileSize(release.macosSize);
    const macCliSizeLabel = formatFileSize(release.macosCliSize);
    const winSizeLabel = formatFileSize(release.windowsSize);
    const installerSizeLabel = formatFileSize(release.installerSize);
    const markBridgeOptedIn = useCallback(() => {
        try {
            // Preserve explicit user opt-out ('0') and never overwrite alpha_opt_bridge_auto_v1
            if (window.localStorage.getItem('alpha_opt_bridge_opted_in_v1') === null) {
                window.localStorage.setItem('alpha_opt_bridge_opted_in_v1', '1');
            }
        } catch {
            // Ignore restricted storage contexts
        }
    }, []);
    const releaseMeta = [
        t('studio.hub.cards.meshOptimizer.page.releaseVersion').replace('{{version}}', release.version),
        publishedDate ? t('studio.hub.cards.meshOptimizer.page.releaseDate').replace('{{date}}', publishedDate) : '',
        primarySizeLabel || '',
    ].filter(Boolean).join(' · ');

    const preferMac = Boolean(isMacVisitor && release.macosDmgUrl);
    const baseGridBtnClass = 'inline-flex w-full min-h-[52px] items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2';
    const windowsBtnClass = `${baseGridBtnClass} justify-between bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-md shadow-amber-900/15 focus-visible:outline-amber-500`;
    const macBtnClass = `${baseGridBtnClass} justify-between bg-gradient-to-r from-slate-800 to-zinc-900 hover:from-slate-700 hover:to-zinc-800 dark:from-slate-700 dark:to-zinc-800 dark:hover:from-slate-600 dark:hover:to-zinc-700 text-white border border-slate-700/80 dark:border-slate-500/40 shadow-md shadow-slate-950/20 focus-visible:outline-slate-400`;
    const ledStudioBtnClass = `${baseGridBtnClass} justify-center bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white shadow-md shadow-cyan-900/15 focus-visible:outline-cyan-500`;
    const compareBtnClass = `${baseGridBtnClass} justify-center bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/35 hover:border-indigo-500/60 text-indigo-800 dark:text-indigo-200 cursor-pointer focus-visible:outline-indigo-500`;
    const windowsIcon = (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M3 5.55 10.35 4.5v7.1H3V5.55zm8.25-1.18L21 3v8.6h-9.75V4.37zM3 12.4h7.35v7.1L3 18.45V12.4zm8.25 0H21V21l-9.75-1.37V12.4z" />
        </svg>
    );
    const appleIcon = (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.7-1.14 1.85-1 2.96 1.07.08 2.16-.54 2.82-1.33z" />
        </svg>
    );

    const quickStats = [
        { value: t('studio.hub.cards.meshOptimizer.page.statFreeValue'), label: t('studio.hub.cards.meshOptimizer.page.statFreeLabel') },
        { value: '30 MB – 2+ GB', label: t('studio.hub.cards.meshOptimizer.page.statLimitLabel') },
        { value: 'FBX · GLB · .LEDSTUDIO · MP4/MOV', label: t('studio.hub.cards.meshOptimizer.page.statFormatsLabel') },
        { value: '100% Offline', label: t('studio.hub.cards.meshOptimizer.page.statPrivacyLabel') },
    ];

    return (
        <div className="min-h-[calc(100vh-80px)] bg-[var(--bg-primary)] text-[var(--text-primary)] relative overflow-hidden">
            <SEOHead
                title="ALPHA Mesh Optimizer"
                description={t('studio.hub.cards.meshOptimizer.desc')}
                path="/studio/mesh-optimizer"
                jsonLd={[
                    {
                        '@context': 'https://schema.org',
                        '@type': 'SoftwareApplication',
                        name: 'ALPHA Mesh Optimizer',
                        softwareVersion: release.version,
                        applicationCategory: 'DesignApplication',
                        operatingSystem: 'Windows 10, Windows 11 (64-bit), macOS 11+ (Apple Silicon & Intel)',
                        offers: {
                            '@type': 'Offer',
                            price: '0',
                            priceCurrency: 'VND',
                        },
                        url: 'https://giaiphapsangtao.com/studio/mesh-optimizer',
                    },
                    buildBreadcrumbJsonLd([
                        { name: t('common.home'), path: '/' },
                        { name: 'Studio', path: '/studio' },
                        { name: 'ALPHA Mesh Optimizer', path: '/studio/mesh-optimizer' },
                    ]),
                ]}
            />

            <style dangerouslySetInnerHTML={{ __html: `
                .meshopt-title-gradient {
                    background: linear-gradient(135deg, #ffffff 18%, #fbbf24 58%, #38bdf8 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                }
                html[data-theme="light"] .meshopt-title-gradient {
                    background: linear-gradient(135deg, #0f172a 18%, #b45309 58%, #0284c7 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                }
                .ambient-amber-mesh-glow {
                    background: radial-gradient(circle, rgba(245, 158, 11, 0.13) 0%, transparent 70%);
                }
                .ambient-cyan-mesh-glow {
                    background: radial-gradient(circle, rgba(56, 189, 248, 0.11) 0%, transparent 70%);
                }
            ` }} />

            <div className="ambient-amber-mesh-glow absolute -top-24 -left-24 w-96 h-96 blur-3xl pointer-events-none rounded-full" />
            <div className="ambient-cyan-mesh-glow absolute top-1/3 -right-24 w-96 h-96 blur-3xl pointer-events-none rounded-full" />

            <StudioBackButton />

            <main className="container mx-auto max-w-5xl px-4 py-12 relative z-10">
                {/* Hero */}
                <header className="flex flex-col items-center gap-6 text-center">
                    <div className="relative group">
                        <div className="absolute inset-0 bg-amber-500/20 rounded-3xl blur-xl group-hover:bg-amber-500/30 transition-all" />
                        <img
                            src="/mesh-optimizer-logo.webp"
                            alt="ALPHA Mesh Optimizer"
                            className="relative h-24 w-24 rounded-3xl shadow-xl shadow-amber-500/15 ring-1 ring-amber-500/25 object-contain bg-[var(--bg-card)] p-1.5 backdrop-blur-sm"
                        />
                    </div>
                    <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-amber-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                            {t('studio.hub.cards.meshOptimizer.page.tag')}
                        </span>
                        <h1 className="mt-4 text-4xl font-black tracking-tight md:text-5xl meshopt-title-gradient flex items-center justify-center gap-3 flex-wrap">
                            <span>{t('studio.hub.cards.meshOptimizer.page.title')}</span>
                            <span className="px-2.5 py-0.5 text-xs font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 rounded uppercase tracking-wider select-none leading-normal">
                                Windows x64 · macOS
                            </span>
                        </h1>
                        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.hub.cards.meshOptimizer.page.subtitleText')}
                        </p>
                    </div>
                </header>

                {/* Quick Stats */}
                <section className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {quickStats.map((stat) => (
                        <div key={stat.label} className="glass-card rounded-2xl border border-[var(--border-primary)] p-4 text-center">
                            <div className="text-lg sm:text-xl font-black text-amber-700 dark:text-amber-300 tabular-nums">
                                {stat.value}
                            </div>
                            <div className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
                                {stat.label}
                            </div>
                        </div>
                    ))}
                </section>

                {/* Download & Action Box */}
                <section className="glass-card mt-8 rounded-3xl p-6 md:p-8 border border-[var(--border-primary)] shadow-xl relative overflow-hidden">
                    <div className="absolute right-0 top-0 w-64 h-64 bg-gradient-to-br from-amber-500/10 via-sky-500/5 to-transparent blur-2xl pointer-events-none" />

                    <div className="relative w-full rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        <span>
                            {releaseLoading
                                ? t('studio.hub.cards.meshOptimizer.page.releaseLoading')
                                : releaseMeta}
                        </span>
                        {!releaseLoading && release.releaseUrl && (
                            <a
                                href={release.releaseUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="normal-case tracking-normal underline decoration-amber-500/60 underline-offset-2 hover:text-amber-600 dark:hover:text-amber-200"
                            >
                                {t('studio.hub.cards.meshOptimizer.page.releaseNotesLink')} ↗
                            </a>
                        )}
                    </div>

                    <div className="relative mt-6 grid gap-6 lg:grid-cols-12 lg:items-center">
                        <div className="lg:col-span-5">
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.75)] shrink-0" />
                                <h2 className="text-xl font-black bg-gradient-to-r from-amber-600 to-sky-500 dark:from-amber-400 dark:to-sky-400 bg-clip-text text-transparent">
                                    {t('studio.hub.cards.meshOptimizer.page.downloadTitle')}
                                </h2>
                            </div>
                            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                                {t('studio.hub.cards.meshOptimizer.page.downloadDesc')}
                            </p>
                            <p className="mt-3 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                {t('studio.hub.cards.meshOptimizer.page.downloadMetaStrip')}
                            </p>
                        </div>

                        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {preferMac && release.macosDmgUrl && (
                                <a
                                    href={release.macosDmgUrl}
                                    onClick={() => {
                                        markBridgeOptedIn();
                                        trackToolDownload('mesh-optimizer', 'mac', release.version);
                                    }}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={macBtnClass}
                                >
                                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                                        {appleIcon}
                                        <span>{t('studio.hub.cards.meshOptimizer.page.downloadMac')}</span>
                                    </span>
                                    {macSizeLabel && (
                                        <span className="text-xs font-semibold text-slate-300 tabular-nums shrink-0">
                                            {macSizeLabel}
                                        </span>
                                    )}
                                </a>
                            )}

                            {/* Primary Windows Download: NSIS Installer (.exe) when published, else Portable ZIP */}
                            <a
                                href={primaryWinUrl}
                                onClick={() => {
                                    markBridgeOptedIn();
                                    trackToolDownload('mesh-optimizer', 'windows', release.version);
                                }}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`${windowsBtnClass}${!release.macosDmgUrl ? ' sm:col-span-2' : ''}`}
                            >
                                <span className="flex items-center gap-2.5 whitespace-nowrap">
                                    {windowsIcon}
                                    <span>
                                        {release.windowsInstallerUrl
                                            ? t('studio.hub.cards.meshOptimizer.page.downloadInstaller')
                                            : t('studio.hub.cards.meshOptimizer.page.downloadWindows')}
                                    </span>
                                </span>
                                {(release.windowsInstallerUrl ? installerSizeLabel : winSizeLabel) && (
                                    <span className="text-xs font-semibold text-amber-100/95 tabular-nums shrink-0">
                                        {release.windowsInstallerUrl ? installerSizeLabel : winSizeLabel}
                                    </span>
                                )}
                            </a>

                            {/* macOS Universal DMG Download */}
                            {!preferMac && release.macosDmgUrl && (
                                <a
                                    href={release.macosDmgUrl}
                                    onClick={() => {
                                        markBridgeOptedIn();
                                        trackToolDownload('mesh-optimizer', 'mac', release.version);
                                    }}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={macBtnClass}
                                >
                                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                                        {appleIcon}
                                        <span>{t('studio.hub.cards.meshOptimizer.page.downloadMac')}</span>
                                    </span>
                                    {macSizeLabel && (
                                        <span className="text-xs font-semibold text-slate-300 tabular-nums shrink-0">
                                            {macSizeLabel}
                                        </span>
                                    )}
                                </a>
                            )}

                            {/* Secondary Windows Portable ZIP link when Installer is primary */}
                            {release.windowsInstallerUrl && (
                                <a
                                    href={release.windowsZipUrl}
                                    onClick={() => {
                                        markBridgeOptedIn();
                                        trackToolDownload('mesh-optimizer', 'windows', release.version);
                                    }}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`${baseGridBtnClass}${release.macosCliUrl ? '' : ' sm:col-span-2'} justify-between border border-[var(--border-primary)] bg-[var(--bg-card)] hover:border-amber-500 text-[var(--text-primary)] shadow-sm`}
                                >
                                    <span>{t('studio.hub.cards.meshOptimizer.page.downloadPortableSub')}</span>
                                    {winSizeLabel && (
                                        <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                                            {winSizeLabel}
                                        </span>
                                    )}
                                </a>
                            )}

                            {/* Secondary macOS Universal CLI tarball link */}
                            {release.macosCliUrl && (
                                <a
                                    href={release.macosCliUrl}
                                    onClick={() => {
                                        markBridgeOptedIn();
                                        trackToolDownload('mesh-optimizer', 'mac', release.version);
                                    }}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`${baseGridBtnClass}${release.windowsInstallerUrl ? '' : ' sm:col-span-2'} justify-between border border-[var(--border-primary)] bg-[var(--bg-card)] hover:border-sky-500 text-[var(--text-primary)] shadow-sm`}
                                >
                                    <span>{t('studio.hub.cards.meshOptimizer.page.downloadMacCliSub')}</span>
                                    {macCliSizeLabel && (
                                        <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums shrink-0">
                                            {macCliSizeLabel}
                                        </span>
                                    )}
                                </a>
                            )}

                            {/* Link back to LED Studio 3D */}
                            <Link
                                to="/studio/led-studio"
                                className={ledStudioBtnClass}
                            >
                                <img
                                    src="/led-studio-logo.webp"
                                    alt=""
                                    className="h-5 w-5 rounded-md object-contain bg-white/95 p-0.5 shrink-0 shadow-xs"
                                />
                                <span className="whitespace-nowrap">{t('studio.hub.cards.meshOptimizer.page.openLedStudio')}</span>
                            </Link>

                            {/* Compare T1 Desktop vs T2 Web WASM Modal */}
                            <button
                                type="button"
                                onClick={() => setShowComparisonModal(true)}
                                className={compareBtnClass}
                                aria-label={t('studio.hub.cards.meshOptimizer.page.compareBtn')}
                            >
                                <svg className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                                <span className="whitespace-nowrap">{t('studio.hub.cards.meshOptimizer.page.compareBtnShort')}</span>
                            </button>
                        </div>
                    </div>

                    {/* Windows Setup vs Portable Quick Guide */}
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl border border-amber-500/25 bg-[var(--bg-card)] px-4 py-3">
                            <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
                                {t('studio.hub.cards.meshOptimizer.page.editionSetupTitle')}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                                {t('studio.hub.cards.meshOptimizer.page.editionSetupDesc')}
                            </p>
                        </div>
                        <div className="rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] px-4 py-3">
                            <p className="text-xs font-bold text-[var(--text-primary)]">
                                {t('studio.hub.cards.meshOptimizer.page.editionPortableTitle')}
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                                {t('studio.hub.cards.meshOptimizer.page.editionPortableDesc')}
                            </p>
                        </div>
                    </div>

                    {/* Recommendation Notice */}
                    <p className="mt-5 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                        <svg className="h-4 w-4 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span>{t('studio.hub.cards.meshOptimizer.page.subtitleRecommend')}</span>
                    </p>

                    {releaseFallback && (
                        <p className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                            {t('studio.hub.cards.meshOptimizer.page.releaseFallback')}
                        </p>
                    )}

                    {release.macosDmgUrl && (
                        <div className="mt-4 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-xs leading-relaxed text-sky-900 dark:text-sky-200">
                            <p>{t('studio.hub.cards.meshOptimizer.page.macGatekeeperTip')}</p>
                            <code className="mt-1.5 inline-block rounded-lg bg-slate-950/80 px-2.5 py-1 font-mono text-[11px] text-amber-300 select-all">
                                xattr -cr "/Applications/ALPHA Mesh Optimizer.app"
                            </code>
                        </div>
                    )}

                    <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {t('studio.hub.cards.meshOptimizer.page.updateNote')}
                    </p>
                </section>

                {/* Screenshots — slideshow */}
                <section className="mt-12">
                    <h2 className="mb-6 text-center text-2xl font-black bg-gradient-to-r from-amber-500 via-orange-500 to-sky-500 bg-clip-text text-transparent">
                        {t('studio.hub.cards.meshOptimizer.page.screenshotsHeading')}
                    </h2>

                    <div className="glass-card overflow-hidden rounded-3xl border border-[var(--border-primary)] shadow-2xl relative">
                        <div className="relative overflow-hidden bg-slate-950">
                            <div
                                className="flex transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-zoom-in"
                                style={{ transform: `translateX(-${slide * 100}%)` }}
                                onClick={() => setShowZoomModal(true)}
                            >
                                {SHOTS.map((shot, i) => (
                                    <img
                                        key={shot.src}
                                        src={shot.src}
                                        alt={t(shot.captionKey)}
                                        className="w-full shrink-0 object-contain max-h-[550px]"
                                        loading={i === 0 ? 'eager' : 'lazy'}
                                        decoding="async"
                                    />
                                ))}
                            </div>

                            <button
                                type="button"
                                onClick={goPrev}
                                aria-label={t('studio.hub.cards.meshOptimizer.page.prevShot')}
                                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition hover:scale-110 hover:border-amber-500 hover:text-amber-400 cursor-pointer"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </svg>
                            </button>
                            <button
                                type="button"
                                onClick={goNext}
                                aria-label={t('studio.hub.cards.meshOptimizer.page.nextShot')}
                                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition hover:scale-110 hover:border-amber-500 hover:text-amber-400 cursor-pointer"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                                </svg>
                            </button>
                        </div>

                        <div className="flex flex-col gap-3 border-t border-[var(--border-primary)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between bg-[var(--bg-card)]">
                            <p className="text-sm font-medium leading-relaxed text-[var(--text-primary)]">
                                {t(SHOTS[slide].captionKey)}
                            </p>
                            <div className="flex shrink-0 items-center gap-3">
                                <span className="text-xs font-bold tabular-nums text-amber-700 dark:text-amber-400">
                                    {slide + 1} / {SHOTS.length}
                                </span>
                                <div className="flex items-center gap-1.5">
                                    {SHOTS.map((shot, i) => (
                                        <button
                                            key={shot.src}
                                            type="button"
                                            onClick={() => setSlide(i)}
                                            aria-label={t(shot.captionKey)}
                                            aria-current={i === slide}
                                            className={`h-2 rounded-full transition-all cursor-pointer ${
                                                i === slide
                                                    ? 'w-6 bg-gradient-to-r from-amber-500 to-sky-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]'
                                                    : 'w-2 bg-[var(--border-secondary)] hover:bg-[var(--text-tertiary)]'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Spotlight Panels */}
                <section className="mt-12 grid gap-5 md:grid-cols-2">
                    <div className="glass-card rounded-3xl p-6 border border-[var(--border-primary)]">
                        <h3 className="text-lg font-black text-amber-700 dark:text-amber-300">
                            {t('studio.hub.cards.meshOptimizer.page.panels.nativeTitle')}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.hub.cards.meshOptimizer.page.panels.nativeDesc')}
                        </p>
                        <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                            <li className="flex items-start gap-2"><span className="text-amber-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.nativeBullet1')}</li>
                            <li className="flex items-start gap-2"><span className="text-amber-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.nativeBullet2')}</li>
                            <li className="flex items-start gap-2"><span className="text-amber-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.nativeBullet3')}</li>
                        </ul>
                    </div>

                    <div className="glass-card rounded-3xl p-6 border border-[var(--border-primary)]">
                        <h3 className="text-lg font-black text-sky-700 dark:text-sky-300">
                            {t('studio.hub.cards.meshOptimizer.page.panels.ledTitle')}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.hub.cards.meshOptimizer.page.panels.ledDesc')}
                        </p>
                        <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                            <li className="flex items-start gap-2"><span className="text-sky-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.ledBullet1')}</li>
                            <li className="flex items-start gap-2"><span className="text-sky-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.ledBullet2')}</li>
                            <li className="flex items-start gap-2"><span className="text-sky-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.ledBullet3')}</li>
                        </ul>
                    </div>

                    <div className="glass-card rounded-3xl p-6 border border-[var(--border-primary)]">
                        <h3 className="text-lg font-black text-emerald-700 dark:text-emerald-300">
                            {t('studio.hub.cards.meshOptimizer.page.panels.ledstudioTitle')}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.hub.cards.meshOptimizer.page.panels.ledstudioDesc')}
                        </p>
                        <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                            <li className="flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.ledstudioBullet1')}</li>
                            <li className="flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.ledstudioBullet2')}</li>
                            <li className="flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.ledstudioBullet3')}</li>
                        </ul>
                    </div>

                    <div className="glass-card rounded-3xl p-6 border border-[var(--border-primary)]">
                        <h3 className="text-lg font-black text-violet-700 dark:text-violet-300">
                            {t('studio.hub.cards.meshOptimizer.page.panels.bridgeTitle')}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.hub.cards.meshOptimizer.page.panels.bridgeDesc')}
                        </p>
                        <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                            <li className="flex items-start gap-2"><span className="text-violet-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.bridgeBullet1')}</li>
                            <li className="flex items-start gap-2"><span className="text-violet-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.bridgeBullet2')}</li>
                            <li className="flex items-start gap-2"><span className="text-violet-500 font-bold">✓</span>{t('studio.hub.cards.meshOptimizer.page.panels.bridgeBullet3')}</li>
                        </ul>
                    </div>
                </section>

                {/* Features - 4 Cards */}
                <section className="mt-12">
                    <h2 className="mb-6 text-center text-2xl font-black bg-gradient-to-r from-amber-500 via-orange-500 to-sky-500 bg-clip-text text-transparent">
                        {t('studio.hub.cards.meshOptimizer.page.featuresHeading')}
                    </h2>
                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
                        <FeatureCard
                            title={t('studio.hub.cards.meshOptimizer.page.featureStreamingTitle')}
                            description={t('studio.hub.cards.meshOptimizer.page.featureStreamingDesc')}
                            tone="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 shadow-sm"
                            titleColor="text-amber-700 dark:text-amber-400"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                                </svg>
                            )}
                        />
                        <FeatureCard
                            title={t('studio.hub.cards.meshOptimizer.page.featureLedGuardTitle')}
                            description={t('studio.hub.cards.meshOptimizer.page.featureLedGuardDesc')}
                            tone="bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-400 shadow-sm"
                            titleColor="text-sky-700 dark:text-sky-400"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                </svg>
                            )}
                        />
                        <FeatureCard
                            title={t('studio.hub.cards.meshOptimizer.page.featureMeshoptTitle')}
                            description={t('studio.hub.cards.meshOptimizer.page.featureMeshoptDesc')}
                            tone="bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 shadow-sm"
                            titleColor="text-emerald-700 dark:text-emerald-400"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                                </svg>
                            )}
                        />
                        <FeatureCard
                            title={t('studio.hub.cards.meshOptimizer.page.featureCliTitle')}
                            description={t('studio.hub.cards.meshOptimizer.page.featureCliDesc')}
                            tone="bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-400 shadow-sm"
                            titleColor="text-violet-700 dark:text-violet-400"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                            )}
                        />
                    </div>
                </section>

                {/* Requirements */}
                <section className="glass-card mt-12 rounded-3xl p-6 md:p-8 border border-[var(--border-primary)] shadow-lg">
                    <h2 className="text-xl font-black flex items-center gap-2.5">
                        <span className="w-2 h-4 rounded-full bg-gradient-to-b from-amber-500 to-sky-500" />
                        <span className="bg-gradient-to-r from-amber-600 to-sky-500 dark:from-amber-400 dark:to-sky-400 bg-clip-text text-transparent">
                            {t('studio.hub.cards.meshOptimizer.page.requirementsHeading')}
                        </span>
                    </h2>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-sky-500/5 border border-sky-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-400 text-xs font-bold">⊞</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.hub.cards.meshOptimizer.page.requirementOs')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400 text-xs font-bold">⚡</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.hub.cards.meshOptimizer.page.requirementMemory')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-xs font-bold">📦</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.hub.cards.meshOptimizer.page.requirementPortable')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-violet-500/5 border border-violet-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-400 text-xs font-bold">🧩</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.hub.cards.meshOptimizer.page.requirementSketchup')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-teal-500/5 border border-teal-500/20 sm:col-span-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-400 text-xs font-bold">🔒</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.hub.cards.meshOptimizer.page.requirementPrivacy')}
                            </p>
                        </div>
                    </div>
                </section>
            </main>

            {/* Image Zoom Modal */}
            {showZoomModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={t(SHOTS[slide].captionKey)}
                    className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4 cursor-zoom-out"
                    onClick={() => setShowZoomModal(false)}
                >
                    <div
                        className="relative max-w-5xl w-full flex flex-col gap-4 max-h-[90vh] overflow-hidden rounded-2xl border border-white/10 shadow-2xl bg-slate-950 p-4 cursor-default"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="absolute top-4 right-4 z-10">
                            <button
                                type="button"
                                onClick={() => setShowZoomModal(false)}
                                aria-label={t('common.close')}
                                className="p-2 rounded-full bg-black/60 hover:bg-black/85 text-white border border-white/10 cursor-pointer transition hover:scale-110"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </button>
                        </div>

                        <div className="flex-1 flex items-center justify-center relative min-h-[300px] max-h-[70vh]">
                            <button
                                type="button"
                                onClick={goPrev}
                                aria-label={t('studio.hub.cards.meshOptimizer.page.prevShot')}
                                className="absolute left-2 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/10 cursor-pointer z-10 hover:scale-110 transition"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </svg>
                            </button>

                            <img
                                src={SHOTS[slide].src}
                                alt={t(SHOTS[slide].captionKey)}
                                className="max-w-full max-h-[65vh] object-contain rounded-lg shadow-lg"
                            />

                            <button
                                type="button"
                                onClick={goNext}
                                aria-label={t('studio.hub.cards.meshOptimizer.page.nextShot')}
                                className="absolute right-2 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/10 cursor-pointer z-10 hover:scale-110 transition"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                                </svg>
                            </button>
                        </div>

                        <div className="flex justify-center gap-3 overflow-x-auto py-2">
                            {SHOTS.map((shot, idx) => (
                                <button
                                    key={shot.src}
                                    type="button"
                                    onClick={() => setSlide(idx)}
                                    className={`relative w-20 aspect-[16/10] rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                                        slide === idx
                                            ? 'border-amber-500 scale-105 shadow-[0_0_10px_rgba(245,158,11,0.5)]'
                                            : 'border-white/10 opacity-60 hover:opacity-100'
                                    }`}
                                >
                                    <img src={shot.src} alt="" className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Comparison Modal: T2 Web WASM vs T1 Desktop Native */}
            {showComparisonModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={t('studio.hub.cards.meshOptimizer.page.comparisonTitle')}
                    className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 cursor-zoom-out"
                    onClick={() => setShowComparisonModal(false)}
                >
                    <div
                        className="relative max-w-3xl w-full flex flex-col gap-6 max-h-[90vh] overflow-y-auto rounded-3xl border border-[var(--border-primary)] shadow-2xl bg-[var(--bg-card)] p-6 sm:p-8 cursor-default"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
                            <button
                                type="button"
                                onClick={() => setShowComparisonModal(false)}
                                aria-label={t('common.close')}
                                className="p-2 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-primary)] cursor-pointer transition hover:scale-110"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </button>
                        </div>

                        <div className="space-y-2">
                            <h2 className="text-xl sm:text-2xl font-black bg-gradient-to-r from-amber-600 to-sky-500 dark:from-amber-400 dark:to-sky-400 bg-clip-text text-transparent tracking-tight">
                                {t('studio.hub.cards.meshOptimizer.page.comparisonTitle')}
                            </h2>
                            <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                                {t('studio.hub.cards.meshOptimizer.page.comparisonDesc')}
                            </p>
                        </div>

                        <div className="overflow-x-auto rounded-xl border border-[var(--border-primary)] bg-[var(--bg-secondary)]/30">
                            <table className="w-full text-left border-collapse text-xs sm:text-sm text-[var(--text-primary)]">
                                <thead>
                                    <tr className="border-b border-[var(--border-primary)] bg-[var(--bg-card)]/50 text-[var(--text-secondary)] font-semibold">
                                        <th className="p-4">{t('studio.hub.cards.meshOptimizer.page.tableColCriteria')}</th>
                                        <th className="p-4">{t('studio.hub.cards.meshOptimizer.page.tableColWeb')}</th>
                                        <th className="p-4 text-amber-700 dark:text-amber-300">{t('studio.hub.cards.meshOptimizer.page.tableColDesktop')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(['fileSize', 'formats', 'ledstudioProject', 'videoBridge', 'speed', 'ledGuard', 'texture', 'batchCli', 'installUpdate'] as const).map((rowKey, idx, arr) => (
                                        <tr
                                            key={rowKey}
                                            className={`${idx < arr.length - 1 ? 'border-b border-[var(--border-secondary)]' : ''} hover:bg-[var(--bg-secondary)]/20 transition-colors`}
                                        >
                                            <td className="p-4 font-bold text-[var(--text-primary)]">
                                                {t(`studio.hub.cards.meshOptimizer.page.compareRows.${rowKey}.label`)}
                                            </td>
                                            <td className="p-4 text-[var(--text-secondary)]">
                                                {t(`studio.hub.cards.meshOptimizer.page.compareRows.${rowKey}.web`)}
                                            </td>
                                            <td className="p-4 font-bold text-amber-700 dark:text-amber-300">
                                                {t(`studio.hub.cards.meshOptimizer.page.compareRows.${rowKey}.desktop`)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MeshOptimizerPage;
