import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/context';
import { useTranslation } from '../i18n/context';
import StudioBackButton from '../components/studio/StudioBackButton';
import SEOHead from '../components/ui/SEOHead';
import { buildBreadcrumbJsonLd } from '../utils/seoMeta';

const Login = lazy(() => import('../components/ui/Login'));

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
        src: '/images/led-studio/led-studio-preview-1.webp',
        width: 1600,
        height: 795,
        captionKey: 'studio.ledStudio.page.shot1',
    },
    {
        src: '/images/led-studio/led-studio-preview-2.webp',
        width: 1600,
        height: 792,
        captionKey: 'studio.ledStudio.page.shot2',
    },
    {
        src: '/images/led-studio/led-studio-preview-3.webp',
        width: 1600,
        height: 759,
        captionKey: 'studio.ledStudio.page.shot3',
    },
    {
        src: '/images/led-studio/led-studio-preview-4.webp',
        width: 1280,
        height: 800,
        captionKey: 'studio.ledStudio.page.shot4',
    },
] as const;

const LedStudioPage: React.FC = () => {
    const { t } = useTranslation();
    const { isAuthenticated } = useAuth();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const shareToken = searchParams.get('share')?.trim();
    const openGuideAction = searchParams.get('openGuideAction')?.trim();
    const openGuideTour = searchParams.get('openGuideTour')?.trim();

    const [slide, setSlide] = useState(0);
    const [showZoomModal, setShowZoomModal] = useState(false);
    const [showLoginDialog, setShowLoginDialog] = useState(false);
    const zoomDialogRef = useRef<HTMLDialogElement | null>(null);

    const goPrev = useCallback(() => setSlide((i) => (i - 1 + SHOTS.length) % SHOTS.length), []);
    const goNext = useCallback(() => setSlide((i) => (i + 1) % SHOTS.length), []);

    useEffect(() => {
        if (shareToken || showLoginDialog) return;
        const onKey = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) {
                return;
            }
            if (e.key === 'ArrowLeft') goPrev();
            if (e.key === 'ArrowRight') goNext();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [goPrev, goNext, shareToken, showLoginDialog]);

    useEffect(() => {
        const dialog = zoomDialogRef.current;
        if (!dialog) return;

        if (showZoomModal && !dialog.open) {
            dialog.showModal();
        } else if (!showZoomModal && dialog.open) {
            dialog.close();
        }
    }, [showZoomModal]);

    useEffect(() => {
        const dialog = zoomDialogRef.current;
        if (!dialog) return;

        const onClose = () => setShowZoomModal(false);
        dialog.addEventListener('close', onClose);

        let cleanupFallback: (() => void) | undefined;
        if (!('closedBy' in HTMLDialogElement.prototype)) {
            const outside = (e: PointerEvent) => {
                const r = dialog.getBoundingClientRect();
                return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
            };
            let pressedOutside = false;
            const onDown = (e: PointerEvent) => {
                pressedOutside = outside(e);
            };
            const onUp = (e: PointerEvent) => {
                if (pressedOutside && outside(e)) dialog.close();
                pressedOutside = false;
            };
            dialog.addEventListener('pointerdown', onDown);
            dialog.addEventListener('pointerup', onUp);
            cleanupFallback = () => {
                dialog.removeEventListener('pointerdown', onDown);
                dialog.removeEventListener('pointerup', onUp);
            };
        }

        return () => {
            dialog.removeEventListener('close', onClose);
            cleanupFallback?.();
        };
    }, [shareToken]);

    // Preserve ?share= links shared prior to introducing the showcase page, and forward guide deep-links
    if (shareToken || openGuideAction || openGuideTour) {
        return <Navigate to={`/studio/led-studio/app?${searchParams.toString()}`} replace />;
    }

    const scrollToPlans = () => {
        document.getElementById('plans')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const quickStats = [
        { value: '60 FPS', label: t('studio.ledStudio.page.statFpsLabel') },
        { value: t('studio.ledStudio.page.statLightsValue'), label: t('studio.ledStudio.page.statLightsLabel') },
        { value: '35 FX', label: t('studio.ledStudio.page.statMatrixLabel') },
        { value: 'CAD · MVR', label: t('studio.ledStudio.page.statExportLabel') },
    ];

    const baseGridBtnClass = 'inline-flex w-full min-h-[52px] items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-sm font-bold leading-snug text-center transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2';
    const launchBtnClass = `${baseGridBtnClass} bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white shadow-md shadow-cyan-900/20 focus-visible:outline-cyan-500`;
    const meshOptBtnClass = `${baseGridBtnClass} bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-md shadow-amber-900/15 focus-visible:outline-amber-500`;
    const contactBtnClass = `${baseGridBtnClass} bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/35 hover:border-teal-500/60 text-teal-800 dark:text-teal-200 focus-visible:outline-teal-500`;
    const plansBtnClass = `${baseGridBtnClass} bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/35 hover:border-indigo-500/60 text-indigo-800 dark:text-indigo-200 cursor-pointer focus-visible:outline-indigo-500`;

    return (
        <div className="min-h-[calc(100vh-80px)] bg-[var(--bg-primary)] text-[var(--text-primary)] relative overflow-hidden">
            <SEOHead
                title={t('studio.ledStudio.seoTitle')}
                description={t('studio.ledStudio.seoDesc')}
                path="/studio/led-studio"
                jsonLd={[
                    {
                        '@context': 'https://schema.org',
                        '@type': 'SoftwareApplication',
                        name: 'Alpha LED Studio 3D',
                        applicationCategory: 'DesignApplication',
                        operatingSystem: 'Web (WebGL2 — Chrome, Edge, Firefox)',
                        softwareVersion: '0.6.38',
                        url: 'https://giaiphapsangtao.com/studio/led-studio',
                        description: t('studio.ledStudio.seoDesc'),
                        offers: {
                            '@type': 'Offer',
                            price: '0',
                            priceCurrency: 'VND',
                        },
                        publisher: {
                            '@type': 'Organization',
                            name: 'Alpha Studio · GROUPLIFE',
                        },
                    },
                    buildBreadcrumbJsonLd([
                        { name: t('common.home'), path: '/' },
                        { name: 'Studio', path: '/studio' },
                        { name: t('studio.ledStudio.breadcrumb'), path: '/studio/led-studio' },
                    ]),
                ]}
            />

            <style dangerouslySetInnerHTML={{ __html: `
                .ledstudio-title-gradient {
                    background: linear-gradient(135deg, #ffffff 18%, #38bdf8 58%, #818cf8 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                }
                html[data-theme="light"] .ledstudio-title-gradient {
                    background: linear-gradient(135deg, #0f172a 18%, #0284c7 58%, #4f46e5 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                }
                .ambient-cyan-led-glow {
                    background: radial-gradient(circle, rgba(6, 182, 212, 0.14) 0%, transparent 70%);
                }
                .ambient-indigo-led-glow {
                    background: radial-gradient(circle, rgba(99, 102, 241, 0.12) 0%, transparent 70%);
                }
                dialog.ledstudio-lightbox:modal {
                    overscroll-behavior: contain;
                }
                dialog.ledstudio-lightbox::backdrop {
                    background: rgba(2, 6, 23, 0.88);
                    backdrop-filter: blur(8px);
                    overflow: hidden;
                    overscroll-behavior: contain;
                }
            ` }} />

            <div className="ambient-cyan-led-glow absolute -top-24 -left-24 w-96 h-96 blur-3xl pointer-events-none rounded-full" />
            <div className="ambient-indigo-led-glow absolute top-1/3 -right-24 w-96 h-96 blur-3xl pointer-events-none rounded-full" />

            <StudioBackButton />

            <main className="container mx-auto max-w-5xl px-4 py-12 relative z-10">
                {/* Hero */}
                <header className="flex flex-col items-center gap-6 text-center">
                    <div className="relative group">
                        <div className="absolute inset-0 bg-cyan-500/20 rounded-3xl blur-xl group-hover:bg-cyan-500/30 transition-all" />
                        <img
                            src="/led-studio-logo.webp"
                            alt="Alpha LED Studio"
                            width={96}
                            height={96}
                            className="relative h-24 w-24 rounded-3xl shadow-xl shadow-cyan-500/15 ring-1 ring-cyan-500/25 object-contain bg-[var(--bg-card)] p-1.5 backdrop-blur-sm"
                        />
                    </div>
                    <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-cyan-700 dark:text-cyan-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                            {t('studio.ledStudio.badge')}
                        </span>
                        <h1 className="mt-4 text-4xl font-black tracking-tight md:text-5xl flex items-center justify-center gap-3 flex-wrap">
                            <span className="ledstudio-title-gradient">{t('studio.ledStudio.page.title')}</span>
                            <span className="px-2.5 py-0.5 text-xs font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 rounded uppercase tracking-wider select-none leading-normal">
                                WebGL2 · 60 FPS
                            </span>
                        </h1>
                        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.ledStudio.page.subtitle')}
                        </p>
                    </div>
                </header>

                {/* Quick Stats */}
                <section className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {quickStats.map((stat) => (
                        <div key={stat.label} className="glass-card rounded-2xl border border-[var(--border-primary)] p-4 text-center">
                            <div className="text-lg sm:text-xl font-black text-cyan-700 dark:text-cyan-300 tabular-nums">
                                {stat.value}
                            </div>
                            <div className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
                                {stat.label}
                            </div>
                        </div>
                    ))}
                </section>

                {/* Action & Launch Box */}
                <section className="glass-card mt-8 rounded-3xl p-6 md:p-8 border border-[var(--border-primary)] shadow-xl relative overflow-hidden">
                    <div className="absolute right-0 top-0 w-64 h-64 bg-gradient-to-br from-cyan-500/10 via-indigo-500/5 to-transparent blur-2xl pointer-events-none" />

                    <div className="relative w-full rounded-xl border border-cyan-500/25 bg-cyan-500/5 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                        {t('studio.ledStudio.page.releaseMeta')}
                    </div>

                    <div className="relative mt-6 grid gap-6 lg:grid-cols-12 lg:items-center">
                        <div className="lg:col-span-5">
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.75)]" />
                                <h2 className="text-xl font-black bg-gradient-to-r from-cyan-600 to-indigo-500 dark:from-cyan-300 dark:to-indigo-400 bg-clip-text text-transparent">
                                    {t('studio.ledStudio.page.launchTitle')}
                                </h2>
                            </div>
                            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                                {t('studio.ledStudio.page.launchDesc')}
                            </p>
                            <p className="mt-3 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                                {t('studio.ledStudio.page.launchMetaStrip')}
                            </p>
                        </div>

                        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {isAuthenticated ? (
                                <Link
                                    to="/studio/led-studio/app"
                                    className={launchBtnClass}
                                >
                                    <img
                                        src="/led-studio-logo.webp"
                                        alt=""
                                        className="h-5 w-5 rounded-md object-contain bg-white/95 p-0.5 shrink-0 shadow-xs"
                                    />
                                    <span>{t('studio.ledStudio.page.launchAppBtn')}</span>
                                </Link>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setShowLoginDialog(true)}
                                    className={`${launchBtnClass} cursor-pointer`}
                                >
                                    <img
                                        src="/led-studio-logo.webp"
                                        alt=""
                                        className="h-5 w-5 rounded-md object-contain bg-white/95 p-0.5 shrink-0 shadow-xs"
                                    />
                                    <span>{t('studio.ledStudio.showcase.openBtn')}</span>
                                </button>
                            )}

                            <Link
                                to="/studio/mesh-optimizer"
                                className={meshOptBtnClass}
                            >
                                <img
                                    src="/mesh-optimizer-logo.webp"
                                    alt=""
                                    className="h-5 w-5 rounded-md object-contain bg-white/95 p-0.5 shrink-0 shadow-xs"
                                />
                                <span>{t('studio.ledStudio.page.meshOptimizerBtn')}</span>
                            </Link>

                            <Link
                                to="/contact?topic=stage-design&source=led-studio"
                                className={contactBtnClass}
                            >
                                <svg className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                                </svg>
                                <span>{t('studio.ledStudio.page.contactDesignBtn')}</span>
                            </Link>

                            <button
                                type="button"
                                onClick={scrollToPlans}
                                className={plansBtnClass}
                            >
                                <svg className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span>{t('studio.ledStudio.page.plansNavBtn')}</span>
                            </button>
                        </div>
                    </div>

                    {/* Companion Mesh Optimizer Notice */}
                    <p className="mt-5 flex items-start gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-4 py-3 text-xs leading-relaxed text-cyan-800 dark:text-cyan-200">
                        <svg className="h-4 w-4 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span>
                            {t('studio.ledStudio.page.meshTipPrefix')}{' '}
                            <Link to="/studio/mesh-optimizer" className="font-bold underline decoration-cyan-500/60 underline-offset-2 hover:text-cyan-600 dark:hover:text-white">
                                ALPHA Mesh Optimizer
                            </Link>
                            .
                        </span>
                    </p>
                </section>

                {/* Screenshots — slideshow */}
                <section className="mt-12">
                    <h2 className="mb-6 text-center text-2xl font-black bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-500 bg-clip-text text-transparent">
                        {t('studio.ledStudio.page.screenshotsHeading')}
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
                                        width={shot.width}
                                        height={shot.height}
                                        className="w-full shrink-0 object-contain max-h-[550px]"
                                        fetchPriority={i === 0 ? 'high' : 'low'}
                                        loading={i === 0 ? undefined : 'lazy'}
                                        decoding="async"
                                    />
                                ))}
                            </div>

                            <button
                                type="button"
                                onClick={goPrev}
                                aria-label={t('studio.ledStudio.page.prevShot')}
                                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition hover:scale-110 hover:border-cyan-400 hover:text-cyan-300 cursor-pointer"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </svg>
                            </button>
                            <button
                                type="button"
                                onClick={goNext}
                                aria-label={t('studio.ledStudio.page.nextShot')}
                                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition hover:scale-110 hover:border-cyan-400 hover:text-cyan-300 cursor-pointer"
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
                                <span className="text-xs font-bold tabular-nums text-cyan-700 dark:text-cyan-300">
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
                                                    ? 'w-6 bg-gradient-to-r from-cyan-500 to-indigo-500 shadow-[0_0_8px_rgba(6,182,212,0.6)]'
                                                    : 'w-2 bg-[var(--border-secondary)] hover:bg-[var(--text-tertiary)]'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Spotlight Workflow Panels */}
                <section className="mt-12 grid gap-5 md:grid-cols-2">
                    <div className="glass-card rounded-3xl p-6 border border-[var(--border-primary)]">
                        <h3 className="text-lg font-black text-cyan-700 dark:text-cyan-300">
                            {t('studio.ledStudio.page.panels.stageTitle')}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.ledStudio.page.panels.stageDesc')}
                        </p>
                        <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                            <li className="flex items-start gap-2"><span className="text-cyan-500 font-bold">✓</span>{t('studio.ledStudio.page.panels.stageBullet1')}</li>
                            <li className="flex items-start gap-2"><span className="text-cyan-500 font-bold">✓</span>{t('studio.ledStudio.page.panels.stageBullet2')}</li>
                            <li className="flex items-start gap-2"><span className="text-cyan-500 font-bold">✓</span>{t('studio.ledStudio.page.panels.stageBullet3')}</li>
                        </ul>
                    </div>

                    <div className="glass-card rounded-3xl p-6 border border-[var(--border-primary)]">
                        <h3 className="text-lg font-black text-indigo-700 dark:text-indigo-300">
                            {t('studio.ledStudio.page.panels.showTitle')}
                        </h3>
                        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.ledStudio.page.panels.showDesc')}
                        </p>
                        <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                            <li className="flex items-start gap-2"><span className="text-indigo-500 font-bold">✓</span>{t('studio.ledStudio.page.panels.showBullet1')}</li>
                            <li className="flex items-start gap-2"><span className="text-indigo-500 font-bold">✓</span>{t('studio.ledStudio.page.panels.showBullet2')}</li>
                            <li className="flex items-start gap-2"><span className="text-indigo-500 font-bold">✓</span>{t('studio.ledStudio.page.panels.showBullet3')}</li>
                        </ul>
                    </div>
                </section>

                {/* Features - 4 Cards */}
                <section className="mt-12">
                    <h2 className="mb-6 text-center text-2xl font-black bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-500 bg-clip-text text-transparent">
                        {t('studio.ledStudio.page.featuresHeading')}
                    </h2>
                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
                        <FeatureCard
                            title={t('studio.ledStudio.page.featureStageTitle')}
                            description={t('studio.ledStudio.page.featureStageDesc')}
                            tone="bg-cyan-500/10 border border-cyan-500/20 text-cyan-700 dark:text-cyan-300 shadow-sm"
                            titleColor="text-cyan-700 dark:text-cyan-300"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                                </svg>
                            )}
                        />
                        <FeatureCard
                            title={t('studio.ledStudio.page.featureDmxTitle')}
                            description={t('studio.ledStudio.page.featureDmxDesc')}
                            tone="bg-violet-500/10 border border-violet-500/20 text-violet-700 dark:text-violet-300 shadow-sm"
                            titleColor="text-violet-700 dark:text-violet-300"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                                </svg>
                            )}
                        />
                        <FeatureCard
                            title={t('studio.ledStudio.page.featureMatrixTitle')}
                            description={t('studio.ledStudio.page.featureMatrixDesc')}
                            tone="bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 shadow-sm"
                            titleColor="text-emerald-700 dark:text-emerald-300"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zm10 0a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
                                </svg>
                            )}
                        />
                        <FeatureCard
                            title={t('studio.ledStudio.page.featureAiTitle')}
                            description={t('studio.ledStudio.page.featureAiDesc')}
                            tone="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 shadow-sm"
                            titleColor="text-amber-700 dark:text-amber-300"
                            icon={(
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                            )}
                        />
                    </div>
                </section>

                {/* Free vs PRO Overview */}
                <section id="plans" className="mt-12 scroll-mt-24">
                    <div className="mb-6 text-center space-y-2">
                        <h2 className="text-2xl font-black bg-gradient-to-r from-cyan-500 via-sky-500 to-indigo-500 bg-clip-text text-transparent">
                            {t('studio.ledStudio.page.plansHeading')}
                        </h2>
                        <p className="mx-auto max-w-2xl text-sm text-[var(--text-secondary)]">
                            {t('studio.ledStudio.page.plansDesc')}
                        </p>
                    </div>

                    <div className="grid gap-5 md:grid-cols-2">
                        <div className="glass-card rounded-3xl p-6 border border-[var(--border-primary)] flex flex-col justify-between gap-4">
                            <div>
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="text-lg font-black text-[var(--text-primary)]">
                                        {t('studio.ledStudio.page.planFreeTitle')}
                                    </h3>
                                    <span className="px-2.5 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                                        {t('studio.ledStudio.page.planFreePrice')}
                                    </span>
                                </div>
                                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                                    {t('studio.ledStudio.page.planFreeDesc')}
                                </p>
                                <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                                    <li className="flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span>{t('studio.ledStudio.page.planFreeBullet1')}</li>
                                    <li className="flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span>{t('studio.ledStudio.page.planFreeBullet2')}</li>
                                    <li className="flex items-start gap-2"><span className="text-emerald-500 font-bold">✓</span>{t('studio.ledStudio.page.planFreeBullet3')}</li>
                                </ul>
                            </div>
                        </div>

                        <div className="glass-card rounded-3xl p-6 border border-cyan-500/35 relative overflow-hidden flex flex-col justify-between gap-4">
                            <div className="absolute right-0 top-0 w-40 h-40 bg-gradient-to-br from-cyan-500/15 to-indigo-500/10 blur-2xl pointer-events-none" />
                            <div className="relative">
                                <div className="flex items-center justify-between gap-3 flex-wrap">
                                    <h3 className="text-lg font-black text-cyan-700 dark:text-cyan-300">
                                        {t('studio.ledStudio.page.planProTitle')}
                                    </h3>
                                    <span className="px-2.5 py-1 rounded-lg border border-cyan-500/35 bg-cyan-500/15 text-xs font-extrabold text-cyan-700 dark:text-cyan-200 tabular-nums">
                                        {t('studio.ledStudio.page.planProPrice')}
                                    </span>
                                </div>
                                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                                    {t('studio.ledStudio.page.planProDesc')}
                                </p>
                                <ul className="mt-4 space-y-2 text-xs font-medium text-[var(--text-primary)]">
                                    <li className="flex items-start gap-2"><span className="text-cyan-500 font-bold">✓</span>{t('studio.ledStudio.page.planProBullet1')}</li>
                                    <li className="flex items-start gap-2"><span className="text-cyan-500 font-bold">✓</span>{t('studio.ledStudio.page.planProBullet2')}</li>
                                    <li className="flex items-start gap-2"><span className="text-cyan-500 font-bold">✓</span>{t('studio.ledStudio.page.planProBullet3')}</li>
                                </ul>
                            </div>
                            <p className="relative pt-3 border-t border-[var(--border-primary)] text-xs text-[var(--text-secondary)]">
                                {t('studio.ledStudio.page.planWalletNotePrefix')}{' '}
                                <Link to="/wallet" className="font-bold text-cyan-700 dark:text-cyan-300 underline underline-offset-2 hover:opacity-80">
                                    {t('studio.ledStudio.page.planWalletLink')}
                                </Link>
                                .
                            </p>
                        </div>
                    </div>
                </section>

                {/* Requirements */}
                <section className="glass-card mt-12 rounded-3xl p-6 md:p-8 border border-[var(--border-primary)] shadow-lg">
                    <h2 className="text-xl font-black flex items-center gap-2.5">
                        <span className="w-2 h-4 rounded-full bg-gradient-to-b from-cyan-500 to-indigo-500" />
                        <span className="bg-gradient-to-r from-cyan-600 to-indigo-500 dark:from-cyan-300 dark:to-indigo-400 bg-clip-text text-transparent">
                            {t('studio.ledStudio.page.requirementsHeading')}
                        </span>
                    </h2>
                    <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-cyan-500/5 border border-cyan-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 text-xs font-bold">🌐</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.ledStudio.page.requirementBrowser')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-sky-500/5 border border-sky-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 text-xs font-bold">⚡</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.ledStudio.page.requirementGpu')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-indigo-500/5 border border-indigo-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-xs font-bold">☁</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.ledStudio.page.requirementCloud')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold">📱</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.ledStudio.page.requirementMobile')}
                            </p>
                        </div>
                        <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/20 sm:col-span-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold">🧩</span>
                            <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                {t('studio.ledStudio.page.requirementMeshOpt')}{' '}
                                <Link to="/studio/mesh-optimizer" className="font-bold underline underline-offset-2 text-amber-700 dark:text-amber-300">
                                    ALPHA Mesh Optimizer
                                </Link>
                                .
                            </p>
                        </div>
                    </div>
                </section>
            </main>

            {/* Native <dialog> Lightbox (top-layer, focus management, Esc, and light-dismiss) */}
            <dialog
                ref={zoomDialogRef}
                {...({ closedby: 'any' } as Record<string, string>)}
                aria-label={t(SHOTS[slide].captionKey)}
                className="ledstudio-lightbox bg-transparent p-0 m-auto max-w-5xl w-[calc(100%-2rem)] border-0 overflow-visible"
            >
                <div className="relative w-full flex flex-col gap-4 max-h-[90vh] overflow-hidden rounded-2xl border border-white/10 shadow-2xl bg-slate-950 p-4">
                    <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3">
                        <p className="text-xs sm:text-sm font-semibold text-white/90 truncate">
                            {t(SHOTS[slide].captionKey)}
                        </p>
                        <button
                            type="button"
                            onClick={() => zoomDialogRef.current?.close()}
                            aria-label={t('common.close')}
                            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer transition shrink-0"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                            </svg>
                        </button>
                    </div>

                    <div className="flex-1 flex items-center justify-center relative min-h-[280px] max-h-[68vh]">
                        <button
                            type="button"
                            onClick={goPrev}
                            aria-label={t('studio.ledStudio.page.prevShot')}
                            className="absolute left-2 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/10 cursor-pointer z-10 hover:scale-110 transition"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>

                        <img
                            src={SHOTS[slide].src}
                            alt={t(SHOTS[slide].captionKey)}
                            width={SHOTS[slide].width}
                            height={SHOTS[slide].height}
                            className="max-w-full max-h-[64vh] object-contain rounded-lg shadow-lg"
                        />

                        <button
                            type="button"
                            onClick={goNext}
                            aria-label={t('studio.ledStudio.page.nextShot')}
                            className="absolute right-2 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-white/10 cursor-pointer z-10 hover:scale-110 transition"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                            </svg>
                        </button>
                    </div>

                    <div className="flex justify-center gap-3 overflow-x-auto py-1">
                        {SHOTS.map((shot, idx) => (
                            <button
                                key={shot.src}
                                type="button"
                                onClick={() => setSlide(idx)}
                                aria-label={t(shot.captionKey)}
                                className={`relative w-20 aspect-[16/10] rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                                    slide === idx
                                        ? 'border-cyan-400 scale-105 shadow-[0_0_10px_rgba(34,211,238,0.5)]'
                                        : 'border-white/10 opacity-60 hover:opacity-100'
                                }`}
                            >
                                <img src={shot.src} alt="" className="w-full h-full object-cover" />
                            </button>
                        ))}
                    </div>
                </div>
            </dialog>

            {showLoginDialog && (
                <Suspense fallback={null}>
                    <Login
                        onLoginSuccess={() => {
                            setShowLoginDialog(false);
                            navigate('/studio/led-studio/app');
                        }}
                        onClose={() => setShowLoginDialog(false)}
                    />
                </Suspense>
            )}
        </div>
    );
};

export default LedStudioPage;
