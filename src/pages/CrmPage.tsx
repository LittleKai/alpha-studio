import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from '../i18n/context';
import { useAuth } from '../auth/context';
import {
    getCrmSubscription,
    createCrmCheckout,
    listCrmBillingOrders,
    getLatestCrmRelease,
    formatCurrency,
    type CrmSubscription,
    type CrmBillingOrder,
    type CrmReleaseInfo,
} from '../services/crmService';
import { trackToolDownload } from '../services/toolDownloadService';
import {
    CRM_MONTHLY_RENEWAL_PLAN,
    buildRenewalConfirmationDetails,
} from './crmSubscriptionRenewal';
import StudioBackButton from '../components/studio/StudioBackButton';
import SEOHead from '../components/ui/SEOHead';
import { buildBreadcrumbJsonLd } from '../utils/seoMeta';

const Login = lazy(() => import('../components/ui/Login'));

const CRM_FALLBACK_RELEASE: CrmReleaseInfo = {
    version: '0.6.0',
    windowsInstallerUrl: 'https://download.giaiphapsangtao.com/file/alpha-studio/crm-app/releases/alpha-crm-windows-v0.6.0.zip',
    androidApkUrl: 'https://download.giaiphapsangtao.com/file/alpha-studio/crm-app/releases/alpha-crm-v0.6.0.apk',
    publishedAt: '2026-12-27T00:00:00.000Z',
};

const SHOTS = [
    {
        src: '/images/crm/crm-dashboard.webp',
        tabKey: 'studio.hub.cards.crm.page.shotTab1',
        captionKey: 'studio.hub.cards.crm.page.shot1',
    },
    {
        src: '/images/crm/crm-live-chat.webp',
        tabKey: 'studio.hub.cards.crm.page.shotTab2',
        captionKey: 'studio.hub.cards.crm.page.shot2',
    },
    {
        src: '/images/crm/crm-customers.webp',
        tabKey: 'studio.hub.cards.crm.page.shotTab3',
        captionKey: 'studio.hub.cards.crm.page.shot3',
    },
    {
        src: '/images/crm/crm-chatbot.webp',
        tabKey: 'studio.hub.cards.crm.page.shotTab4',
        captionKey: 'studio.hub.cards.crm.page.shot4',
    },
    {
        src: '/images/crm/crm-workflows.webp',
        tabKey: 'studio.hub.cards.crm.page.shotTab5',
        captionKey: 'studio.hub.cards.crm.page.shot5',
    },
];

const INTEGRATED_CHANNELS = [
    { vi: 'Zalo Cá nhân', en: 'Zalo Personal' },
    { vi: 'Zalo OA', en: 'Zalo OA' },
    { vi: 'Facebook Messenger', en: 'Facebook Messenger' },
    { vi: 'TikTok', en: 'TikTok' },
    { vi: 'Instagram', en: 'Instagram' },
    { vi: 'WhatsApp Business', en: 'WhatsApp Business' },
    { vi: 'Telegram', en: 'Telegram' },
    { vi: 'Webchat', en: 'Webchat' },
    { vi: 'Email IMAP/SMTP', en: 'Email IMAP/SMTP' },
    { vi: 'Workflow n8n', en: 'Workflow n8n' },
];

interface CrmProductSelection {
    id: string;
    name: string;
    priceVnd: number;
    priceCredits: number;
    type: 'plan' | 'addon';
}

interface CapabilityCardProps {
    title: string;
    description: string;
    tone: string;
    titleColor?: string;
    icon: React.ReactNode;
}

const formatReleaseDate = (value: string, locale: string): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(locale);
};

const formatFileSize = (bytes?: number): string => {
    if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatCountdown = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const CapabilityCard: React.FC<CapabilityCardProps> = ({ title, description, tone, titleColor, icon }) => (
    <article className="glass-card rounded-2xl p-5 relative overflow-hidden group hover:-translate-y-1 transition-all duration-300">
        <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${tone}`}>
            {icon}
        </div>
        <h3 className={`text-base font-black ${titleColor || 'text-[var(--text-primary)]'}`}>{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>
    </article>
);

const CrmPage: React.FC = () => {
    const { t, language } = useTranslation();
    const { user, isAuthenticated, refreshUser } = useAuth();
    const { hash } = useLocation();
    const locale = language === 'vi' ? 'vi-VN' : 'en-US';

    // Release state
    const [release, setRelease] = useState<CrmReleaseInfo>(CRM_FALLBACK_RELEASE);
    const [releaseLoading, setReleaseLoading] = useState(true);
    const [releaseError, setReleaseError] = useState(false);

    // Slideshow & native <dialog> lightbox state
    const [slide, setSlide] = useState(0);
    const zoomDialogRef = useRef<HTMLDialogElement | null>(null);

    // Subscription & billing state
    const [sub, setSub] = useState<CrmSubscription | null>(null);
    const [orders, setOrders] = useState<CrmBillingOrder[]>([]);
    const [subLoading, setSubLoading] = useState(false);
    const [ordersLoading, setOrdersLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Auth & checkout modal state
    const [showLoginDialog, setShowLoginDialog] = useState(false);
    const [pendingProduct, setPendingProduct] = useState<CrmProductSelection | null>(null);
    const [showRenewalConfirmModal, setShowRenewalConfirmModal] = useState(false);
    const [showCheckoutModal, setShowCheckoutModal] = useState(false);
    const [selectedProduct, setSelectedProduct] = useState<CrmProductSelection | null>(null);
    const [checkoutResponse, setCheckoutResponse] = useState<{
        order: CrmBillingOrder;
        qrCodeUrl?: string;
        bankInfo?: { bankName?: string; accountHolder?: string; accountNumber?: string };
    } | null>(null);
    const [copiedCode, setCopiedCode] = useState(false);
    const [countdown, setCountdown] = useState(5 * 60);
    const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const goPrev = useCallback(() => setSlide((i) => (i - 1 + SHOTS.length) % SHOTS.length), []);
    const goNext = useCallback(() => setSlide((i) => (i + 1) % SHOTS.length), []);

    const openZoomDialog = useCallback(() => {
        const dialog = zoomDialogRef.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
        }
    }, []);

    const closeZoomDialog = useCallback(() => {
        const dialog = zoomDialogRef.current;
        if (dialog && dialog.open) {
            dialog.close();
        }
    }, []);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'ArrowLeft') goPrev();
            if (e.key === 'ArrowRight') goNext();
            if (e.key === 'Escape') {
                setShowRenewalConfirmModal(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [goPrev, goNext]);

    // Fallback light-dismiss for browsers without <dialog closedby="any"> (e.g. Safari)
    useEffect(() => {
        const dialog = zoomDialogRef.current;
        if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

        const isOutside = (e: PointerEvent) => {
            const rect = dialog.getBoundingClientRect();
            return (
                e.clientX < rect.left ||
                e.clientX > rect.right ||
                e.clientY < rect.top ||
                e.clientY > rect.bottom
            );
        };

        let pressedOutside = false;
        const onPointerDown = (e: PointerEvent) => {
            pressedOutside = isOutside(e);
        };
        const onPointerUp = (e: PointerEvent) => {
            if (pressedOutside && isOutside(e)) {
                dialog.close();
            }
        };

        dialog.addEventListener('pointerdown', onPointerDown);
        dialog.addEventListener('pointerup', onPointerUp);
        return () => {
            dialog.removeEventListener('pointerdown', onPointerDown);
            dialog.removeEventListener('pointerup', onPointerUp);
        };
    }, []);

    // Smooth scroll to anchor when redirected from /studio/crm/subscription -> /studio/crm#subscription
    useEffect(() => {
        if (!hash) return;
        const targetId = hash.replace(/^#/, '');
        const id = requestAnimationFrame(() => {
            document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
        return () => cancelAnimationFrame(id);
    }, [hash]);

    useEffect(() => {
        return () => {
            if (countdownRef.current) clearInterval(countdownRef.current);
        };
    }, []);

    const loadRelease = useCallback(async () => {
        try {
            setReleaseLoading(true);
            setReleaseError(false);
            const data = await getLatestCrmRelease();
            setRelease(data || CRM_FALLBACK_RELEASE);
        } catch (err) {
            console.error('Failed to load CRM release metadata:', err);
            setRelease(CRM_FALLBACK_RELEASE);
            setReleaseError(true);
        } finally {
            setReleaseLoading(false);
        }
    }, []);

    const loadSubscription = useCallback(async () => {
        if (!isAuthenticated) {
            setSub(null);
            setSubLoading(false);
            return;
        }
        try {
            setSubLoading(true);
            setSub(await getCrmSubscription());
        } catch (err) {
            console.error('Failed to load CRM subscription status:', err);
        } finally {
            setSubLoading(false);
        }
    }, [isAuthenticated]);

    const loadOrders = useCallback(async () => {
        if (!isAuthenticated) {
            setOrders([]);
            setOrdersLoading(false);
            return;
        }
        try {
            setOrdersLoading(true);
            setOrders(await listCrmBillingOrders());
        } catch (err: any) {
            console.error('Failed to load CRM billing orders:', err);
            setError(err?.message || t('studio.hub.cards.crm.subscription.loadError'));
        } finally {
            setOrdersLoading(false);
        }
    }, [isAuthenticated, t]);

    useEffect(() => {
        loadRelease();
    }, [loadRelease]);

    useEffect(() => {
        if (isAuthenticated) {
            setError(null);
            loadSubscription();
            loadOrders();
        } else {
            setSub(null);
            setOrders([]);
        }
    }, [isAuthenticated, loadSubscription, loadOrders]);

    const startCountdown = useCallback(() => {
        if (countdownRef.current) clearInterval(countdownRef.current);
        setCountdown(5 * 60);
        countdownRef.current = setInterval(() => {
            setCountdown((prev) => {
                if (prev <= 1) {
                    if (countdownRef.current) clearInterval(countdownRef.current);
                    setShowCheckoutModal(false);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
    }, []);

    const openProductFlow = useCallback((product: CrmProductSelection) => {
        setSelectedProduct(product);
        setCheckoutResponse(null);
        setError(null);
        if (product.id === CRM_MONTHLY_RENEWAL_PLAN.productId) {
            setShowRenewalConfirmModal(true);
            return;
        }
        setShowCheckoutModal(true);
    }, []);

    const handleSelectProduct = useCallback((product: CrmProductSelection) => {
        if (!isAuthenticated) {
            setPendingProduct(product);
            setShowLoginDialog(true);
            return;
        }
        openProductFlow(product);
    }, [isAuthenticated, openProductFlow]);

    const handleLoginSuccess = useCallback(() => {
        setShowLoginDialog(false);
        if (pendingProduct) {
            const product = pendingProduct;
            setPendingProduct(null);
            openProductFlow(product);
        }
    }, [pendingProduct, openProductFlow]);

    const handleContinueRenewalCheckout = () => {
        setShowRenewalConfirmModal(false);
        setShowCheckoutModal(true);
    };

    const handleCheckout = async (method: 'credit' | 'bank_transfer') => {
        if (!selectedProduct) return;
        setActionLoading(method);
        setError(null);

        try {
            const balanceCredits = Number(user?.balance || 0);
            if (
                method === 'credit' &&
                selectedProduct.id === CRM_MONTHLY_RENEWAL_PLAN.productId &&
                balanceCredits < selectedProduct.priceCredits
            ) {
                throw new Error(
                    t('studio.hub.cards.crm.subscription.renewInsufficientCredits')
                        .replace('{{missing}}', String(selectedProduct.priceCredits - balanceCredits)),
                );
            }

            const res = await createCrmCheckout({
                productId: selectedProduct.id,
                paymentMethod: method,
            });
            setCheckoutResponse(res);

            if (method === 'credit') {
                setShowCheckoutModal(false);
                setSelectedProduct(null);
                setCheckoutResponse(null);
                refreshUser();
                loadOrders();
                loadSubscription();
            } else {
                startCountdown();
            }
        } catch (err: any) {
            setError(err?.message || t('studio.hub.cards.crm.subscription.checkoutError'));
        } finally {
            setActionLoading(null);
        }
    };

    const copyToClipboard = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedCode(true);
            setTimeout(() => setCopiedCode(false), 2000);
        } catch {
            // Fallback silent ignore if clipboard blocked
        }
    };

    const closeCheckout = () => {
        if (countdownRef.current) clearInterval(countdownRef.current);
        setShowCheckoutModal(false);
        setSelectedProduct(null);
        setCheckoutResponse(null);
        setCopiedCode(false);
        if (isAuthenticated) {
            loadOrders();
            loadSubscription();
        }
    };

    const scrollToSection = (id: string) => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    // Derived release strings
    const publishedDate = formatReleaseDate(release.publishedAt, locale);
    const windowsSizeLabel = formatFileSize(release.windowsSize);
    const releaseMeta = [
        t('studio.hub.cards.crm.page.releaseVersion').replace('{{version}}', release.version),
        publishedDate ? t('studio.hub.cards.crm.page.releaseDate').replace('{{date}}', publishedDate) : '',
        windowsSizeLabel || '',
        t('studio.hub.cards.crm.page.betaBadge'),
    ].filter(Boolean).join(' · ');

    // Derived subscription metrics (safe against NaN)
    const isTrial = sub?.entitlementType === 'trial' || sub?.plan === 'crm_trial';
    const includedLimit = Number((sub?.includedAiLimit ?? 0).toFixed(2));
    const includedUsed = Number((sub?.includedAiUsed ?? 0).toFixed(2));
    const extraAi = Number((sub?.extraAiRemaining ?? 0).toFixed(2));
    const includedRemaining = Number(Math.max(0, includedLimit - includedUsed).toFixed(2));
    const totalRemaining = Number((includedRemaining + extraAi).toFixed(2));
    const includedPct = includedLimit > 0 ? Math.min(100, (includedUsed / includedLimit) * 100) : 0;
    const userCreditBalance = Number(user?.balance || 0);
    const renewalDetails = buildRenewalConfirmationDetails(userCreditBalance);

    const baseGridBtnClass = 'inline-flex w-full min-h-[52px] items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2';
    const windowsBtnClass = `${baseGridBtnClass} justify-between bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-600 hover:to-blue-600 text-white shadow-md shadow-sky-900/15 focus-visible:outline-sky-500`;
    const androidBtnClass = `${baseGridBtnClass} justify-between border border-[var(--border-primary)] bg-[var(--bg-card)] hover:border-emerald-500 text-[var(--text-primary)] shadow-sm focus-visible:outline-emerald-500`;
    const pricingBtnClass = `${baseGridBtnClass} sm:col-span-2 justify-center bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 text-white shadow-md shadow-emerald-900/15 focus-visible:outline-emerald-500 cursor-pointer`;

    const monthlyPlanSelection: CrmProductSelection = {
        id: CRM_MONTHLY_RENEWAL_PLAN.productId,
        name: t('studio.hub.cards.crm.subscription.monthlyPlanName'),
        priceVnd: CRM_MONTHLY_RENEWAL_PLAN.priceVnd,
        priceCredits: CRM_MONTHLY_RENEWAL_PLAN.priceCredits,
        type: 'plan',
    };

    const addonPacks: Array<{
        product: CrmProductSelection;
        amountLabel: string;
        priceVndDisplay: string;
        priceCreditsDisplay: string;
        descKey: string;
        popular?: boolean;
        accentTone: string;
        titleColor: string;
    }> = [
        {
            product: {
                id: 'crm_ai_pack_100',
                name: t('studio.hub.cards.crm.subscription.addonPack100Name'),
                priceVnd: 50000,
                priceCredits: 5000,
                type: 'addon',
            },
            amountLabel: '5.000 Cr',
            priceVndDisplay: '50.000',
            priceCreditsDisplay: '5.000',
            descKey: 'studio.hub.cards.crm.subscription.addonPack100Desc',
            accentTone: 'bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-300 shadow-sm',
            titleColor: 'text-sky-700 dark:text-sky-300',
        },
        {
            product: {
                id: 'crm_ai_pack_500',
                name: t('studio.hub.cards.crm.subscription.addonPack500Name'),
                priceVnd: 200000,
                priceCredits: 20000,
                type: 'addon',
            },
            amountLabel: '22.000 Cr',
            priceVndDisplay: '200.000',
            priceCreditsDisplay: '20.000',
            descKey: 'studio.hub.cards.crm.subscription.addonPack500Desc',
            popular: true,
            accentTone: 'bg-blue-500/10 border border-blue-500/25 text-blue-700 dark:text-blue-300 shadow-sm',
            titleColor: 'text-blue-700 dark:text-blue-300',
        },
        {
            product: {
                id: 'crm_ai_pack_1000',
                name: t('studio.hub.cards.crm.subscription.addonPack1000Name'),
                priceVnd: 350000,
                priceCredits: 35000,
                type: 'addon',
            },
            amountLabel: '40.000 Cr',
            priceVndDisplay: '350.000',
            priceCreditsDisplay: '35.000',
            descKey: 'studio.hub.cards.crm.subscription.addonPack1000Desc',
            accentTone: 'bg-teal-500/10 border border-teal-500/20 text-teal-700 dark:text-teal-300 shadow-sm',
            titleColor: 'text-teal-700 dark:text-teal-300',
        },
    ];

    const proofPills = [
        {
            label: t('studio.hub.cards.crm.page.pillLocal'),
            tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
            icon: (
                <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                </svg>
            ),
        },
        {
            label: t('studio.hub.cards.crm.page.pillChannels'),
            tone: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
            icon: (
                <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
            ),
        },
        {
            label: t('studio.hub.cards.crm.page.pillAi'),
            tone: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
            icon: (
                <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
            ),
        },
        {
            label: t('studio.hub.cards.crm.page.pillSecurity'),
            tone: 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300',
            icon: (
                <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
            ),
        },
    ];

    const privacyPillars = [
        {
            title: t('studio.hub.cards.crm.page.privacy1Title'),
            desc: t('studio.hub.cards.crm.page.privacy1Desc'),
            tone: 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 shadow-sm',
            titleColor: 'text-emerald-700 dark:text-emerald-400',
            icon: (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                </svg>
            ),
        },
        {
            title: t('studio.hub.cards.crm.page.privacy2Title'),
            desc: t('studio.hub.cards.crm.page.privacy2Desc'),
            tone: 'bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-400 shadow-sm',
            titleColor: 'text-sky-700 dark:text-sky-400',
            icon: (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
            ),
        },
        {
            title: t('studio.hub.cards.crm.page.privacy3Title'),
            desc: t('studio.hub.cards.crm.page.privacy3Desc'),
            tone: 'bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-400 shadow-sm',
            titleColor: 'text-indigo-700 dark:text-indigo-400',
            icon: (
                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
            ),
        },
    ];

    const compareRows = [1, 2, 3, 4, 5, 6].map((idx) => ({
        criteria: t(`studio.hub.cards.crm.page.compareRow${idx}Criteria`),
        alpha: t(`studio.hub.cards.crm.page.compareRow${idx}Alpha`),
        other: t(`studio.hub.cards.crm.page.compareRow${idx}Other`),
    }));

    const colAlphaLabel = t('studio.hub.cards.crm.page.compareColAlpha');
    const colOtherLabel = t('studio.hub.cards.crm.page.compareColOther');

    const timelineSteps = [
        {
            title: t('studio.hub.cards.crm.subscription.timelineStep1Title'),
            desc: t('studio.hub.cards.crm.subscription.timelineStep1Desc'),
        },
        {
            title: t('studio.hub.cards.crm.subscription.timelineStep2Title'),
            desc: t('studio.hub.cards.crm.subscription.timelineStep2Desc'),
        },
        {
            title: t('studio.hub.cards.crm.subscription.timelineStep3Title'),
            desc: t('studio.hub.cards.crm.subscription.timelineStep3Desc'),
        },
        {
            title: t('studio.hub.cards.crm.subscription.timelineStep4Title'),
            desc: t('studio.hub.cards.crm.subscription.timelineStep4Desc'),
        },
    ];

    const windowsIcon = (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M3 5.55 10.35 4.5v7.1H3V5.55zm8.25-1.18L21 3v8.6h-9.75V4.37zM3 12.4h7.35v7.1L3 18.45V12.4zm8.25 0H21V21l-9.75-1.37V12.4z" />
        </svg>
    );

    const androidIcon = (
        <svg className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M17.523 15.3l1.816 3.146a.5.5 0 01-.173.682.5.5 0 01-.682-.172L16.63 15.75c-1.42.617-2.992.95-4.63.95s-3.21-.333-4.63-.95L5.516 18.8a.5.5 0 01-.682.173.5.5 0 01-.173-.682l1.816-3.146C3.722 13.784 2 11.082 2 8h20c0 3.082-1.722 5.784-4.477 7.3zM7 6a1 1 0 100-2 1 1 0 000 2zm10 0a1 1 0 100-2 1 1 0 000 2z" />
        </svg>
    );

    return (
        <div className="min-h-[calc(100vh-80px)] bg-[var(--bg-primary)] text-[var(--text-primary)] relative overflow-x-clip">
            <SEOHead
                title="Alpha CRM"
                description={t('studio.hub.cards.crm.desc')}
                path="/studio/crm"
                jsonLd={[
                    {
                        '@context': 'https://schema.org',
                        '@type': 'SoftwareApplication',
                        name: 'Alpha CRM',
                        applicationCategory: 'BusinessApplication',
                        operatingSystem: 'Windows, Android',
                        softwareVersion: release.version,
                        url: 'https://giaiphapsangtao.com/studio/crm',
                    },
                    buildBreadcrumbJsonLd([
                        { name: t('common.home'), path: '/' },
                        { name: 'Studio', path: '/studio' },
                        { name: 'Alpha CRM', path: '/studio/crm' },
                    ]),
                ]}
            />

            <style dangerouslySetInnerHTML={{ __html: `
                .crm-title-gradient {
                    background: linear-gradient(135deg, #ffffff 18%, #38bdf8 58%, #34d399 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                }
                html[data-theme="light"] .crm-title-gradient {
                    background: linear-gradient(135deg, #0f172a 18%, #0284c7 58%, #059669 100%);
                    -webkit-background-clip: text;
                    -webkit-text-fill-color: transparent;
                    background-clip: text;
                }
                .ambient-sky-crm-glow {
                    background: radial-gradient(circle, rgba(14, 165, 233, 0.13) 0%, transparent 70%);
                }
                .ambient-emerald-crm-glow {
                    background: radial-gradient(circle, rgba(16, 185, 129, 0.11) 0%, transparent 70%);
                }
                .crm-pill-list {
                    display: flex;
                    flex-wrap: wrap;
                    flex-wrap: balance;
                }
                .crm-lightbox:modal {
                    overscroll-behavior: contain;
                    margin: auto;
                    padding: 0;
                    border: none;
                    background: transparent;
                    max-width: min(92vw, 1180px);
                    max-width: min(92dvw, 1180px);
                    max-height: 92vh;
                    max-height: 92dvh;
                    overflow: visible;
                }
                .crm-lightbox-panel {
                    max-height: 90vh;
                    max-height: 90dvh;
                }
                .crm-lightbox-img {
                    max-height: 65vh;
                    max-height: 65dvh;
                }
                .crm-lightbox::backdrop {
                    background: rgba(2, 6, 23, 0.88);
                    overflow: hidden;
                    overscroll-behavior: contain;
                }
                .crm-compare-wrap {
                    overflow-x: auto;
                    max-inline-size: 100%;
                    container-type: inline-size;
                }
                .crm-compare-table {
                    width: 100%;
                    border-collapse: separate;
                    border-spacing: 0;
                }
                @container (width < 640px) {
                    .crm-compare-table,
                    .crm-compare-table thead,
                    .crm-compare-table tbody,
                    .crm-compare-table tr,
                    .crm-compare-table th,
                    .crm-compare-table td {
                        display: block;
                    }
                    .crm-compare-table thead {
                        display: none;
                    }
                    .crm-compare-table tbody tr {
                        margin-block-end: 0.875rem;
                        border: 1px solid var(--border-primary);
                        border-radius: 0.875rem;
                        overflow: hidden;
                        background: var(--bg-card);
                    }
                    .crm-compare-table tbody th {
                        background: rgba(14, 165, 233, 0.06);
                        border-bottom: 1px solid var(--border-primary);
                        padding: 0.75rem 1rem;
                    }
                    .crm-compare-table tbody td {
                        border-bottom: 1px solid var(--border-primary);
                        padding: 0.75rem 1rem;
                    }
                    .crm-compare-table tbody td:last-child {
                        border-bottom: none;
                    }
                    .crm-compare-table td:nth-child(2)::before {
                        content: var(--label-alpha) ": ";
                        display: block;
                        font-size: 0.75rem;
                        font-weight: 700;
                        margin-block-end: 0.2rem;
                    }
                    .crm-compare-table td:nth-child(3)::before {
                        content: var(--label-other) ": ";
                        display: block;
                        font-size: 0.75rem;
                        font-weight: 700;
                        margin-block-end: 0.2rem;
                    }
                }
                @media (prefers-reduced-motion: reduce) {
                    .crm-carousel-track {
                        transition: none !important;
                    }
                }
            ` }} />

            <div className="ambient-sky-crm-glow absolute -top-24 -left-24 w-96 h-96 blur-3xl pointer-events-none rounded-full" />
            <div className="ambient-emerald-crm-glow absolute top-1/3 -right-24 w-96 h-96 blur-3xl pointer-events-none rounded-full" />

            <StudioBackButton />

            <main className="container mx-auto max-w-5xl px-4 py-12 relative z-10">
                {/* ─── 1. Hero ──────────────────────────────────────────────────── */}
                <header className="flex flex-col items-center gap-5 text-center">
                    <div className="relative group">
                        <div className="absolute inset-0 bg-sky-500/20 rounded-3xl blur-xl group-hover:bg-sky-500/30 transition-all" />
                        <img
                            src="/crm-logo.webp"
                            alt="Alpha CRM"
                            width={80}
                            height={80}
                            className="relative h-20 w-20 rounded-3xl shadow-xl shadow-sky-500/15 ring-1 ring-sky-500/25 object-contain bg-[var(--bg-card)] p-1.5 backdrop-blur-sm"
                        />
                    </div>
                    <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-sky-700 dark:text-sky-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" aria-hidden="true" />
                            {t('studio.hub.cards.crm.page.tag')}
                        </span>
                        <h1 className="mt-4 text-4xl font-black tracking-tight md:text-5xl flex items-center justify-center gap-3 flex-wrap">
                            <span className="crm-title-gradient">{t('studio.hub.cards.crm.page.title')}</span>
                            <span className="px-2.5 py-0.5 text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded uppercase tracking-wider select-none leading-normal">
                                Windows x64 · Android
                            </span>
                        </h1>
                        <p className="mx-auto mt-2.5 max-w-2xl text-lg font-bold tracking-tight text-[var(--text-primary)]">
                            {t('studio.hub.cards.crm.page.lead')}
                        </p>
                        <p className="mx-auto mt-2.5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.hub.cards.crm.page.subtitle')}
                        </p>
                    </div>

                    <ul
                        className="crm-pill-list items-center justify-center gap-2 pt-1"
                        aria-label={language === 'vi' ? 'Điểm nổi bật Alpha CRM' : 'Alpha CRM key highlights'}
                    >
                        {proofPills.map((pill) => (
                            <li
                                key={pill.label}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${pill.tone}`}
                            >
                                {pill.icon}
                                <span>{pill.label}</span>
                            </li>
                        ))}
                    </ul>
                </header>

                {/* ─── 2. Download & Action Box ─────────────────────────────────── */}
                <section className="glass-card mt-8 rounded-3xl p-6 md:p-8 border border-[var(--border-primary)] shadow-xl relative overflow-hidden">
                    <div className="absolute right-0 top-0 w-64 h-64 bg-gradient-to-br from-sky-500/10 via-emerald-500/5 to-transparent blur-2xl pointer-events-none" />

                    <div className="relative w-full rounded-xl border border-sky-500/25 bg-sky-500/5 px-4 py-2.5 text-center text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 flex flex-wrap items-center justify-center gap-2 tabular-nums">
                        <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                        <span>
                            {releaseLoading
                                ? t('studio.hub.cards.crm.page.releaseLoading')
                                : releaseMeta}
                        </span>
                        {releaseError && (
                            <button
                                type="button"
                                onClick={loadRelease}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-primary)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-bold normal-case tracking-normal text-sky-700 dark:text-sky-300 hover:border-sky-500 transition-colors cursor-pointer"
                            >
                                {t('studio.hub.cards.crm.subscription.retryBtn')}
                            </button>
                        )}
                    </div>

                    <div className="relative mt-6 grid gap-6 lg:grid-cols-12 lg:items-center">
                        <div className="lg:col-span-5">
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.75)] shrink-0" aria-hidden="true" />
                                <h2 className="text-xl font-black bg-gradient-to-r from-sky-700 to-emerald-700 dark:from-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
                                    {t('studio.hub.cards.crm.page.downloadTitle')}
                                </h2>
                            </div>
                            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                                {t('studio.hub.cards.crm.page.downloadDesc')}
                            </p>
                            <p className="mt-3 text-xs font-semibold text-sky-700 dark:text-sky-300">
                                {t('studio.hub.cards.crm.page.downloadMetaStrip')}
                            </p>
                        </div>

                        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <a
                                href={release.windowsInstallerUrl}
                                onClick={() => trackToolDownload('crm', 'windows', release.version)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`${windowsBtnClass}${!release.androidApkUrl ? ' sm:col-span-2' : ''}`}
                            >
                                <span className="flex items-center gap-2.5 whitespace-nowrap">
                                    {windowsIcon}
                                    <span>{t('studio.hub.cards.crm.page.downloadWindows')}</span>
                                </span>
                                {!releaseLoading && (
                                    <span className="text-xs font-semibold text-sky-100/95 tabular-nums shrink-0">
                                        {windowsSizeLabel || `v${release.version}`}
                                    </span>
                                )}
                            </a>

                            {release.androidApkUrl && (
                                <a
                                    href={release.androidApkUrl}
                                    onClick={() => trackToolDownload('crm', 'android', release.version)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={androidBtnClass}
                                >
                                    <span className="flex items-center gap-2.5 whitespace-nowrap">
                                        {androidIcon}
                                        <span>{t('studio.hub.cards.crm.page.downloadAndroid')}</span>
                                    </span>
                                    <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 leading-none shrink-0">
                                        {t('studio.hub.cards.crm.page.demoBadge')}
                                    </span>
                                </a>
                            )}

                            <button
                                type="button"
                                onClick={() => scrollToSection('subscription')}
                                className={pricingBtnClass}
                            >
                                <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                                </svg>
                                <span className="whitespace-nowrap">{t('studio.hub.cards.crm.page.manageSubscription')}</span>
                            </button>
                        </div>
                    </div>

                    <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-xs leading-relaxed text-sky-900 dark:text-sky-200">
                        <svg className="h-4 w-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <span>{t('studio.hub.cards.crm.page.downloadAndroidNotice')}</span>
                    </div>

                    {releaseError && (
                        <p className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
                            {t('studio.hub.cards.crm.page.releaseFallback')}
                        </p>
                    )}

                    <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                        {t('studio.hub.cards.crm.page.updateNote')}
                    </p>
                </section>

                {/* ─── 3. Screenshots Showcase (5 WebP + Tabs) ──────────────────── */}
                <section className="mt-12">
                    <h2 className="mb-2 text-center text-2xl font-black bg-gradient-to-r from-sky-700 via-blue-700 to-emerald-700 dark:from-sky-400 dark:via-blue-400 dark:to-emerald-400 bg-clip-text text-transparent">
                        {t('studio.hub.cards.crm.page.screenshotsHeading')}
                    </h2>
                    <p className="mb-5 mx-auto max-w-2xl text-center text-sm text-[var(--text-secondary)]">
                        {t('studio.hub.cards.crm.page.screenshotsDesc')}
                    </p>

                    {/* Interactive Screen Selector Tabs */}
                    <div className="mb-5 flex flex-wrap items-center justify-center gap-2" role="group" aria-label={t('studio.hub.cards.crm.page.screenshotsHeading')}>
                        {SHOTS.map((shot, i) => {
                            const active = i === slide;
                            return (
                                <button
                                    key={shot.src}
                                    type="button"
                                    onClick={() => setSlide(i)}
                                    aria-pressed={active}
                                    className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                                        active
                                            ? 'bg-gradient-to-r from-sky-700 to-blue-700 text-white border-transparent shadow-sm'
                                            : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-primary)] hover:border-sky-500 hover:text-[var(--text-primary)]'
                                    }`}
                                >
                                    {t(shot.tabKey)}
                                </button>
                            );
                        })}
                    </div>

                    <div className="glass-card overflow-hidden rounded-3xl border border-[var(--border-primary)] shadow-2xl relative">
                        <div className="relative w-full overflow-hidden bg-slate-950">
                            <div
                                className="crm-carousel-track flex transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                                style={{ transform: `translateX(-${slide * 100}%)` }}
                            >
                                {SHOTS.map((shot, i) => (
                                    <button
                                        key={shot.src}
                                        type="button"
                                        onClick={openZoomDialog}
                                        tabIndex={i === slide ? 0 : -1}
                                        aria-hidden={i !== slide}
                                        aria-label={`${t(shot.captionKey)} — ${t('studio.hub.cards.crm.page.zoomHint')}`}
                                        className="block basis-full min-w-full w-full shrink-0 aspect-[16/10] overflow-hidden p-0 border-0 bg-transparent cursor-zoom-in focus-visible:outline-2 focus-visible:outline-sky-400 focus-visible:-outline-offset-2"
                                    >
                                        <img
                                            src={shot.src}
                                            alt={t(shot.captionKey)}
                                            width={1280}
                                            height={800}
                                            className="block w-full h-full object-cover"
                                            loading={i === 0 ? 'eager' : 'lazy'}
                                            fetchPriority={i === 0 ? 'high' : 'auto'}
                                            decoding="async"
                                        />
                                    </button>
                                ))}
                            </div>

                            <button
                                type="button"
                                onClick={goPrev}
                                aria-label={t('studio.hub.cards.crm.page.prevShot')}
                                className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition hover:scale-110 hover:border-sky-400 hover:text-sky-300 cursor-pointer"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                                </svg>
                            </button>
                            <button
                                type="button"
                                onClick={goNext}
                                aria-label={t('studio.hub.cards.crm.page.nextShot')}
                                className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur-md transition hover:scale-110 hover:border-sky-400 hover:text-sky-300 cursor-pointer"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                                </svg>
                            </button>
                        </div>

                        <div className="flex flex-col gap-3 border-t border-[var(--border-primary)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between bg-[var(--bg-card)]">
                            <p className="text-sm font-medium leading-relaxed text-[var(--text-primary)]">
                                {t(SHOTS[slide].captionKey)}
                            </p>
                            <div className="flex shrink-0 items-center gap-3">
                                <button
                                    type="button"
                                    onClick={openZoomDialog}
                                    className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                                >
                                    {t('studio.hub.cards.crm.page.zoomHint')}
                                </button>
                                <span className="text-xs font-bold tabular-nums text-sky-700 dark:text-sky-400">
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
                                                    ? 'w-6 bg-gradient-to-r from-sky-500 to-emerald-500 shadow-[0_0_8px_rgba(14,165,233,0.6)]'
                                                    : 'w-2 bg-[var(--border-secondary)] hover:bg-[var(--text-tertiary)]'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ─── 4. Why Alpha CRM (Local-First + Comparison Table) ─────────── */}
                <section className="mt-12 space-y-8">
                    <div className="text-center space-y-2 max-w-3xl mx-auto">
                        <h2 className="text-2xl font-black bg-gradient-to-r from-sky-700 via-blue-700 to-emerald-700 dark:from-sky-400 dark:via-blue-400 dark:to-emerald-400 bg-clip-text text-transparent">
                            {t('studio.hub.cards.crm.page.whyHeading')}
                        </h2>
                        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                            {t('studio.hub.cards.crm.page.whyDesc')}
                        </p>
                    </div>

                    {/* 3 Privacy & AI Architecture Pillars */}
                    <div className="grid gap-5 md:grid-cols-3">
                        {privacyPillars.map((pillar) => (
                            <article
                                key={pillar.title}
                                className="glass-card rounded-2xl p-5 relative overflow-hidden group hover:-translate-y-1 transition-all duration-300"
                            >
                                <div className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${pillar.tone}`}>
                                    {pillar.icon}
                                </div>
                                <h3 className={`text-base font-black ${pillar.titleColor}`}>
                                    {pillar.title}
                                </h3>
                                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                                    {pillar.desc}
                                </p>
                            </article>
                        ))}
                    </div>

                    {/* Semantic Responsive Comparison Table */}
                    <div className="glass-card rounded-3xl p-6 md:p-8 border border-[var(--border-primary)] shadow-lg space-y-5">
                        <div className="space-y-1.5">
                            <h3 id="crm-compare-heading" className="text-xl font-black flex items-center gap-2.5">
                                <span className="w-2 h-4 rounded-full bg-gradient-to-b from-sky-500 to-emerald-500 shrink-0" aria-hidden="true" />
                                <span className="bg-gradient-to-r from-sky-700 to-emerald-700 dark:from-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
                                    {t('studio.hub.cards.crm.page.compareHeading')}
                                </span>
                            </h3>
                            <p className="text-sm text-[var(--text-secondary)]">
                                {t('studio.hub.cards.crm.page.compareDesc')}
                            </p>
                        </div>

                        <div
                            tabIndex={0}
                            role="region"
                            aria-labelledby="crm-compare-heading"
                            className="crm-compare-wrap rounded-xl"
                        >
                            <table
                                className="crm-compare-table text-sm text-left"
                                style={
                                    {
                                        '--label-alpha': JSON.stringify(colAlphaLabel),
                                        '--label-other': JSON.stringify(colOtherLabel),
                                    } as React.CSSProperties
                                }
                            >
                                <caption className="sr-only">
                                    {t('studio.hub.cards.crm.page.compareHeading')}
                                </caption>
                                <thead>
                                    <tr className="border-b border-[var(--border-primary)] bg-sky-500/[0.06]">
                                        <th scope="col" className="px-4 py-3.5 font-bold text-[var(--text-secondary)] w-[24%]">
                                            {t('studio.hub.cards.crm.page.compareColCriteria')}
                                        </th>
                                        <th scope="col" className="px-4 py-3.5 font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/[0.08] w-[42%]">
                                            {colAlphaLabel}
                                        </th>
                                        <th scope="col" className="px-4 py-3.5 font-bold text-[var(--text-secondary)] w-[34%]">
                                            {colOtherLabel}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {compareRows.map((row) => (
                                        <tr key={row.criteria} className="border-b border-[var(--border-primary)] last:border-b-0">
                                            <th scope="row" className="px-4 py-3.5 font-semibold text-[var(--text-primary)] align-top">
                                                {row.criteria}
                                            </th>
                                            <td className="px-4 py-3.5 text-[var(--text-primary)] bg-emerald-500/[0.04] align-top">
                                                <span className="inline-flex items-start gap-2">
                                                    <svg className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                                    </svg>
                                                    <span>{row.alpha}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-[var(--text-secondary)] align-top">
                                                <span className="inline-flex items-start gap-2">
                                                    <svg className="h-4 w-4 shrink-0 mt-0.5 text-[var(--text-tertiary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                                        <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                                                    </svg>
                                                    <span>{row.other}</span>
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>

                {/* ─── 5. Integrated Capabilities & 10-Channel Strip ─────────────── */}
                <section className="mt-12 space-y-6">
                    <div className="text-center space-y-2 max-w-3xl mx-auto">
                        <h2 className="text-2xl font-black bg-gradient-to-r from-sky-700 via-blue-700 to-emerald-700 dark:from-sky-400 dark:via-blue-400 dark:to-emerald-400 bg-clip-text text-transparent">
                            {t('studio.hub.cards.crm.page.featuresHeading')}
                        </h2>
                        <p className="text-sm text-[var(--text-secondary)]">
                            {t('studio.hub.cards.crm.page.featuresDesc')}
                        </p>
                    </div>

                    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                        <CapabilityCard
                            title={t('studio.hub.cards.crm.page.featureLiveChatTitle')}
                            description={t('studio.hub.cards.crm.page.featureLiveChatDesc')}
                            tone="bg-teal-500/10 border border-teal-500/20 text-teal-700 dark:text-teal-400 shadow-sm"
                            titleColor="text-teal-700 dark:text-teal-400"
                            icon={(
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                                </svg>
                            )}
                        />
                        <CapabilityCard
                            title={t('studio.hub.cards.crm.page.featureAiTitle')}
                            description={t('studio.hub.cards.crm.page.featureAiDesc')}
                            tone="bg-indigo-500/10 border border-indigo-500/20 text-indigo-700 dark:text-indigo-400 shadow-sm"
                            titleColor="text-indigo-700 dark:text-indigo-400"
                            icon={(
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                                </svg>
                            )}
                        />
                        <CapabilityCard
                            title={t('studio.hub.cards.crm.page.featureCrmTitle')}
                            description={t('studio.hub.cards.crm.page.featureCrmDesc')}
                            tone="bg-sky-500/10 border border-sky-500/20 text-sky-700 dark:text-sky-400 shadow-sm"
                            titleColor="text-sky-700 dark:text-sky-400"
                            icon={(
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                            )}
                        />
                        <CapabilityCard
                            title={t('studio.hub.cards.crm.page.featureGroupsBulkTitle')}
                            description={t('studio.hub.cards.crm.page.featureGroupsBulkDesc')}
                            tone="bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 shadow-sm"
                            titleColor="text-amber-700 dark:text-amber-400"
                            icon={(
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                                </svg>
                            )}
                        />
                        <CapabilityCard
                            title={t('studio.hub.cards.crm.page.featureWorkflowTitle')}
                            description={t('studio.hub.cards.crm.page.featureWorkflowDesc')}
                            tone="bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-400 shadow-sm"
                            titleColor="text-blue-700 dark:text-blue-400"
                            icon={(
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h6v6H4V6zm10 0h6v6h-6V6zM9 18h6m-3-6v6" />
                                </svg>
                            )}
                        />
                        <CapabilityCard
                            title={t('studio.hub.cards.crm.page.featureLocalMobileTitle')}
                            description={t('studio.hub.cards.crm.page.featureLocalMobileDesc')}
                            tone="bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 shadow-sm"
                            titleColor="text-emerald-700 dark:text-emerald-400"
                            icon={(
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                </svg>
                            )}
                        />
                    </div>

                    {/* 10-Channel Integration Strip */}
                    <div className="glass-card rounded-3xl p-5 sm:p-6 border border-[var(--border-primary)] shadow-lg space-y-4">
                        <h3 className="text-center text-sm sm:text-base font-bold text-[var(--text-primary)]">
                            {t('studio.hub.cards.crm.page.channelsHeading')}
                        </h3>
                        <ul className="crm-pill-list items-center justify-center gap-2.5">
                            {INTEGRATED_CHANNELS.map((channel) => (
                                <li
                                    key={channel.en}
                                    className="rounded-xl border border-sky-500/20 bg-sky-500/[0.06] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
                                >
                                    {language === 'vi' ? channel.vi : channel.en}
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>

                {/* ─── 6. Quickstart (4 Steps) + System Requirements ─────────────── */}
                <section className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 glass-card rounded-3xl p-6 md:p-7 border border-[var(--border-primary)] shadow-lg space-y-5">
                        <div className="space-y-1">
                            <h2 className="text-xl font-black flex items-center gap-2.5">
                                <span className="w-2 h-4 rounded-full bg-gradient-to-b from-sky-500 to-emerald-500 shrink-0" aria-hidden="true" />
                                <span className="bg-gradient-to-r from-sky-700 to-emerald-700 dark:from-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
                                    {t('studio.hub.cards.crm.subscription.timelineTitle')}
                                </span>
                            </h2>
                            <p className="text-sm text-[var(--text-secondary)]">
                                {t('studio.hub.cards.crm.subscription.timelineDesc')}
                            </p>
                        </div>

                        <ol className="space-y-4">
                            {timelineSteps.map((step, index) => (
                                <li key={step.title} className="flex items-start gap-3.5">
                                    <span className="w-7 h-7 rounded-full bg-sky-500/10 border border-sky-500/25 text-sky-700 dark:text-sky-300 flex items-center justify-center font-bold text-xs shrink-0 tabular-nums mt-0.5">
                                        {index + 1}
                                    </span>
                                    <div className="space-y-0.5">
                                        <p className="font-bold text-sm text-[var(--text-primary)]">{step.title}</p>
                                        <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">{step.desc}</p>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </div>

                    <div className="lg:col-span-5 glass-card rounded-3xl p-6 md:p-7 border border-[var(--border-primary)] shadow-lg space-y-4">
                        <h2 className="text-xl font-black flex items-center gap-2.5">
                            <span className="w-2 h-4 rounded-full bg-gradient-to-b from-sky-500 to-emerald-500 shrink-0" aria-hidden="true" />
                            <span className="bg-gradient-to-r from-sky-700 to-emerald-700 dark:from-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
                                {t('studio.hub.cards.crm.page.requirementsHeading')}
                            </span>
                        </h2>
                        <ul className="space-y-3">
                            <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-sky-500/5 border border-sky-500/20">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-400">
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                    </svg>
                                </span>
                                <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                    {t('studio.hub.cards.crm.page.requirementWindows')}
                                </p>
                            </li>
                            <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                                    </svg>
                                </span>
                                <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                    {t('studio.hub.cards.crm.page.requirementAndroid')}
                                </p>
                            </li>
                            <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-blue-500/5 border border-blue-500/20">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-700 dark:text-blue-400">
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                                    </svg>
                                </span>
                                <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                    {t('studio.hub.cards.crm.page.requirementZalo')}
                                </p>
                            </li>
                            <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-500/5 border border-amber-500/20">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400">
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z" />
                                    </svg>
                                </span>
                                <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                    {t('studio.hub.cards.crm.page.requirementMemory')}
                                </p>
                            </li>
                            <li className="flex items-start gap-3 p-3.5 rounded-2xl bg-teal-500/5 border border-teal-500/20">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-400">
                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4" />
                                    </svg>
                                </span>
                                <p className="text-xs leading-relaxed text-[var(--text-primary)] font-medium">
                                    {t('studio.hub.cards.crm.page.requirementSize')}
                                </p>
                            </li>
                        </ul>
                    </div>
                </section>

                {/* ─── 7. Gói dịch vụ & Hạn mức AI Credit (BOTTOM SECTION) ────────── */}
                <section id="subscription" className="mt-12 scroll-mt-24 pt-10 border-t border-[var(--border-primary)] space-y-8">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                        <div className="space-y-1.5">
                            <h2 className="text-2xl font-black flex items-center gap-2.5">
                                <span className="w-2 h-5 rounded-full bg-gradient-to-b from-sky-500 to-emerald-500 shrink-0" aria-hidden="true" />
                                <span className="bg-gradient-to-r from-sky-700 to-emerald-700 dark:from-sky-400 dark:to-emerald-400 bg-clip-text text-transparent">
                                    {t('studio.hub.cards.crm.page.pricingHeading')}
                                </span>
                            </h2>
                            <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
                                {t('studio.hub.cards.crm.page.pricingDesc')}
                            </p>
                        </div>

                        {isAuthenticated && (
                            <div className="inline-flex items-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/[0.08] px-3.5 py-2 text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums shrink-0 self-start sm:self-auto">
                                <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a2.25 2.25 0 00-2.25-2.25H15a3 3 0 11-6 0H5.25A2.25 2.25 0 003 12m18 0v6a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 9m18 0V6a2.25 2.25 0 00-2.25-2.25H5.25A2.25 2.25 0 003 6v3" />
                                </svg>
                                <span>
                                    {t('studio.hub.cards.crm.subscription.walletBalanceLabel').replace('{{balance}}', String(userCreditBalance))}
                                </span>
                            </div>
                        )}
                    </div>

                    {error && (
                        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-3">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            <span>{error}</span>
                        </div>
                    )}

                    {/* License & AI Quota Dashboard (Authenticated) OR Plan & Trial Card (Guest) */}
                    {isAuthenticated ? (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                            {subLoading ? (
                                [1, 2, 3].map((i) => (
                                    <div key={i} className="glass-card rounded-2xl border border-[var(--border-primary)] p-6 h-[220px] flex flex-col justify-between animate-pulse shadow-lg">
                                        <div className="space-y-4">
                                            <div className="h-3.5 w-28 bg-sky-500/10 rounded" />
                                            <div className="h-9 w-40 bg-sky-500/10 rounded" />
                                            <div className="h-3 w-52 bg-sky-500/10 rounded" />
                                        </div>
                                        <div className="h-10 w-full bg-sky-500/10 rounded-xl" />
                                    </div>
                                ))
                            ) : (
                                <>
                                    {/* Card 1: License Status */}
                                    <div className="glass-card rounded-2xl border border-[var(--border-primary)] p-6 shadow-lg flex flex-col justify-between gap-6">
                                        <div className="space-y-4">
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                                {t('studio.hub.cards.crm.subscription.statusTitle')}
                                            </h3>

                                            {sub && sub.status === 'active' ? (
                                                <div className="space-y-2">
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                                                        <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 tracking-tight">
                                                            {isTrial
                                                                ? t('studio.hub.cards.crm.subscription.statusTrial')
                                                                : t('studio.hub.cards.crm.subscription.statusActive')}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm text-[var(--text-secondary)] tabular-nums">
                                                        {(isTrial
                                                            ? t('studio.hub.cards.crm.subscription.statusTrialExpiry')
                                                            : t('studio.hub.cards.crm.subscription.statusExpiry')
                                                        ).replace('{{date}}', new Date(sub.periodEnd).toLocaleDateString(locale))}
                                                    </p>
                                                    {isTrial && (
                                                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                                            {t('studio.hub.cards.crm.subscription.statusTrialDesc')}
                                                        </p>
                                                    )}
                                                </div>
                                            ) : sub && sub.status === 'expired' ? (
                                                <div className="space-y-2">
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                                                        <span className="text-2xl font-black text-rose-700 dark:text-rose-400 tracking-tight">
                                                            {t('studio.hub.cards.crm.subscription.statusExpired')}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm text-rose-700 dark:text-rose-300 leading-relaxed">
                                                        {t('studio.hub.cards.crm.subscription.statusExpiredDesc').replace(
                                                            '{{date}}',
                                                            new Date(sub.periodEnd).toLocaleDateString(locale),
                                                        )}
                                                    </p>
                                                </div>
                                            ) : (
                                                <div className="space-y-2">
                                                    <div className="flex items-center gap-2.5">
                                                        <span className="h-2.5 w-2.5 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                                                        <span className="text-2xl font-black text-[var(--text-secondary)] tracking-tight">
                                                            {t('studio.hub.cards.crm.subscription.statusInactive')}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                                                        {t('studio.hub.cards.crm.subscription.statusInactiveDesc')}
                                                    </p>
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => handleSelectProduct(monthlyPlanSelection)}
                                            className="w-full py-3 rounded-xl font-bold bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-600 hover:to-blue-600 text-white shadow-md shadow-sky-900/15 transition-all text-sm cursor-pointer"
                                        >
                                            {sub && sub.status === 'active'
                                                ? isTrial
                                                    ? t('studio.hub.cards.crm.subscription.upgradeBtn')
                                                    : t('studio.hub.cards.crm.subscription.renewBtn')
                                                : t('studio.hub.cards.crm.subscription.subscribeBtn')}
                                        </button>
                                    </div>

                                    {/* Card 2: Monthly AI Credits */}
                                    <div className="glass-card rounded-2xl border border-[var(--border-primary)] p-6 shadow-lg flex flex-col justify-between gap-4">
                                        <div className="space-y-4">
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                                                {t('studio.hub.cards.crm.subscription.quotaTitle')}
                                            </h3>

                                            <div className="space-y-2">
                                                <div className="text-3xl font-black flex items-baseline gap-1.5 tracking-tight tabular-nums text-[var(--text-primary)]">
                                                    <span className="text-sky-700 dark:text-sky-400">{includedRemaining}</span>
                                                    <span className="text-sm text-[var(--text-tertiary)] font-bold">/ {includedLimit} AI Credits</span>
                                                </div>
                                                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                                    {isTrial
                                                        ? t('studio.hub.cards.crm.subscription.trialQuotaDesc')
                                                        : t('studio.hub.cards.crm.subscription.quotaDesc')}
                                                </p>
                                            </div>

                                            <div className="space-y-2 pt-1">
                                                <div className="h-2 w-full bg-sky-500/10 rounded-full overflow-hidden border border-sky-500/20">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 rounded-full transition-all duration-500"
                                                        style={{ width: `${includedPct}%` }}
                                                    />
                                                </div>
                                                <div className="flex justify-between text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
                                                    <span>{t('studio.hub.cards.crm.subscription.quotaUsed').replace('{{used}}', String(includedUsed))}</span>
                                                    <span>{t('studio.hub.cards.crm.subscription.quotaRemaining').replace('{{remaining}}', String(includedRemaining))}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <p className="text-[11px] text-[var(--text-tertiary)] leading-relaxed">
                                            {t('studio.hub.cards.crm.subscription.quotaNote')}
                                        </p>
                                    </div>

                                    {/* Card 3: Extra Top-up AI Credits */}
                                    <div className="glass-card rounded-2xl border border-[var(--border-primary)] p-6 shadow-lg flex flex-col justify-between gap-4">
                                        <div className="space-y-4">
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                                                {t('studio.hub.cards.crm.subscription.extraTitle')}
                                            </h3>

                                            <div className="space-y-2">
                                                <div className="text-3xl font-black text-teal-700 dark:text-teal-400 tracking-tight tabular-nums">
                                                    +{extraAi}
                                                    <span className="text-sm text-[var(--text-tertiary)] font-bold ml-2">AI Credits</span>
                                                </div>
                                                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                                    {t('studio.hub.cards.crm.subscription.extraDesc')}
                                                </p>
                                            </div>

                                            <div className="rounded-xl p-3 border border-sky-500/20 bg-sky-500/[0.07] text-xs font-semibold text-sky-800 dark:text-sky-300 flex items-center justify-between gap-2 tabular-nums">
                                                <span>{t('studio.hub.cards.crm.subscription.extraTotal')}</span>
                                                <span className="font-black text-sm">
                                                    {t('studio.hub.cards.crm.subscription.extraTotalRequests').replace('{{total}}', String(totalRemaining))}
                                                </span>
                                            </div>
                                        </div>

                                        <p className="text-[11px] text-[var(--text-tertiary)] leading-relaxed">
                                            {t('studio.hub.cards.crm.subscription.extraNote')}
                                        </p>
                                    </div>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="glass-card rounded-3xl border border-[var(--border-primary)] p-6 md:p-8 shadow-xl relative overflow-hidden flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                            <div className="space-y-2 max-w-2xl">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h3 className="text-lg font-black text-[var(--text-primary)]">
                                        {t('studio.hub.cards.crm.page.monthlyPlanName')}
                                    </h3>
                                    <span className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-0.5 text-xs font-bold text-sky-700 dark:text-sky-300 tabular-nums">
                                        {t('studio.hub.cards.crm.subscription.monthlyPlanPriceLabel')}
                                    </span>
                                </div>
                                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                                    {t('studio.hub.cards.crm.page.monthlyPlanDesc')}
                                </p>
                                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                    {t('studio.hub.cards.crm.subscription.guestPromptDesc')}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => handleSelectProduct(monthlyPlanSelection)}
                                    className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-600 hover:to-blue-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-sky-900/15 transition-all cursor-pointer"
                                >
                                    {t('studio.hub.cards.crm.subscription.subscribeBtn')}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShowLoginDialog(true)}
                                    className="inline-flex items-center justify-center rounded-xl border border-[var(--border-primary)] bg-[var(--bg-card)] hover:border-sky-500 px-4 py-3 text-sm font-bold text-[var(--text-primary)] shadow-sm transition-colors cursor-pointer"
                                >
                                    {t('studio.hub.cards.crm.subscription.guestSignInBtn')}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Top-up AI Credits Catalog */}
                    <div id="pricing-plans" className="space-y-5 pt-2 scroll-mt-24">
                        <div className="space-y-1">
                            <h3 className="text-xl font-black text-[var(--text-primary)]">
                                {t('studio.hub.cards.crm.subscription.addonTitle')}
                            </h3>
                            <p className="text-sm text-[var(--text-secondary)]">
                                {t('studio.hub.cards.crm.subscription.addonDesc')}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                            {addonPacks.map((pack) => (
                                <div
                                    key={pack.product.id}
                                    className={`glass-card rounded-2xl p-6 flex flex-col justify-between relative overflow-hidden shadow-lg transition-all duration-300 hover:-translate-y-1 ${
                                        pack.popular
                                            ? 'border-2 border-sky-500/75'
                                            : 'border border-[var(--border-primary)]'
                                    }`}
                                >
                                    {pack.popular && (
                                        <span className="absolute top-0 right-0 bg-gradient-to-r from-sky-700 to-blue-700 text-white text-[11px] font-bold px-3 py-1 rounded-bl-xl select-none">
                                            {t('studio.hub.cards.crm.subscription.popularBadge')}
                                        </span>
                                    )}

                                    <div className="flex-1 flex flex-col gap-4">
                                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${pack.accentTone}`}>
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                                <path fillRule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clipRule="evenodd" />
                                            </svg>
                                        </div>
                                        <div className="space-y-1">
                                            <h4 className={`text-lg font-black ${pack.titleColor}`}>{pack.product.name}</h4>
                                            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                                                {t(pack.descKey)}
                                            </p>
                                        </div>
                                        <div className="text-3xl font-black text-[var(--text-primary)] tabular-nums mt-auto pt-2">
                                            {t('studio.hub.cards.crm.subscription.addonPriceVnd').replace('{{price}}', pack.priceVndDisplay)}
                                            <span className="text-xs text-[var(--text-tertiary)] font-semibold block sm:inline sm:ml-2">
                                                {t('studio.hub.cards.crm.subscription.addonPriceCredits').replace('{{credits}}', pack.priceCreditsDisplay)}
                                            </span>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => handleSelectProduct(pack.product)}
                                        className={`mt-7 w-full py-3 rounded-xl font-bold text-sm transition-all cursor-pointer ${
                                            pack.popular
                                                ? 'bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-600 hover:to-blue-600 text-white shadow-md shadow-sky-900/15'
                                                : 'border border-[var(--border-primary)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300 shadow-sm'
                                        }`}
                                    >
                                        {t('studio.hub.cards.crm.subscription.addonBtn').replace('{{amount}}', pack.amountLabel)}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Billing History (Authenticated Users) */}
                    {isAuthenticated && (
                        <div className="glass-card rounded-3xl border border-[var(--border-primary)] p-6 md:p-7 shadow-lg space-y-4">
                            <h3 className="text-lg font-black flex items-center gap-2.5">
                                <span className="w-2 h-4 rounded-full bg-gradient-to-b from-sky-500 to-emerald-500 shrink-0" aria-hidden="true" />
                                <span>{t('studio.hub.cards.crm.subscription.historyTitle')}</span>
                            </h3>

                            {ordersLoading ? (
                                <div className="py-8 flex justify-center">
                                    <div className="w-7 h-7 border-2 border-sky-500/25 border-t-sky-600 dark:border-t-sky-400 rounded-full animate-spin" />
                                </div>
                            ) : orders.length === 0 ? (
                                <p className="text-xs text-[var(--text-tertiary)] py-6 text-center">
                                    {t('studio.hub.cards.crm.subscription.historyEmpty')}
                                </p>
                            ) : (
                                <div className="overflow-x-auto rounded-xl border border-[var(--border-primary)]">
                                    <table className="w-full text-sm text-left border-collapse">
                                        <thead>
                                            <tr className="bg-sky-500/[0.06] border-b border-[var(--border-primary)] text-xs font-bold text-[var(--text-secondary)]">
                                                <th className="p-3.5">{t('studio.hub.cards.crm.subscription.historyColCode')}</th>
                                                <th className="p-3.5">{t('studio.hub.cards.crm.subscription.historyColProduct')}</th>
                                                <th className="p-3.5">{t('studio.hub.cards.crm.subscription.historyColGateway')}</th>
                                                <th className="p-3.5 text-right">{t('studio.hub.cards.crm.subscription.historyColCost')}</th>
                                                <th className="p-3.5 text-center">{t('studio.hub.cards.crm.subscription.historyColStatus')}</th>
                                                <th className="p-3.5">{t('studio.hub.cards.crm.subscription.historyColTime')}</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[var(--border-primary)] tabular-nums">
                                            {orders.map((o) => (
                                                <tr key={o._id} className="hover:bg-sky-500/[0.04] transition-colors">
                                                    <td className="p-3.5 font-mono text-xs font-semibold text-sky-700 dark:text-sky-300">
                                                        {o.transactionCode}
                                                    </td>
                                                    <td className="p-3.5 font-semibold text-[var(--text-primary)]">{o.description}</td>
                                                    <td className="p-3.5 text-[var(--text-secondary)]">
                                                        {o.paymentMethod === 'credit' || o.paymentMethod === 'credits'
                                                            ? 'Credits Wallet'
                                                            : 'Bank Transfer'}
                                                    </td>
                                                    <td className="p-3.5 text-right font-bold text-[var(--text-primary)]">
                                                        {o.paymentMethod === 'credit' || o.paymentMethod === 'credits'
                                                            ? `${o.credits} Credits`
                                                            : formatCurrency(o.amountVnd ?? o.amount ?? 0)}
                                                    </td>
                                                    <td className="p-3.5 text-center">
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                                                o.status === 'completed' || o.status === 'paid'
                                                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                                                    : o.status === 'pending'
                                                                        ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                                                                        : o.status === 'failed'
                                                                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                                                                            : 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25'
                                                            }`}
                                                        >
                                                            {o.status === 'pending' && (
                                                                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse" aria-hidden="true" />
                                                            )}
                                                            {o.status === 'completed' || o.status === 'paid'
                                                                ? t('studio.hub.cards.crm.subscription.historyStatusSuccess')
                                                                : o.status === 'pending'
                                                                    ? t('studio.hub.cards.crm.subscription.historyStatusPending')
                                                                    : o.status}
                                                        </span>
                                                    </td>
                                                    <td className="p-3.5 text-[var(--text-secondary)]">
                                                        {new Date(o.createdAt).toLocaleString(locale)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </section>
            </main>

            {/* ─── Native <dialog> Lightbox for App Screenshots ──────────────── */}
            <dialog
                ref={zoomDialogRef}
                aria-labelledby="crm-lightbox-title"
                className="crm-lightbox"
                {...({ closedby: 'any' } as any)}
            >
                <div className="crm-lightbox-panel w-[min(92vw,1160px)] flex flex-col gap-3 rounded-2xl border border-white/15 bg-slate-950 p-4 shadow-2xl">
                    <div className="flex items-center justify-between gap-4">
                        <h2 id="crm-lightbox-title" className="text-xs sm:text-sm font-semibold text-slate-100 truncate">
                            {t(SHOTS[slide].captionKey)}
                        </h2>
                        <form method="dialog">
                            <button
                                type="submit"
                                value="close"
                                aria-label={t('studio.hub.cards.crm.subscription.checkoutClose')}
                                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors shrink-0"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </button>
                        </form>
                    </div>

                    <div className="flex-1 flex items-center justify-center relative min-h-[260px] max-h-[68vh]">
                        <img
                            src={SHOTS[slide].src}
                            alt={t(SHOTS[slide].captionKey)}
                            width={1280}
                            height={800}
                            className="crm-lightbox-img max-w-full w-auto h-auto object-contain rounded-lg"
                        />
                        <button
                            type="button"
                            onClick={goPrev}
                            aria-label={t('studio.hub.cards.crm.page.prevShot')}
                            className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white border border-white/25 hover:border-sky-400 cursor-pointer"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                            </svg>
                        </button>
                        <button
                            type="button"
                            onClick={goNext}
                            aria-label={t('studio.hub.cards.crm.page.nextShot')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white border border-white/25 hover:border-sky-400 cursor-pointer"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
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
                                aria-label={t(shot.tabKey)}
                                aria-current={slide === idx}
                                className={`relative w-20 aspect-[16/10] rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                                    slide === idx
                                        ? 'border-sky-500 scale-105 shadow-[0_0_10px_rgba(14,165,233,0.5)]'
                                        : 'border-white/10 opacity-60 hover:opacity-100'
                                }`}
                            >
                                <img src={shot.src} alt="" className="w-full h-full object-cover" />
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>{t(SHOTS[slide].tabKey)}</span>
                        <button
                            type="button"
                            onClick={closeZoomDialog}
                            className="font-semibold text-sky-300 hover:underline cursor-pointer"
                        >
                            {t('studio.hub.cards.crm.subscription.confirmClose')}
                        </button>
                    </div>
                </div>
            </dialog>

            {/* ─── Renewal Confirmation Modal ────────────────────────────────── */}
            {showRenewalConfirmModal && selectedProduct && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => {
                        setShowRenewalConfirmModal(false);
                        setSelectedProduct(null);
                    }}
                >
                    <div
                        className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-5 border-b border-[var(--border-primary)] bg-sky-500/[0.06] flex items-start justify-between gap-4">
                            <div className="space-y-1">
                                <h3 className="text-lg font-black text-[var(--text-primary)]">
                                    {t('studio.hub.cards.crm.subscription.renewConfirmTitle')}
                                </h3>
                                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                    {t('studio.hub.cards.crm.subscription.renewConfirmDesc')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowRenewalConfirmModal(false);
                                    setSelectedProduct(null);
                                }}
                                className="p-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                                aria-label={t('studio.hub.cards.crm.subscription.checkoutClose')}
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                </svg>
                            </button>
                        </div>

                        <div className="p-6 space-y-5">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="p-4 rounded-xl bg-sky-500/5 border border-sky-500/20">
                                    <p className="text-[11px] font-bold text-[var(--text-tertiary)]">
                                        {t('studio.hub.cards.crm.subscription.renewConfirmCost')}
                                    </p>
                                    <p className="mt-1 text-2xl font-black text-sky-700 dark:text-sky-400 tabular-nums">
                                        {CRM_MONTHLY_RENEWAL_PLAN.priceCredits.toLocaleString(locale)}
                                        <span className="ml-1 text-xs text-[var(--text-tertiary)]">Credits</span>
                                    </p>
                                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                                        {formatCurrency(CRM_MONTHLY_RENEWAL_PLAN.priceVnd)}
                                    </p>
                                </div>
                                <div className="p-4 rounded-xl bg-teal-500/5 border border-teal-500/20">
                                    <p className="text-[11px] font-bold text-[var(--text-tertiary)]">
                                        {t('studio.hub.cards.crm.subscription.renewConfirmQuota')}
                                    </p>
                                    <p className="mt-1 text-2xl font-black text-teal-700 dark:text-teal-400 tabular-nums">
                                        {CRM_MONTHLY_RENEWAL_PLAN.includedAiLimit}
                                        <span className="ml-1 text-xs text-[var(--text-tertiary)]">AI Credits</span>
                                    </p>
                                    <p className="text-xs text-[var(--text-secondary)]">
                                        {t('studio.hub.cards.crm.subscription.renewConfirmDuration')}
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-xl border border-[var(--border-primary)] divide-y divide-[var(--border-primary)] overflow-hidden">
                                {renewalDetails.detailRows.map((row, index) => (
                                    <div key={row.label} className="flex items-start justify-between gap-4 p-3">
                                        <span className="text-xs font-bold text-[var(--text-secondary)]">
                                            {t(`studio.hub.cards.crm.subscription.renewDetail${index + 1}Label`) || row.label}
                                        </span>
                                        <span className="text-xs text-right font-semibold text-[var(--text-primary)]">
                                            {t(`studio.hub.cards.crm.subscription.renewDetail${index + 1}Value`) || row.value}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            <div
                                className={`p-3.5 rounded-xl border text-xs leading-relaxed font-medium ${
                                    renewalDetails.canPayWithCredits
                                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
                                }`}
                            >
                                {renewalDetails.canPayWithCredits
                                    ? t('studio.hub.cards.crm.subscription.renewBalanceOk').replace('{{balance}}', String(userCreditBalance))
                                    : t('studio.hub.cards.crm.subscription.renewBalanceLow')
                                        .replace('{{balance}}', String(userCreditBalance))
                                        .replace('{{missing}}', String(renewalDetails.missingCredits))}
                            </div>
                        </div>

                        <div className="p-4 border-t border-[var(--border-primary)] flex flex-col sm:flex-row gap-3 bg-sky-500/[0.04]">
                            <button
                                type="button"
                                onClick={() => {
                                    setShowRenewalConfirmModal(false);
                                    setSelectedProduct(null);
                                }}
                                className="flex-1 py-2.5 rounded-xl font-bold bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-primary)] text-sm cursor-pointer transition-colors"
                            >
                                {t('studio.hub.cards.crm.subscription.renewCancel')}
                            </button>
                            <button
                                type="button"
                                onClick={handleContinueRenewalCheckout}
                                className="flex-1 py-2.5 rounded-xl font-bold bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-600 hover:to-blue-600 text-white text-sm cursor-pointer transition-all shadow-md shadow-sky-900/15"
                            >
                                {t('studio.hub.cards.crm.subscription.renewContinue')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ─── Checkout / VietQR Payment Modal ───────────────────────────── */}
            {showCheckoutModal && selectedProduct && (
                <div
                    className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={closeCheckout}
                >
                    <div
                        className="bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="p-5 border-b border-[var(--border-primary)] flex items-center justify-between bg-sky-500/[0.06]">
                            <span className="font-extrabold text-sm sm:text-base text-[var(--text-primary)] leading-tight">
                                {selectedProduct.name}
                            </span>
                            {checkoutResponse?.qrCodeUrl && (
                                <span
                                    className={`text-xs font-mono font-black px-3 py-1 rounded-full border tabular-nums ${
                                        countdown < 60
                                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                                            : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                                    }`}
                                >
                                    {formatCountdown(countdown)}
                                </span>
                            )}
                        </div>

                        <div className="p-6">
                            {!checkoutResponse ? (
                                <div className="space-y-5">
                                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                                        {t('studio.hub.cards.crm.subscription.checkoutSelectionDesc')}
                                    </p>

                                    <div className="grid grid-cols-1 gap-3.5">
                                        <button
                                            type="button"
                                            onClick={() => handleCheckout('credit')}
                                            disabled={
                                                actionLoading !== null ||
                                                (selectedProduct.id === CRM_MONTHLY_RENEWAL_PLAN.productId && !renewalDetails.canPayWithCredits)
                                            }
                                            className="flex items-center justify-between p-4 bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-xl hover:border-sky-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-left cursor-pointer"
                                        >
                                            <div className="space-y-1">
                                                <p className="font-bold text-sm text-[var(--text-primary)]">
                                                    {t('studio.hub.cards.crm.subscription.checkoutWalletTitle')}
                                                </p>
                                                <p className="text-xs text-[var(--text-secondary)]">
                                                    {t('studio.hub.cards.crm.subscription.checkoutWalletDesc').replace('{{balance}}', String(userCreditBalance))}
                                                </p>
                                            </div>
                                            <div className="text-right tabular-nums">
                                                <span className="font-black text-sky-700 dark:text-sky-400 block text-lg">
                                                    {selectedProduct.priceCredits.toLocaleString(locale)}
                                                </span>
                                                <span className="text-[11px] text-[var(--text-tertiary)] font-semibold">Credits</span>
                                            </div>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => handleCheckout('bank_transfer')}
                                            disabled={actionLoading !== null}
                                            className="flex items-center justify-between p-4 bg-[var(--bg-card)] border border-[var(--border-primary)] rounded-xl hover:border-sky-500 disabled:opacity-50 transition-colors text-left cursor-pointer"
                                        >
                                            <div className="space-y-1">
                                                <p className="font-bold text-sm text-[var(--text-primary)]">
                                                    {t('studio.hub.cards.crm.subscription.checkoutBankTitle')}
                                                </p>
                                                <p className="text-xs text-[var(--text-secondary)]">
                                                    {t('studio.hub.cards.crm.subscription.checkoutBankDesc')}
                                                </p>
                                            </div>
                                            <div className="text-right tabular-nums">
                                                <span className="font-black text-emerald-700 dark:text-emerald-400 block text-base">
                                                    {formatCurrency(selectedProduct.priceVnd)}
                                                </span>
                                                <span className="text-[11px] text-[var(--text-tertiary)] font-semibold">VND</span>
                                            </div>
                                        </button>
                                    </div>

                                    {actionLoading && (
                                        <div className="flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)] py-2">
                                            <span className="w-4 h-4 border-2 border-sky-500/25 border-t-sky-600 dark:border-t-sky-400 rounded-full animate-spin" />
                                            <span>{t('studio.hub.cards.crm.subscription.checkoutLoading')}</span>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="flex flex-col items-center gap-4 text-center">
                                    <div className="bg-white p-3 rounded-2xl border border-slate-200 flex items-center justify-center">
                                        <img src={checkoutResponse.qrCodeUrl} alt="VietQR Banking Code" className="w-56 h-56 object-contain" />
                                    </div>

                                    <div className="space-y-0.5 select-all">
                                        <p className="text-[11px] text-[var(--text-tertiary)] font-semibold">
                                            {t('studio.hub.cards.crm.subscription.checkoutBankTransferTo')}
                                        </p>
                                        <p className="text-sm font-black text-[var(--text-primary)]">
                                            {checkoutResponse.bankInfo?.bankName || 'OCB'} &bull; {checkoutResponse.bankInfo?.accountHolder || 'NGUYEN ANH DUC'}
                                        </p>
                                        <p className="text-xs font-mono font-bold text-[var(--text-secondary)] tracking-wide">
                                            {checkoutResponse.bankInfo?.accountNumber || 'CASS55252503'}
                                        </p>
                                    </div>

                                    <div className="w-full p-3 bg-sky-500/5 border border-sky-500/20 rounded-xl flex items-center justify-between gap-2">
                                        <div className="text-left space-y-0.5 min-w-0">
                                            <p className="text-[11px] text-[var(--text-tertiary)] font-semibold">
                                                {t('studio.hub.cards.crm.subscription.checkoutBankTransferContent')}
                                            </p>
                                            <p className="font-mono font-black text-sky-700 dark:text-sky-300 text-xs sm:text-sm select-all truncate">
                                                {checkoutResponse.order.transferContent || checkoutResponse.order.transactionCode}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => copyToClipboard(checkoutResponse.order.transferContent || checkoutResponse.order.transactionCode)}
                                            className="px-3 py-2 bg-gradient-to-r from-sky-700 to-blue-700 hover:from-sky-600 hover:to-blue-600 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shrink-0"
                                        >
                                            {copiedCode
                                                ? t('studio.hub.cards.crm.subscription.checkoutBankCopySuccess')
                                                : t('studio.hub.cards.crm.subscription.checkoutBankCopy')}
                                        </button>
                                    </div>

                                    <div className="p-3 bg-sky-500/[0.07] border border-sky-500/20 rounded-xl text-[11px] text-sky-800 dark:text-sky-300 text-left leading-relaxed">
                                        {t('studio.hub.cards.crm.subscription.checkoutBankNote')}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="p-4 border-t border-[var(--border-primary)] flex gap-3 bg-sky-500/[0.04]">
                            <button
                                type="button"
                                onClick={closeCheckout}
                                className="flex-1 py-2.5 rounded-xl font-bold bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-primary)] text-sm cursor-pointer transition-colors"
                            >
                                {t('studio.hub.cards.crm.subscription.checkoutClose')}
                            </button>
                            {checkoutResponse && (
                                <button
                                    type="button"
                                    onClick={closeCheckout}
                                    className="flex-1 py-2.5 rounded-xl font-bold bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 text-white text-sm cursor-pointer transition-all"
                                >
                                    {t('studio.hub.cards.crm.subscription.checkoutSuccessBtn')}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ─── Inline Login Dialog ───────────────────────────────────────── */}
            {showLoginDialog && (
                <Suspense fallback={null}>
                    <Login
                        onLoginSuccess={handleLoginSuccess}
                        onClose={() => {
                            setShowLoginDialog(false);
                            setPendingProduct(null);
                        }}
                    />
                </Suspense>
            )}
        </div>
    );
};

export default CrmPage;
