import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../../i18n/context';
import { useAuth } from '../../../auth/context';
import { STUDIO_TOOLS, type StudioToolKey } from '../../studio/StudioToolTile';
import { ChevronDownIcon, GraduationCapIcon } from '../../icons';
import { PRO_MIN_LIFETIME_CREDITS } from '../../../services/eventLibraryService';
import { downloadAsPng } from '../../../utils/fileUtils';
import { CONTACT_PEOPLE } from '../../../utils/contactBrief';
import {
  buildVietQrUrl,
  cancelTransaction,
  checkTransactionStatus,
  createPaymentRequest,
  formatCurrency,
  formatDate,
  getBankInfo,
  getCreditPackages,
  getPaymentHistory,
  getPendingTransactions,
  isWalletTopup,
  toVietQrSvgUrl,
  type BankInfo,
  type CreditPackage,
  type Transaction,
} from '../../../services/paymentService';

const POLL_MS = 5000;

/** Người phụ trách kỹ thuật, nhận các ca chuyển khoản chưa được cộng credit. */
const SUPPORT = CONTACT_PEOPLE.find((person) => person.id === 'duc')!;

const PANEL = 'rounded-2xl border border-[var(--border-primary)] bg-[var(--bg-card)]';
const MUTED = 'text-[color:color-mix(in_srgb,var(--text-primary)_74%,transparent)]';
const PRIMARY_BTN = 'inline-flex w-full items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 py-3 font-bold text-[var(--text-on-accent)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const TEXT_BTN = 'rounded font-semibold underline underline-offset-4 decoration-[var(--border-primary)] hover:decoration-current disabled:opacity-50';
const LINK = 'text-[var(--accent-primary-hover)]';
const GOOD = 'text-emerald-800 dark:text-emerald-400';

// Mỗi gói/dịch vụ đặt --tone; nền, viền, chữ pha từ đó nên dùng chung cho cả hai theme.
// Không dùng class bg-sky-500... trên label/a/button: index.html ép các class đó thành nền đặc.
const TONE = {
  sky: '[--tone:theme(colors.sky.500)]',
  teal: '[--tone:theme(colors.teal.500)]',
  amber: '[--tone:theme(colors.amber.500)]',
  rose: '[--tone:theme(colors.rose.500)]',
  violet: '[--tone:theme(colors.violet.500)]',
  emerald: '[--tone:theme(colors.emerald.500)]',
  blue: '[--tone:theme(colors.blue.500)]',
};
const PACKAGE_TONES = [TONE.sky, TONE.teal, TONE.amber, TONE.rose, TONE.violet];
const TONE_BORDER = 'border-[color:color-mix(in_srgb,var(--tone)_42%,transparent)]';
const TONE_BG = 'bg-[color:color-mix(in_srgb,var(--tone)_12%,transparent)]';
const TONE_INK = 'text-[color:color-mix(in_srgb,var(--tone)_50%,var(--text-primary))]';

/** Thời gian giữ màn hình "đã cộng" trước khi tự khép giao dịch. */
const DONE_MS = 7000;

interface CreditService {
  key: string;
  tone: string;
  tool?: StudioToolKey;
  to: string;
  titleKey: string;
  descKey: string;
  /** Giá cố định theo credit. Nguồn: lumiCatalog.js và crmCatalog.js ở backend. */
  prices?: { labelKey: string; credits: number }[];
  /** Dịch vụ không có giá cố định: mô tả cách tính. */
  noteKey?: string;
}

const CREDIT_SERVICES: CreditService[] = [
  {
    key: 'led', tone: TONE.sky, tool: 'ledStudio', to: '/studio/led-studio#plans', titleKey: 'studio.hub.cards.ledStudio.title', descKey: 'ledDesc',
    prices: [
      { labelKey: 'ledPro', credits: 14900 },
      { labelKey: 'ledUnlock', credits: 2000 },
      { labelKey: 'ledExport', credits: 500 },
    ],
  },
  {
    key: 'crm', tone: TONE.blue, tool: 'crm', to: '/studio/crm#subscription', titleKey: 'studio.hub.cards.crm.title', descKey: 'crmDesc',
    prices: [
      { labelKey: 'crmMonthly', credits: 10000 },
      { labelKey: 'crmAi', credits: 5000 },
    ],
  },
  { key: 'courses', tone: TONE.amber, to: '/courses', titleKey: 'workflow.wallet.services.courses', descKey: 'coursesDesc', noteKey: 'coursesPrice' },
  { key: 'vocab', tone: TONE.emerald, tool: 'vocab', to: '/studio/vocab', titleKey: 'studio.hub.cards.vocab.title', descKey: 'vocabDesc', noteKey: 'vocabPrice' },
  { key: 'library', tone: TONE.violet, tool: 'eventLibrary', to: '/studio/event-library', titleKey: 'studio.hub.cards.eventLibrary.title', descKey: 'libraryDesc', noteKey: 'libraryPrice' },
];

interface Order {
  id: string;
  code: string;
  amount: number;
  credits: number;
  expiresAt: number;
  qrCodeUrl: string;
  bankInfo: BankInfo;
}

type OrderStatus = 'waiting' | 'expired' | 'completed' | 'failed';

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);

const formatCountdown = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

/** Ký hiệu của credit, đặt cạnh mọi con số credit trên trang. */
function CreditIcon({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`}>
      <circle cx="12" cy="12" r="11" className="fill-amber-400 stroke-amber-600" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="8.4" fill="none" className="stroke-amber-600" strokeWidth="0.9" />
      <path d="M16.2 8.6c-1.1 3.7-3.1 6.8-5.4 6.8-1.9 0-3-1.5-3-3.4s1.1-3.4 3-3.4c2.5 0 3.4 6.8 5.6 6.8" fill="none" className="stroke-amber-900" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function ZaloIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <path d="M9 9h6l-6 6h6" />
    </svg>
  );
}

function SuccessMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 120 120" className="wallet-done mx-auto h-32 w-32">
      {Array.from({ length: 10 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 36} 60 60)`} className={PACKAGE_TONES[i % PACKAGE_TONES.length]}>
          <circle className="wallet-done-spark fill-[var(--tone)]" cx="60" cy="10" r={i % 2 ? 3 : 4.5} />
        </g>
      ))}
      <circle className="wallet-done-disc fill-emerald-600" cx="60" cy="60" r="34" />
      <path className="wallet-done-check" d="M45 61l10.5 10.5L76 50" pathLength="1" fill="none" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SummaryRow({ label, value, strong, credit }: { label: string; value: string; strong?: boolean; credit?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className={`text-sm ${MUTED}`}>{label}</dt>
      <dd className={`tabular-nums text-[var(--text-primary)] ${strong ? 'text-lg font-extrabold' : 'font-semibold'}`}>{credit && <CreditIcon className="mr-1.5 h-[1.1em] w-[1.1em] align-[-0.18em]" />}{value}</dd>
    </div>
  );
}

function CopyRow({ label, value, copyValue = value, strong }: { label: string; value: string; copyValue?: string; strong?: boolean }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyValue);
      setCopied(true);
    } catch (error) {
      console.error('Copy failed:', error);
    }
  };

  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <dt className={`text-xs ${MUTED}`}>{label}</dt>
        <dd className={`break-words tabular-nums text-[var(--text-primary)] ${strong ? 'text-lg font-extrabold' : 'font-semibold'}`}>{value}</dd>
      </div>
      <button type="button" onClick={copy} aria-label={`${t('workflow.wallet.pay.copy')} ${label}`} className={`min-h-[44px] shrink-0 px-2 text-sm ${TEXT_BTN} ${copied ? GOOD : LINK}`}>
        <span aria-live="polite">{t(copied ? 'workflow.wallet.pay.copied' : 'workflow.wallet.pay.copy')}</span>
      </button>
    </div>
  );
}

export default function WalletView() {
  const { t, language } = useTranslation();
  const { user, refreshUser } = useAuth();
  const balance = user?.balance || 0;

  const formatCredits = (value: number) =>
    value.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-US', { maximumFractionDigits: 2 });

  const [packages, setPackages] = useState<CreditPackage[] | null>(null);
  const [packagesFailed, setPackagesFailed] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('waiting');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [savingQr, setSavingQr] = useState(false);
  const [error, setError] = useState('');
  /** Credit vừa nhận, hiện cạnh số dư cả sau khi giao dịch tự khép. */
  const [credited, setCredited] = useState(0);

  const [history, setHistory] = useState<Transaction[] | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);

  const panelRef = useRef<HTMLElement>(null);
  const selected = packages?.find((pkg) => pkg.id === selectedId);

  const loadPackages = useCallback(async () => {
    setPackagesFailed(false);
    try {
      const data = await getCreditPackages();
      setPackages(data);
      setSelectedId((current) => current || data[0]?.id || '');
    } catch (err) {
      console.error('Failed to load packages:', err);
      setPackagesFailed(true);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryFailed(false);
    try {
      setHistory((await getPaymentHistory(1, 20)).data);
    } catch (err) {
      console.error('Failed to load history:', err);
      setHistoryFailed(true);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const openOrder = useCallback((tx: Pick<Transaction, '_id' | 'transactionCode' | 'amount' | 'credits'> & { expiresAt: string | null }, bankInfo: BankInfo, qrCodeUrl: string) => {
    setOrder({
      id: tx._id,
      code: tx.transactionCode,
      amount: tx.amount,
      credits: tx.credits,
      expiresAt: tx.expiresAt ? new Date(tx.expiresAt).getTime() : Date.now() + 30 * 60_000,
      qrCodeUrl,
      bankInfo,
    });
    setOrderStatus('waiting');
    setCredited(0);
  }, []);

  useEffect(() => {
    void loadPackages();
  }, [loadPackages]);

  // Trên điện thoại, mở app ngân hàng dễ làm trình duyệt nạp lại trang: khôi phục mã đang chờ.
  useEffect(() => {
    let stale = false;
    (async () => {
      try {
        const pending = (await getPendingTransactions()).find(isWalletTopup);
        if (!pending || stale) return;
        const bankInfo = await getBankInfo();
        if (!stale) openOrder(pending, bankInfo, buildVietQrUrl(bankInfo, pending.amount, pending.transactionCode));
      } catch (err) {
        console.error('Failed to restore pending payment:', err);
      }
    })();
    return () => { stale = true; };
  }, [openOrder]);

  // Đếm ngược theo hạn của server. Hết giờ không huỷ đơn: server tự chuyển sang timeout và vẫn nhận tiền đến muộn.
  const orderExpiresAt = order?.expiresAt;
  useEffect(() => {
    if (!orderExpiresAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((orderExpiresAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setOrderStatus((status) => (status === 'waiting' ? 'expired' : status));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [orderExpiresAt]);

  // Tự nhận kết quả từ webhook ngân hàng, kể cả khi mã đã hết hạn.
  const orderId = order?.id;
  const orderCredits = order?.credits ?? 0;
  const settled = orderStatus === 'completed' || orderStatus === 'failed';
  useEffect(() => {
    if (!orderId || settled) return;
    let stale = false;
    const poll = async () => {
      if (document.hidden) return;
      try {
        const { status } = await checkTransactionStatus(orderId);
        if (stale || (status !== 'completed' && status !== 'failed')) return;
        setOrderStatus(status);
        if (status === 'completed') {
          setCredited(orderCredits);
          void refreshUser();
        }
        requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: 'nearest' }));
      } catch {
        // Mất mạng tạm thời: lần hỏi kế tiếp sẽ thử lại.
      }
    };
    const id = setInterval(poll, POLL_MS);
    document.addEventListener('visibilitychange', poll);
    return () => {
      stale = true;
      clearInterval(id);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [orderId, orderCredits, settled, refreshUser]);

  const closeOrder = useCallback(() => {
    setOrder(null);
    setOrderStatus('waiting');
    setError('');
  }, []);

  // Nhận đủ tiền là xong: tự khép giao dịch, không cần bấm gì.
  useEffect(() => {
    if (orderStatus !== 'completed') return;
    const id = setTimeout(closeOrder, DONE_MS);
    return () => clearTimeout(id);
  }, [orderStatus, closeOrder]);

  useEffect(() => {
    if (showHistory) void loadHistory();
  }, [showHistory, settled, loadHistory]);

  const handleCreate = async () => {
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      const response = await createPaymentRequest(selected.id);
      openOrder(response.transaction, response.bankInfo, response.qrCodeUrl);
      requestAnimationFrame(() => {
        panelRef.current?.focus({ preventScroll: true });
        panelRef.current?.scrollIntoView({ block: 'start' });
      });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t('workflow.wallet.topup.createError'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveQr = async () => {
    if (!order) return;
    setSavingQr(true);
    setError('');
    try {
      await downloadAsPng(toVietQrSvgUrl(order.qrCodeUrl), `QR-${order.code}.png`);
    } catch (err) {
      console.error('Failed to download QR:', err);
      setError(t('workflow.wallet.pay.saveQrError'));
    } finally {
      setSavingQr(false);
    }
  };

  const handleCancel = async () => {
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      await cancelTransaction(order.id);
      closeOrder();
    } catch {
      setError(t('workflow.wallet.pay.cancelError'));
    } finally {
      setBusy(false);
    }
  };

  const getTransactionLabel = (tx: Transaction): string => {
    const code = tx.transactionCode;
    if (code.startsWith('COURSE-')) return t('workflow.wallet.txCourse');
    if (code.startsWith('MANUAL') || code.startsWith('ADJ')) return t('workflow.wallet.txManual');
    if (tx.credits < 0) return t('workflow.wallet.txDeduction');
    return t('workflow.wallet.txTopup');
  };

  const getStatus = (status: Transaction['status']): { text: string; tone: string } => {
    switch (status) {
      case 'completed': return { text: t('workflow.wallet.statusCompleted'), tone: GOOD };
      case 'pending': return { text: t('workflow.wallet.statusPending'), tone: 'text-amber-700 dark:text-amber-300' };
      case 'failed': return { text: t('workflow.wallet.statusFailed'), tone: 'text-[var(--text-error)]' };
      case 'cancelled': return { text: t('workflow.wallet.statusCancelled'), tone: MUTED };
      default: return { text: t('workflow.wallet.statusTimeout'), tone: MUTED };
    }
  };

  const errorNote = error && (
    <p role="alert" className="rounded-xl bg-[var(--bg-error)] px-4 py-3 text-sm text-[var(--text-error)]">{error}</p>
  );

  // Đơn đang chờ giữ nguyên gói của nó; muốn đổi gói thì huỷ mã trước.
  const locked = !!order && !settled;
  const activeId = locked ? packages?.find((pkg) => pkg.price === order.amount)?.id : selectedId;

  const bestValue = packages?.length ? packages.reduce((a, b) => (b.credits / b.price > a.credits / a.price ? b : a)) : undefined;

  const choosePackage = (id: string) => {
    if (settled) closeOrder();
    setSelectedId(id);
  };

  const renderPackages = (): ReactNode => packagesFailed ? (
    <div className="mt-4 space-y-3 text-sm">
      <p className="text-[var(--text-error)]">{t('workflow.wallet.topup.loadError')}</p>
      <button type="button" onClick={loadPackages} className={`${LINK} ${TEXT_BTN}`}>{t('workflow.wallet.topup.retry')}</button>
    </div>
  ) : (
    <fieldset className={`mt-5 grid gap-3 ${locked ? '' : 'sm:grid-cols-2'}`} disabled={busy || locked}>
      <legend className="sr-only">{t('workflow.wallet.topup.choose')}</legend>
      {!packages && Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-[92px] animate-pulse rounded-2xl bg-[var(--border-primary)] last:sm:col-span-2 motion-reduce:animate-none" />
      ))}
      {packages?.map((pkg, i) => {
        const active = pkg.id === activeId;
        return (
          <label
            key={pkg.id}
            className={`wallet-pkg relative flex min-h-[92px] items-center gap-4 rounded-2xl border p-4 transition-[transform,background-color,border-color,box-shadow,opacity] duration-300 ease-out ${PACKAGE_TONES[i % PACKAGE_TONES.length]} ${locked ? '' : 'last:sm:col-span-2'} has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--accent-primary)] ${active
              ? 'border-[color:var(--tone)] bg-[color:color-mix(in_srgb,var(--tone)_10%,var(--bg-card))] shadow-[inset_0_0_0_1px_var(--tone),0_10px_24px_-10px_color-mix(in_srgb,var(--tone)_60%,transparent)]'
              : `border-[var(--border-primary)] bg-[color:color-mix(in_srgb,var(--bg-card)_60%,transparent)] ${locked ? 'opacity-45' : 'hover:border-[color:var(--tone)] hover:shadow-[0_14px_28px_-12px_color-mix(in_srgb,var(--tone)_60%,transparent)] motion-safe:hover:-translate-y-1'}`} ${locked ? 'cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <input type="radio" name="credit-package" value={pkg.id} checked={active} onChange={() => choosePackage(pkg.id)} className="sr-only" />
            <span aria-hidden="true" className="wallet-pkg-shine" />
            <CreditIcon className="wallet-pkg-coin h-11 w-11" />
            <span className="min-w-0 flex-1">
              <span className="block whitespace-nowrap text-xl font-extrabold tabular-nums leading-tight text-[var(--text-primary)]">{formatCredits(pkg.credits)} <span className="text-sm font-bold">{t('workflow.wallet.unit')}</span></span>
              <span className={`mt-0.5 block text-lg font-extrabold tabular-nums ${TONE_INK}`}>{formatCurrency(pkg.price)}</span>
            </span>
            {pkg.bonus && (
              <span className="flex flex-col items-end gap-1.5 self-start text-xs font-bold">
                <span className={`rounded-full bg-emerald-500/15 px-2 py-0.5 ${GOOD}`}>{pkg.bonus}</span>
                {pkg === bestValue && !locked && <span className={TONE_INK}>{t('workflow.wallet.bestValue')}</span>}
              </span>
            )}
            {active && (
              <svg aria-hidden="true" viewBox="0 0 20 20" className="absolute bottom-3 right-3 h-5 w-5">
                <circle cx="10" cy="10" r="10" fill="color-mix(in srgb, var(--tone) 65%, black)" />
                <path d="M5.8 10.3l2.8 2.8 5.6-5.9" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </label>
        );
      })}
    </fieldset>
  );

  const renderSummary = (): ReactNode => (
    <>
      <h2 className="text-xl font-extrabold text-balance text-[var(--text-primary)]">
        {selected ? fill(t('workflow.wallet.topup.receive'), { credits: formatCredits(selected.credits) }) : t('workflow.wallet.topup.title')}
      </h2>
      <dl className="mt-3 divide-y divide-[var(--border-primary)]">
        <SummaryRow label={t('workflow.wallet.topup.pay')} value={selected ? formatCurrency(selected.price) : '…'} />
        <SummaryRow credit label={t('workflow.wallet.balance')} value={`${formatCredits(balance)} ${t('workflow.wallet.unit')}`} />
        <SummaryRow credit label={t('workflow.wallet.topup.after')} value={selected ? `${formatCredits(balance + selected.credits)} ${t('workflow.wallet.unit')}` : '…'} strong />
      </dl>
      <div className="mt-4 space-y-4">
        {errorNote}
        <button type="button" onClick={handleCreate} disabled={busy || !selected} className={PRIMARY_BTN}>
          {busy ? t('workflow.wallet.topup.creating') : fill(t('workflow.wallet.topup.submit'), { price: selected ? formatCurrency(selected.price) : '' })}
        </button>
        <p className={`text-sm leading-relaxed ${MUTED}`}>{t('workflow.wallet.topup.note')}</p>
      </div>
    </>
  );

  const renderResult = (current: Order): ReactNode => {
    const done = orderStatus === 'completed';
    return (
      <div role="status" className={`space-y-4 ${done ? 'text-center' : ''}`}>
        {done && <SuccessMark />}
        <h2 className={`text-xl font-extrabold text-balance ${done ? GOOD : 'text-[var(--text-error)]'}`}>
          {done ? fill(t('workflow.wallet.pay.doneTitle'), { credits: formatCredits(current.credits) }) : t('workflow.wallet.pay.failedTitle')}
        </h2>
        <p className="text-[var(--text-primary)]">
          {done ? t('workflow.wallet.pay.doneBody') : fill(t('workflow.wallet.pay.failedBody'), { code: current.code })}
        </p>
        {!done && <Link to="/contact" className={PRIMARY_BTN}>{t('workflow.wallet.pay.contact')}</Link>}
        <button type="button" onClick={closeOrder} className={done ? PRIMARY_BTN : `${LINK} ${TEXT_BTN}`}>{t('workflow.wallet.pay.topupMore')}</button>
      </div>
    );
  };

  const renderPayment = (current: Order): ReactNode => {
    const price = formatCurrency(current.amount);
    const expired = orderStatus === 'expired';
    return (
      <>
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-extrabold text-balance text-[var(--text-primary)]">{fill(t('workflow.wallet.pay.title'), { price })}</h2>
          {!expired && (
            <p className="shrink-0 text-right">
              <span className={`block text-xs ${MUTED}`}>{t('workflow.wallet.pay.expires')}</span>
              <span className={`font-extrabold tabular-nums ${secondsLeft < 60 ? 'text-[var(--text-error)]' : 'text-[var(--text-primary)]'}`}>{formatCountdown(secondsLeft)}</span>
            </p>
          )}
        </div>

        {!expired && (
          <div className="mt-4 grid items-center gap-x-8 gap-y-3 sm:grid-cols-[260px_minmax(0,1fr)]">
            <div className="mx-auto w-full max-w-[260px] space-y-3">
              <img
                src={current.qrCodeUrl}
                alt={fill(t('workflow.wallet.pay.qrAlt'), { price, code: current.code })}
                width={540}
                height={640}
                className="h-auto w-full rounded-xl bg-white"
              />
              <button type="button" onClick={handleSaveQr} disabled={savingQr} className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-2 font-bold text-[var(--text-primary)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--tone)_22%,transparent)] disabled:cursor-not-allowed disabled:opacity-50 ${TONE.sky} ${TONE_BORDER} ${TONE_BG}`}>
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 20h14" /></svg>
                {t(savingQr ? 'workflow.wallet.pay.savingQr' : 'workflow.wallet.pay.saveQr')}
              </button>
            </div>
            <dl className="divide-y divide-[var(--border-primary)]">
              <div className="py-2.5">
                <dt className={`text-xs ${MUTED}`}>{t('workflow.wallet.pay.bank')}</dt>
                <dd className="font-semibold text-[var(--text-primary)]">{current.bankInfo.bankName}, {current.bankInfo.accountHolder}</dd>
              </div>
              <CopyRow label={t('workflow.wallet.pay.account')} value={current.bankInfo.accountNumber} />
              <CopyRow label={t('workflow.wallet.pay.amount')} value={price} copyValue={String(current.amount)} />
              <CopyRow label={t('workflow.wallet.pay.content')} value={current.code} strong />
            </dl>
          </div>
        )}

        <div className="mt-3 space-y-4 text-sm leading-relaxed">
          {!expired && <p className="text-base font-bold text-[var(--text-error)]">{fill(t('workflow.wallet.pay.keepContent'), { credits: formatCredits(current.credits) })}</p>}
          <p role="status" className={`text-[var(--text-primary)] ${expired ? '' : 'flex gap-3 rounded-xl bg-[color:color-mix(in_srgb,var(--accent-primary)_12%,transparent)] px-4 py-3'}`}>
            {!expired && <span aria-hidden="true" className="mt-1.5 h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-emerald-500 motion-reduce:animate-none" />}
            <span>{t(expired ? 'workflow.wallet.pay.expired' : 'workflow.wallet.pay.waiting')}</span>
          </p>
          {errorNote}
          {expired ? (
            <button type="button" onClick={closeOrder} className={PRIMARY_BTN}>{t('workflow.wallet.pay.newCode')}</button>
          ) : (
            <div className="space-y-2 text-center">
              <button type="button" onClick={handleCancel} disabled={busy} className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-[color:color-mix(in_srgb,var(--text-error)_55%,transparent)] px-5 py-3 text-base font-bold text-[var(--text-error)] transition-colors hover:bg-[var(--bg-error)] disabled:cursor-not-allowed disabled:opacity-50">
                {t(busy ? 'workflow.wallet.pay.canceling' : 'workflow.wallet.pay.cancel')}
              </button>
              <p className={MUTED}>{t('workflow.wallet.pay.cancelHint')}</p>
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 md:pt-14">
      <header className="flex flex-col gap-6 rounded-3xl bg-gradient-to-r from-sky-700 to-teal-700 p-6 text-white sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">{t('workflow.wallet.title')}</h1>
          <p className="mt-2 max-w-[46ch] text-pretty">{t('workflow.wallet.intro')}</p>
        </div>
        <div className="sm:text-right">
          <p>
            <span className="block text-sm">{t('workflow.wallet.balance')}</span>
            <CreditIcon className="mr-2.5 h-10 w-10 align-[-0.3em]" />
            <span className="text-5xl font-extrabold tabular-nums tracking-tight">{formatCredits(balance)}</span>{' '}
            <span className="text-lg font-bold">{t('workflow.wallet.unit')}</span>
          </p>
          {credited > 0 && (
            <p className="animate-slide-up mt-2 inline-block rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-amber-950 motion-reduce:animate-none">
              {fill(t('workflow.wallet.credited'), { credits: formatCredits(credited) })}
            </p>
          )}
        </div>
      </header>

      <div className={`mt-10 grid grid-cols-1 items-start gap-8 lg:gap-10 ${locked ? 'lg:grid-cols-[300px_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_380px]'}`}>
        <section aria-labelledby="wallet-packages" className={locked ? 'max-lg:hidden' : ''}>
          <h2 id="wallet-packages" className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">{t('workflow.wallet.topup.choose')}</h2>
          {locked && <p className={`mt-2 text-sm ${MUTED}`}>{fill(t('workflow.wallet.topup.locked'), { code: order.code })}</p>}
          {renderPackages()}
        </section>

        <section ref={panelRef} tabIndex={-1} aria-label={t('workflow.wallet.topup.title')} className={`${PANEL} scroll-mt-24 p-5 outline-none sm:p-6`}>
          {!order ? renderSummary() : settled ? renderResult(order) : renderPayment(order)}
          {order && orderStatus !== 'completed' && (
            <div className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${TONE.amber} ${TONE_BORDER} ${TONE_BG}`}>
              <p className="grow-[99] font-bold text-balance text-[var(--text-primary)]">{t('workflow.wallet.pay.notReceived')}</p>
              <a href={SUPPORT.zaloUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] max-w-full grow items-center justify-center gap-2 rounded-xl bg-sky-700 px-3 py-2.5 font-bold tabular-nums text-white transition-colors hover:bg-sky-800">
                <ZaloIcon />
                {fill(t('workflow.wallet.pay.contactZalo'), { phone: SUPPORT.phone })}
              </a>
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="wallet-services" className="mt-16">
        <h2 id="wallet-services" className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">{t('workflow.wallet.services.title')}</h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {CREDIT_SERVICES.map((service) => (
            <li key={service.key} className={`rounded-2xl border p-5 ${service.tone} ${TONE_BORDER} ${TONE_BG} ${service.prices ? 'lg:col-span-3' : 'last:sm:col-span-2 lg:col-span-2 last:lg:col-span-2'}`}>
              <div className="flex gap-4">
                <span aria-hidden="true" className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg ${TONE_INK}`}>
                  {service.tool ? STUDIO_TOOLS.find((tool) => tool.key === service.tool)?.logo : <GraduationCapIcon size={36} />}
                </span>
                <div className="min-w-0">
                  <h3 className="text-lg font-bold">
                    <Link to={service.to} className="text-[var(--text-primary)] underline decoration-[color:var(--tone)] decoration-2 underline-offset-4 hover:decoration-current">{t(service.titleKey)}</Link>
                  </h3>
                  <p className={`mt-1 text-sm leading-relaxed text-pretty ${MUTED}`}>{t(`workflow.wallet.services.${service.descKey}`)}</p>
                </div>
              </div>
              {service.prices ? (
                <ul className="mt-4 divide-y divide-[color:color-mix(in_srgb,var(--tone)_28%,transparent)] text-sm">
                  {service.prices.map(({ labelKey, credits }) => (
                    <li key={labelKey} className="flex items-baseline justify-between gap-4 py-2.5 text-[var(--text-primary)]">
                      <span>{t(`workflow.wallet.services.${labelKey}`)}</span>
                      <span className="shrink-0 text-right">
                        <span className={`text-base font-extrabold tabular-nums ${TONE_INK}`}><CreditIcon className="mr-1.5 h-4 w-4 align-[-0.15em]" />{formatCredits(credits)}</span>
                        <span className={`block text-xs ${balance >= credits ? GOOD : MUTED}`}>
                          {balance >= credits
                            ? t('workflow.wallet.services.affordable')
                            : fill(t('workflow.wallet.services.missing'), { credits: formatCredits(credits - balance) })}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={`mt-4 text-sm font-semibold leading-relaxed text-pretty ${TONE_INK}`}>{fill(t(`workflow.wallet.services.${service.noteKey}`), { credits: formatCredits(PRO_MIN_LIFETIME_CREDITS) })}</p>
              )}
            </li>
          ))}
        </ul>
        <p className={`mt-4 max-w-[65ch] text-sm leading-relaxed ${MUTED}`}>
          {t('workflow.wallet.services.briefNote')}{' '}
          <Link to="/contact" className={`whitespace-nowrap ${LINK} ${TEXT_BTN}`}>{t('workflow.wallet.services.briefLink')}</Link>
        </p>
      </section>

      <section aria-label={t('workflow.wallet.history')} className="mt-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button type="button" onClick={() => setShowHistory((open) => !open)} aria-expanded={showHistory} className={`inline-flex min-h-[48px] items-center gap-2 rounded-xl border px-5 font-bold text-[var(--text-primary)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--tone)_20%,transparent)] ${TONE.sky} ${TONE_BORDER} ${TONE_BG}`}>
            {t(showHistory ? 'workflow.wallet.historyHide' : 'workflow.wallet.historyShow')}
            <span aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${showHistory ? 'rotate-180' : ''}`}><ChevronDownIcon /></span>
          </button>
          {showHistory && (
            <button type="button" onClick={loadHistory} disabled={historyLoading} className={`min-h-[44px] text-sm ${LINK} ${TEXT_BTN}`}>
              {t(historyLoading ? 'workflow.wallet.historyLoading' : 'workflow.wallet.historyReload')}
            </button>
          )}
        </div>
        {!showHistory ? null : historyFailed ? (
          <p role="alert" className="mt-4 text-sm text-[var(--text-error)]">{t('workflow.wallet.historyError')}</p>
        ) : !history ? (
          <div className="mt-4 h-40 animate-pulse rounded-2xl bg-[var(--border-primary)] motion-reduce:animate-none" />
        ) : history.length === 0 ? (
          <p className={`mt-4 ${MUTED}`}>{t('workflow.wallet.historyEmpty')}</p>
        ) : (
          <table className="mt-4 w-full border-collapse text-left text-sm text-[var(--text-primary)]">
            <thead>
              <tr className={`border-b border-[var(--border-primary)] text-xs ${MUTED}`}>
                <th scope="col" className="py-3 pr-4 font-semibold">{t('workflow.wallet.txContent')}</th>
                <th scope="col" className="hidden py-3 pr-4 font-semibold sm:table-cell">{t('workflow.wallet.colTime')}</th>
                <th scope="col" className="hidden py-3 pr-4 font-semibold sm:table-cell">{t('workflow.wallet.colStatus')}</th>
                <th scope="col" className="py-3 text-right font-semibold">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-primary)]">
              {history.map((tx) => {
                const status = getStatus(tx.status);
                const credited = tx.status === 'completed';
                return (
                  <tr key={tx._id} className="align-top">
                    <td className="py-4 pr-4">
                      <p className="font-semibold">{getTransactionLabel(tx)}</p>
                      {tx.description && <p className={`mt-0.5 ${MUTED}`}>{tx.description}</p>}
                      <p className={`mt-0.5 break-all text-xs ${MUTED}`}>{tx.transactionCode}</p>
                      <p className="mt-1 text-xs sm:hidden">
                        <span className={MUTED}>{formatDate(tx.createdAt)}</span>{' '}
                        <span className={`ml-2 font-semibold ${status.tone}`}>{status.text}</span>
                      </p>
                    </td>
                    <td className={`hidden whitespace-nowrap py-4 pr-4 tabular-nums sm:table-cell ${MUTED}`}>{formatDate(tx.createdAt)}</td>
                    <td className={`hidden whitespace-nowrap py-4 pr-4 font-semibold sm:table-cell ${status.tone}`}>{status.text}</td>
                    <td className={`whitespace-nowrap py-4 text-right font-bold tabular-nums ${!credited ? MUTED : tx.credits >= 0 ? GOOD : ''}`}>
                      {credited && tx.credits >= 0 ? '+' : ''}{formatCredits(tx.credits)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
