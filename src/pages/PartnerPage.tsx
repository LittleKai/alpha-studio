import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import PartnerProfileViewer from '../components/viewers/PartnerProfileViewer';
import SEOHead from '../components/ui/SEOHead';
import { useTranslation } from '../i18n/context';
import { getPartnerBySlug } from '../services/partnerService';
import type { Partner } from '../services/partnerService';
import { buildBreadcrumbJsonLd, buildSeoDescription, SITE_URL } from '../utils/seoMeta';
import { normalizeWebsiteUrl } from '../utils/partnerDescription';

const PartnerPage: React.FC = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { t, language } = useTranslation();
    const [partner, setPartner] = useState<Partner | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (!id) {
            setPartner(null);
            setError(true);
            setLoading(false);
            return;
        }

        let active = true;
        setLoading(true);

        const fetchPartner = async () => {
            try {
                const response = await getPartnerBySlug(id);
                if (!active) return;
                if (response.success && response.data) {
                    setPartner(response.data);
                    setError(false);
                } else {
                    setPartner(null);
                    setError(true);
                }
            } catch {
                if (!active) return;
                setPartner(null);
                setError(true);
            } finally {
                if (active) setLoading(false);
            }
        };

        fetchPartner();
        return () => {
            active = false;
        };
    }, [id]);

    const handleBack = () => {
        if ((window.history.state?.idx ?? 0) > 0) {
            navigate(-1);
        } else {
            navigate('/');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)] px-4" aria-busy="true">
                <div className="flex flex-col items-center gap-4">
                    <div
                        className="w-10 h-10 border-4 border-[var(--border-primary)] border-t-[var(--accent-primary)] rounded-full animate-spin"
                        aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-[var(--text-secondary)]">
                        {t('workflow.partners.details.loading')}
                    </p>
                </div>
            </div>
        );
    }

    if (error || !partner) {
        return (
            <>
                <SEOHead
                    title={t('workflow.partners.details.notFoundTitle')}
                    description={t('workflow.partners.details.notFoundDesc')}
                    path={id ? `/partners/${id}` : '/partners'}
                    noindex
                />
                <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)] px-4">
                    <div className="max-w-md text-center space-y-4">
                        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
                            {t('workflow.partners.details.notFoundTitle')}
                        </h1>
                        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('workflow.partners.details.notFoundDesc')}
                        </p>
                        <button
                            type="button"
                            onClick={() => navigate('/')}
                            className="inline-flex items-center justify-center min-h-[44px] py-2.5 px-6 bg-[var(--hero-accent)] text-[var(--hero-on-accent)] text-sm font-bold rounded-xl hover:opacity-95 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)]"
                        >
                            {t('common.notFound.goHome')}
                        </button>
                    </div>
                </div>
            </>
        );
    }

    const partnerPath = `/partners/${partner.slug || id}`;
    const rawDesc = partner.description?.[language] || partner.description?.vi || partner.description?.en || '';
    const seoDesc = buildSeoDescription('', rawDesc, partner.companyName);
    const websiteUrl = normalizeWebsiteUrl(partner.website);
    const ogImage = partner.backgroundImage || (partner.logo?.startsWith('http') ? partner.logo : undefined);

    const orgJsonLd: Record<string, unknown> = {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: partner.companyName,
        url: websiteUrl || `${SITE_URL}${partnerPath}`,
        ...(partner.logo?.startsWith('http') ? { logo: partner.logo } : {}),
        ...(partner.email ? { email: partner.email } : {}),
        ...(partner.phone ? { telephone: partner.phone } : {}),
        ...(partner.address ? { address: { '@type': 'PostalAddress', streetAddress: partner.address } } : {}),
    };

    const breadcrumbJsonLd = buildBreadcrumbJsonLd([
        { name: t('common.home'), path: '/' },
        { name: t('workflow.partners.title'), path: '/#partners' },
        { name: partner.companyName, path: partnerPath },
    ]);

    return (
        <>
            <SEOHead
                title={partner.companyName}
                description={seoDesc}
                ogImage={ogImage}
                path={partnerPath}
                jsonLd={[orgJsonLd, breadcrumbJsonLd]}
            />
            <PartnerProfileViewer partner={partner} onBack={handleBack} />
        </>
    );
};

export default PartnerPage;
