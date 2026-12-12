import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n/context';
import { useTheme } from '../../theme/context';
import type { AssetQuality } from '../../services/cloudinaryAssets';
import {
    getCurrentCalendarMonth,
    getHeroSeasonProfile,
    resolveInitialHeroMonth,
    stepMonth,
    type HeroSeasonIcon,
} from '../../utils/heroSeasonalEffects';
import HoverSpring from '../motion/HoverSpring';
import HeroCinemaVideo from './HeroCinemaVideo';

interface LandingHeroProps {
    quality?: AssetQuality;
}

const EN_MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function SeasonGlyph({ kind, className }: { kind: HeroSeasonIcon; className?: string }) {
    const base = {
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 2,
        strokeLinecap: 'round' as const,
        strokeLinejoin: 'round' as const,
        className,
        'aria-hidden': true as const,
    };
    switch (kind) {
        case 'blossom':
            return (
                <svg {...base}>
                    <circle cx="12" cy="12" r="2.2" />
                    <path d="M12 4.5a2.8 2.8 0 0 1 2.2 4.6 2.8 2.8 0 0 1 3.7 3.7 2.8 2.8 0 0 1-3.7 3.7 2.8 2.8 0 0 1-4.4 0 2.8 2.8 0 0 1-3.7-3.7 2.8 2.8 0 0 1 3.7-3.7A2.8 2.8 0 0 1 12 4.5Z" />
                </svg>
            );
        case 'sun':
            return (
                <svg {...base}>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" />
                </svg>
            );
        case 'rain':
            return (
                <svg {...base}>
                    <path d="M4 14.5A4 4 0 0 1 7.2 7a5 5 0 0 1 9.6 1.5A3.5 3.5 0 0 1 19 15H6a3 3 0 0 1-2-.5Z" />
                    <path d="M8.5 18.5 7.5 21M12.5 18.5 11.5 21M16.5 18.5 15.5 21" />
                </svg>
            );
        case 'snow':
            return (
                <svg {...base}>
                    <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M10 5l2 2 2-2M10 19l2-2 2 2" />
                </svg>
            );
        case 'leaf':
        default:
            return (
                <svg {...base}>
                    <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                    <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                </svg>
            );
    }
}

function getSeasonGlyphColorClass(kind: HeroSeasonIcon, month: number, isLight: boolean): string {
    switch (kind) {
        case 'blossom':
            if (month === 1) return isLight ? 'text-rose-600' : 'text-rose-400';
            return isLight ? 'text-pink-600' : 'text-pink-400';
        case 'sun':
            return isLight ? 'text-amber-600' : 'text-amber-300';
        case 'rain':
            return isLight ? 'text-sky-600' : 'text-sky-300';
        case 'snow':
            return isLight ? 'text-cyan-600' : 'text-cyan-200';
        case 'leaf':
        default:
            return isLight ? 'text-orange-600' : 'text-orange-400';
    }
}

const ChevronSvg: React.FC<{ dir: 'left' | 'right'; className?: string }> = ({ dir, className }) => (
    <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
    >
        <path d={dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
    </svg>
);

const ResetSvg: React.FC<{ className?: string }> = ({ className }) => (
    <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
    >
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
    </svg>
);

const LandingHero: React.FC<LandingHeroProps> = () => {
    const { t, language } = useTranslation();
    const { theme } = useTheme();
    const currentCalendarMonth = getCurrentCalendarMonth();

    const [selectedMonth, setSelectedMonth] = useState<number>(() =>
        typeof window !== 'undefined' ? resolveInitialHeroMonth(window.location.search) : currentCalendarMonth,
    );
    const [pickerOpen, setPickerOpen] = useState(false);
    const pickerRef = useRef<HTMLDivElement>(null);

    const seasonProfile = getHeroSeasonProfile(selectedMonth);
    const isLight = theme === 'light';

    const formatShortMonth = (m: number) =>
        language === 'vi' ? `${t('landing.hero.season.monthShortPrefix')}${m}` : EN_MONTH_SHORT[m - 1];

    useEffect(() => {
        if (!pickerOpen) return;
        const onDocClick = (e: MouseEvent) => {
            if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
                setPickerOpen(false);
            }
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setPickerOpen(false);
        };
        document.addEventListener('mousedown', onDocClick);
        window.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            window.removeEventListener('keydown', onKey);
        };
    }, [pickerOpen]);

    const pillClass = isLight
        ? 'bg-white/80 text-slate-900 border-slate-900/15 shadow-[0_6px_20px_rgba(15,23,42,0.12)]'
        : 'bg-slate-950/70 text-slate-100 border-white/15 shadow-[0_6px_22px_rgba(0,0,0,0.40)]';
    const btnHoverClass = isLight ? 'hover:bg-slate-900/10' : 'hover:bg-white/15';

    return (
        // 60px = chiều cao nav sticky, trừ đi để hero vừa đúng một màn hình
        <section
            data-hero-section
            className="relative w-full min-h-[calc(100dvh-60px)] flex items-start overflow-hidden border-b border-[var(--border-primary)] bg-[var(--bg-primary)]"
        >
            <HeroCinemaVideo
                key={theme}
                theme={theme}
                month={selectedMonth}
                stillAlt={t('landing.hero.videoAlt')}
            />

            {/* Màng sương nhẹ ôm gọn khối chữ góc trên-trái, để lộ núi sương, thác nước và xưởng gỗ-kính đầy khung */}
            <div
                aria-hidden="true"
                className="absolute inset-0 z-[1] pointer-events-none md:hidden"
                style={{ background: 'var(--hero-scrim-mobile)' }}
            />
            <div
                aria-hidden="true"
                className="absolute inset-0 z-[1] pointer-events-none hidden md:block"
                style={{ background: 'var(--hero-scrim-desktop)' }}
            />
            <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-16 z-[1] pointer-events-none"
                style={{ background: 'linear-gradient(to top, var(--bg-primary), transparent)' }}
            />

            {/* Nút chuyển tháng/mùa kính mờ tối giản góc trên cùng bên phải */}
            <div
                ref={pickerRef}
                data-hero-season-switcher
                className="absolute top-2.5 right-3 sm:top-4 sm:right-5 md:top-5 md:right-6 z-20 flex flex-col items-end"
            >
                <div
                    role="group"
                    aria-label={t('landing.hero.season.switcherLabel')}
                    className={`inline-flex items-center gap-0.5 rounded-full border backdrop-blur-md p-0.5 transition-colors ${pillClass}`}
                >
                    <button
                        type="button"
                        data-season-prev
                        onClick={() => setSelectedMonth((m) => stepMonth(m, -1))}
                        aria-label={t('landing.hero.season.prevMonth')}
                        className={`w-6 h-6 md:w-7 md:h-7 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${btnHoverClass}`}
                    >
                        <ChevronSvg dir="left" className="w-3.5 h-3.5" />
                    </button>

                    <button
                        type="button"
                        data-season-toggle
                        aria-expanded={pickerOpen}
                        aria-haspopup="listbox"
                        aria-controls="hero-season-listbox"
                        title={t(`landing.hero.season.monthNames.${selectedMonth}`)}
                        onClick={() => setPickerOpen((open) => !open)}
                        className={`h-6 md:h-7 px-2 md:px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] md:text-xs font-bold tracking-wide transition-colors cursor-pointer ${btnHoverClass}`}
                    >
                        <SeasonGlyph
                            kind={seasonProfile.icon}
                            className={`w-3.5 h-3.5 shrink-0 ${getSeasonGlyphColorClass(seasonProfile.icon, selectedMonth, isLight)}`}
                        />
                        <span>{formatShortMonth(selectedMonth)}</span>
                    </button>

                    <button
                        type="button"
                        data-season-next
                        onClick={() => setSelectedMonth((m) => stepMonth(m, 1))}
                        aria-label={t('landing.hero.season.nextMonth')}
                        className={`w-6 h-6 md:w-7 md:h-7 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${btnHoverClass}`}
                    >
                        <ChevronSvg dir="right" className="w-3.5 h-3.5" />
                    </button>
                </div>

                {pickerOpen && (
                    <div
                        className={`mt-2 w-56 rounded-2xl border backdrop-blur-xl p-2.5 ${pillClass}`}
                    >
                        <div className="flex items-center justify-between px-1 pb-2 text-[11px] font-semibold opacity-80">
                            <span>{t(`landing.hero.season.monthNames.${selectedMonth}`)}</span>
                            {selectedMonth !== currentCalendarMonth && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSelectedMonth(currentCalendarMonth);
                                        setPickerOpen(false);
                                    }}
                                    className="inline-flex items-center gap-1 text-[var(--hero-accent)] hover:underline cursor-pointer"
                                >
                                    <ResetSvg className="w-3 h-3" />
                                    <span>{t('landing.hero.season.currentMonth')}</span>
                                </button>
                            )}
                        </div>
                        <div
                            id="hero-season-listbox"
                            role="listbox"
                            aria-label={t('landing.hero.season.switcherLabel')}
                            className="grid grid-cols-4 gap-1"
                        >
                            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                                const prof = getHeroSeasonProfile(m);
                                const active = m === selectedMonth;
                                return (
                                    <button
                                        key={m}
                                        type="button"
                                        role="option"
                                        aria-selected={active}
                                        title={t(`landing.hero.season.monthNames.${m}`)}
                                        onClick={() => {
                                            setSelectedMonth(m);
                                            setPickerOpen(false);
                                        }}
                                        className={`h-8 rounded-lg inline-flex items-center justify-center gap-1 text-[11px] font-bold transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-[var(--hero-accent)] text-[var(--hero-on-accent)]'
                                                : btnHoverClass
                                        }`}
                                    >
                                        <SeasonGlyph
                                            kind={prof.icon}
                                            className={`w-3 h-3 shrink-0 ${active ? 'text-current' : getSeasonGlyphColorClass(prof.icon, m, isLight)}`}
                                        />
                                        <span>{formatShortMonth(m)}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            <div className="relative z-10 container mx-auto px-6 pt-12 sm:pt-14 md:pt-16 lg:pt-20 pb-28 md:pb-36">
                <div data-hero-copy className="max-w-[500px] space-y-5 md:space-y-6">
                    <h1
                        data-hero-heading
                        className="text-[clamp(2.25rem,min(4.6vw,6.6dvh),4.25rem)] font-black leading-[1.04] tracking-tight uppercase text-[var(--text-primary)]"
                    >
                        <span data-hero-heading-main className="block">
                            {t('landing.hero.title1')}
                        </span>
                        <span
                            data-hero-heading-accent
                            className="block mt-1"
                            style={{ color: 'var(--hero-accent)' }}
                        >
                            {t('landing.hero.title2')}
                        </span>
                    </h1>

                    <p
                        data-hero-subtitle
                        className="text-[clamp(0.95rem,min(1.25vw,2.1dvh),1.125rem)] leading-relaxed max-w-[44ch]"
                        style={{ color: 'var(--hero-subtitle)' }}
                    >
                        {t('landing.hero.subtitle')}
                    </p>

                    <div className="flex flex-wrap gap-4 pt-1">
                        <HoverSpring scale={1.03} y={-2} className="inline-block">
                            <Link
                                data-hero-cta
                                to="/services"
                                className="inline-flex items-center justify-center py-3.5 px-8 font-black text-xs md:text-sm rounded-full tracking-wider uppercase transition-[transform,background-color,box-shadow] duration-200 cursor-pointer active:scale-[0.98] bg-[var(--hero-accent)] text-[var(--hero-on-accent)] hover:bg-[var(--hero-accent-hover)] [box-shadow:var(--hero-cta-shadow)]"
                            >
                                {t('landing.services.viewProjects')}
                            </Link>
                        </HoverSpring>
                    </div>
                </div>
            </div>
        </section>
    );
};

export default LandingHero;
