import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n/context';
import { useTheme } from '../../theme/context';
import type { AssetQuality } from '../../services/cloudinaryAssets';
import HoverSpring from '../motion/HoverSpring';
import HeroCinemaVideo from './HeroCinemaVideo';

interface LandingHeroProps {
    quality?: AssetQuality;
}

const LandingHero: React.FC<LandingHeroProps> = () => {
    const { t } = useTranslation();
    const { theme } = useTheme();

    return (
        // 60px = chiều cao nav sticky, trừ đi để hero vừa đúng một màn hình
        <section
            data-hero-section
            className="relative w-full min-h-[calc(100dvh-60px)] flex items-start overflow-hidden border-b border-[var(--border-primary)] bg-[var(--bg-primary)]"
        >
            <HeroCinemaVideo
                key={theme}
                theme={theme}
                stillAlt={t('landing.hero.videoAlt')}
            />

            {/* Màng phủ đọc chữ chỉ tập trung vào góc trên-trái (Copy Pocket), giữ vùng phong cảnh bên phải & cầu vòm thông thoáng */}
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
                className="absolute inset-x-0 bottom-0 h-20 z-[1] pointer-events-none"
                style={{ background: 'linear-gradient(to top, var(--bg-primary), transparent)' }}
            />

            <div className="relative z-10 container mx-auto px-6 pt-10 sm:pt-14 md:pt-16 lg:pt-20 pb-40 md:pb-48">
                <div data-hero-copy className="max-w-[540px] space-y-5 md:space-y-6">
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
                        className="text-[clamp(0.95rem,min(1.25vw,2.1dvh),1.125rem)] leading-relaxed max-w-[46ch]"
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
