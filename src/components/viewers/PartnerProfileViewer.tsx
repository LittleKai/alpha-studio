import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../i18n/context';
import type { Partner } from '../../services/partnerService';
import { cdnFromUrl } from '../../services/cloudinaryAssets';
import {
  formatDisplayUrl,
  normalizeEmailHref,
  normalizePhoneHref,
  normalizeWebsiteUrl,
  parsePartnerDescription,
} from '../../utils/partnerDescription';

interface PartnerProfileViewerProps {
  partner: Partner;
  onBack: () => void;
}

const PartnerProfileViewer: React.FC<PartnerProfileViewerProps> = ({ partner, onBack }) => {
  const { t, language } = useTranslation();

  const localizedDesc = partner.description?.[language] || partner.description?.vi || partner.description?.en || '';
  const descriptionBlocks = useMemo(() => parsePartnerDescription(localizedDesc), [localizedDesc]);

  const partnerTypeLabel = t(`workflow.partners.types.${partner.partnerType}`, partner.partnerType);
  const websiteHref = normalizeWebsiteUrl(partner.website);
  const websiteDisplay = formatDisplayUrl(partner.website);
  const phoneHref = normalizePhoneHref(partner.phone);
  const emailTrimmed = partner.email?.trim() || '';
  const emailHref = normalizeEmailHref(partner.email);

  const connectHref = emailHref
    ? `mailto:${emailHref}`
    : phoneHref
      ? `tel:${phoneHref}`
      : websiteHref;
  const isExternalConnect = !emailHref && !phoneHref && Boolean(websiteHref);

  const facebookHref = normalizeWebsiteUrl(partner.socialLinks?.facebook);
  const linkedinHref = normalizeWebsiteUrl(partner.socialLinks?.linkedin);
  const twitterHref = normalizeWebsiteUrl(partner.socialLinks?.twitter);
  const hasSocialLinks = Boolean(facebookHref || linkedinHref || twitterHref);
  const hasServices = Boolean(partner.services && partner.services.length > 0);
  const hasProjects = Boolean(partner.keyProjects && partner.keyProjects.length > 0);
  const hasContact = Boolean(emailTrimmed || partner.phone || websiteHref || partner.address);
  const hasCover = Boolean(partner.backgroundImage && partner.backgroundImage.trim());

  const initials = partner.companyName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'P';

  return (
    <article className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] font-sans flex flex-col animate-fade-in">
      {/* Header & Identity Card */}
      <header className="relative w-full overflow-hidden border-b border-[var(--border-primary)]">
        <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
          {hasCover ? (
            <>
              <img
                src={cdnFromUrl(partner.backgroundImage!, 'w_1400')}
                alt=""
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, var(--bg-primary) 10%, color-mix(in oklab, var(--bg-primary) 58%, transparent) 60%, color-mix(in oklab, var(--bg-primary) 24%, transparent) 100%)',
                }}
              />
            </>
          ) : (
            <div
              className="w-full h-full"
              style={{
                background:
                  'radial-gradient(900px 360px at 14% 0%, color-mix(in oklab, var(--accent-primary) 14%, transparent), transparent 68%), linear-gradient(to bottom, color-mix(in oklab, var(--bg-secondary) 70%, transparent), var(--bg-primary))',
              }}
            />
          )}
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-8 md:pt-8 md:pb-10">
          <div className={`flex flex-wrap items-center justify-between gap-3 ${hasCover ? 'mb-24 md:mb-32' : 'mb-6'}`}>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[var(--bg-card)] border border-[var(--border-primary)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--hero-accent)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path fillRule="evenodd" d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
              <span className="text-sm font-bold">{t('app.back')}</span>
            </button>

            <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
              <Link
                to="/"
                className="hover:text-[var(--hero-accent)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded"
              >
                {t('common.home')}
              </Link>
              <span aria-hidden="true">/</span>
              <span>{t('workflow.partners.title')}</span>
              <span aria-hidden="true">/</span>
              <span className="text-[var(--text-primary)] font-semibold truncate max-w-[220px]" aria-current="page">
                {partner.companyName}
              </span>
            </nav>
          </div>

          <div
            className="rounded-2xl border border-[var(--border-primary)] p-5 sm:p-6 md:p-7 backdrop-blur-md"
            style={{ backgroundColor: 'color-mix(in oklab, var(--bg-primary) 90%, transparent)' }}
          >
            <div className="flex flex-col md:flex-row gap-5 md:gap-6 items-start md:items-center">
              <div className="w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 shrink-0 rounded-2xl bg-white border border-[var(--border-primary)] flex items-center justify-center overflow-hidden p-2.5">
                {partner.logo?.startsWith('http') ? (
                  <img
                    src={cdnFromUrl(partner.logo, 'w_320')}
                    alt={partner.companyName}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-3xl font-black text-slate-900 select-none" aria-hidden="true">
                    {initials}
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="px-2.5 py-1 bg-[var(--bg-secondary)] border border-[var(--border-primary)] rounded-lg text-[var(--text-secondary)] text-xs font-semibold">
                    {partnerTypeLabel}
                  </span>
                  {partner.featured && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/10 dark:bg-cyan-400/10 border border-sky-600/25 dark:border-cyan-400/30 text-sky-800 dark:text-cyan-300 text-xs font-semibold">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" /></svg>
                      {t('workflow.partners.verified')}
                    </span>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-[var(--text-primary)] leading-tight">
                  {partner.companyName}
                </h1>

                {partner.address && (
                  <p className="mt-2 flex items-start gap-1.5 text-sm text-[var(--text-secondary)]">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0 mt-0.5 text-[var(--hero-accent)]" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                    </svg>
                    <span>{partner.address}</span>
                  </p>
                )}
              </div>

              {(connectHref || (websiteHref && !isExternalConnect)) && (
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 w-full md:w-auto shrink-0">
                  {connectHref && (
                    <a
                      href={connectHref}
                      {...(isExternalConnect ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                      className="inline-flex items-center justify-center gap-2 whitespace-nowrap flex-1 md:flex-initial min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--hero-accent)] text-[var(--hero-on-accent)] text-sm font-bold hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                    >
                      {t('workflow.partners.details.connect')}
                    </a>
                  )}
                  {websiteHref && !isExternalConnect && (
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap flex-1 md:flex-initial min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-primary)] text-[var(--text-primary)] text-sm font-semibold hover:border-[var(--accent-primary)] hover:text-[var(--hero-accent)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                    >
                      <span>{t('workflow.partners.details.visitWebsite')}</span>
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M7 17L17 7M9 7h8v8" />
                      </svg>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 md:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Info Column */}
          <div className="lg:col-span-8 space-y-6">
            {/* About */}
            <section className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-2xl p-6 sm:p-8">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] pb-3 mb-5 border-b border-[var(--border-primary)]">
                {t('workflow.partners.details.about')}
              </h2>
              <div className="max-w-[68ch] space-y-4 text-[15px] sm:text-base leading-7 text-[var(--text-secondary)]">
                {descriptionBlocks.map((block, idx) => {
                  if (block.type === 'heading') {
                    return (
                      <h3 key={idx} className="pt-3 text-sm sm:text-base font-bold text-[var(--text-primary)] tracking-tight">
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === 'list') {
                    return (
                      <ul key={idx} role="list" className="space-y-2.5 pl-1">
                        {block.items.map((item, itemIdx) => (
                          <li key={itemIdx} className="flex items-start gap-3">
                            <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--hero-accent)]" aria-hidden="true" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    );
                  }
                  return <p key={idx}>{block.text}</p>;
                })}
              </div>
            </section>

            {/* Key Projects */}
            {hasProjects && (
              <section className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-2xl p-6 sm:p-8">
                <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] pb-3 mb-5 border-b border-[var(--border-primary)]">
                  {t('workflow.partners.details.projects')}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {partner.keyProjects!.map((project, idx) => (
                    <div key={idx} className="rounded-xl overflow-hidden border border-[var(--border-primary)]">
                      {project.image && (
                        <div className="aspect-video overflow-hidden">
                          <img
                            src={cdnFromUrl(project.image, 'w_640')}
                            alt={`${partner.companyName} ${idx + 1}`}
                            className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                            loading="lazy"
                            decoding="async"
                          />
                        </div>
                      )}
                      {(project.description?.vi || project.description?.en) && (
                        <div className="p-3.5 bg-[var(--bg-secondary)]">
                          <p className="text-sm text-[var(--text-secondary)] whitespace-pre-line">
                            {project.description?.[language] || project.description?.vi || project.description?.en}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Right Sidebar */}
          <aside className="lg:col-span-4 space-y-6 lg:sticky lg:top-24">
            {/* Contact Info */}
            {hasContact && (
              <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-2xl p-6">
                <h2 className="text-lg font-bold text-[var(--text-primary)] mb-4">
                  {t('workflow.partners.contact')}
                </h2>
                <ul role="list" className="space-y-4 text-sm">
                  {emailTrimmed && (
                    <li className="flex items-start gap-3">
                      <div className="w-9 h-9 shrink-0 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] flex items-center justify-center text-[var(--hero-accent)]">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" /><path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" /></svg>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-[var(--text-secondary)]">
                          {t('workflow.partners.details.email')}
                        </span>
                        {emailHref ? (
                          <a
                            href={`mailto:${emailHref}`}
                            className="block text-[var(--text-primary)] font-medium hover:text-[var(--hero-accent)] hover:underline transition-colors break-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded"
                          >
                            {emailHref}
                          </a>
                        ) : (
                          <span className="block text-[var(--text-primary)] font-medium break-all">
                            {emailTrimmed}
                          </span>
                        )}
                      </div>
                    </li>
                  )}
                  {partner.phone && (
                    <li className="flex items-start gap-3">
                      <div className="w-9 h-9 shrink-0 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] flex items-center justify-center text-[var(--hero-accent)]">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" /></svg>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-[var(--text-secondary)]">
                          {t('workflow.partners.details.phone')}
                        </span>
                        {phoneHref ? (
                          <a
                            href={`tel:${phoneHref}`}
                            className="block text-[var(--text-primary)] font-medium hover:text-[var(--hero-accent)] hover:underline transition-colors tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded"
                          >
                            {partner.phone}
                          </a>
                        ) : (
                          <span className="block text-[var(--text-primary)] font-medium tabular-nums">
                            {partner.phone}
                          </span>
                        )}
                      </div>
                    </li>
                  )}
                  {websiteHref && (
                    <li className="flex items-start gap-3">
                      <div className="w-9 h-9 shrink-0 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] flex items-center justify-center text-[var(--hero-accent)]">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M12.586 4.586a2 2 0 112.828 2.828l-3 3a2 2 0 01-2.828 0 1 1 0 00-1.414 1.414 4 4 0 005.656 0l3-3a4 4 0 00-5.656-5.656l-1.5 1.5a1 1 0 101.414 1.414l1.5-1.5zm-5 5a2 2 0 012.828 0 1 1 0 101.414-1.414 4 4 0 00-5.656 0l-3 3a4 4 0 105.656 5.656l1.5-1.5a1 1 0 10-1.414-1.414l-1.5 1.5a2 2 0 11-2.828-2.828l3-3z" clipRule="evenodd" /></svg>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-[var(--text-secondary)]">
                          {t('workflow.partners.details.website')}
                        </span>
                        <a
                          href={websiteHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-[var(--text-primary)] font-medium hover:text-[var(--hero-accent)] hover:underline transition-colors break-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] rounded"
                        >
                          {websiteDisplay}
                        </a>
                      </div>
                    </li>
                  )}
                  {partner.address && (
                    <li className="flex items-start gap-3">
                      <div className="w-9 h-9 shrink-0 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] flex items-center justify-center text-[var(--hero-accent)]">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                          <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                        </svg>
                      </div>
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-[var(--text-secondary)]">
                          {t('workflow.partners.details.address')}
                        </span>
                        <p className="text-[var(--text-primary)] font-medium leading-snug">{partner.address}</p>
                      </div>
                    </li>
                  )}
                </ul>
              </div>
            )}

            {/* Services */}
            {hasServices && (
              <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-2xl p-6">
                <h2 className="text-lg font-bold text-[var(--text-primary)] mb-4">
                  {t('workflow.partners.details.services')}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {partner.services!.map((service, idx) => (
                    <span
                      key={idx}
                      className="px-3 py-1 bg-[var(--bg-secondary)] text-[var(--text-secondary)] rounded-lg text-sm border border-[var(--border-primary)]"
                    >
                      {service}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Social Links */}
            {hasSocialLinks && (
              <div className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-2xl p-6">
                <h2 className="text-lg font-bold text-[var(--text-primary)] mb-4">
                  {t('workflow.partners.details.socialLinks')}
                </h2>
                <div className="flex gap-3">
                  {facebookHref && (
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Facebook"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--hero-accent)] hover:border-[var(--accent-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                    >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
                    </a>
                  )}
                  {linkedinHref && (
                    <a
                      href={linkedinHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="LinkedIn"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--hero-accent)] hover:border-[var(--accent-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                    >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
                    </a>
                  )}
                  {twitterHref && (
                    <a
                      href={twitterHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="X (Twitter)"
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--hero-accent)] hover:border-[var(--accent-primary)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                    >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                    </a>
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </article>
  );
};

export default PartnerProfileViewer;
