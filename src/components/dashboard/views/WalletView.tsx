import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../../i18n/context';
import { useAuth } from '../../../auth/context';
import { STUDIO_TOOLS, type StudioToolKey } from '../../studio/StudioToolTile';
import { GraduationCapIcon } from '../../icons';
import {
  buildVietQrUrl,
  cancelTransaction,
  checkTransactionStatus,
  confirmPayment,
  createPaymentRequest,
  formatCurrency,
  formatDate,
  getBankInfo,
  getCreditPackages,
  getPaymentHistory,
  getPendingTransactions,
  isWalletTopup,
  type BankInfo,
  type CreditPackage,
  type Transaction,
} from '../../../services/paymentService';

const POLL_MS = 5000;

const PANEL = 'rounded-2xl border border-[var(--border-primary)] bg-[var(--bg-card)]';
const MUTED = 'text-[color:color-mix(in_srgb,var(--text-primary)_74%,transparent)]';
const PRIMARY_BTN = 'inline-flex w-full items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 py-3 font-bold text-[var(--text-on-accent)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50';
const TEXT_BTN = 'rounded font-semibold underline underline-offset-4 decoration-[var(--border-primary)] hover:decoration-current disabled:opacity-50';
const LINK = 'text-[var(--accent-primary-hover)]';
const GOOD = 'text-emerald-700 dark:text-emerald-400';

interface CreditService {
  key: string;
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
    key: 'led', tool: 'ledStudio', to: '/studio/led-studio#plans', titleKey: 'studio.hub.cards.ledStudio.title', descKey: 'ledDesc',
    prices: [
      { labelKey: 'ledPro', credits: 14900 },
      { labelKey: 'ledUnlock', credits: 2000 },
      { labelKey: 'ledExport', credits: 500 },
    ],
  },
  {
    key: 'crm', tool: 'crm', to: '/studio/crm#subscription', titleKey: 'studio.hub.cards.crm.title', descKey: 'crmDesc',
    prices: [
      { labelKey: 'crmMonthly', credits: 10000 },
      { labelKey: 'crmAi', credits: 5000 },
    ],
  },
  { key: 'courses', to: '/courses', titleKey: 'workflow.wallet.services.courses', descKey: 'coursesDesc', noteKey: 'coursesPrice' },
  { key: 'vocab', tool: 'vocab', to: '/studio/vocab', titleKey: 'studio.hub.cards.vocab.title', descKey: 'vocabDesc', noteKey: 'vocabPrice' },
  { key: 'library', tool: 'eventLibrary', to: '/studio/event-library', titleKey: 'studio.hub.cards.eventLibrary.title', descKey: 'libraryDesc', noteKey: 'libraryPrice' },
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

type OrderStatus = 'waiting' | 'confirmed' | 'expired' | 'completed' | 'failed';

const fill = (text: string, values: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);

const formatCountdown = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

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
  const [error, setError] = useState('');

  const [history, setHistory] = useState<Transaction[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(true);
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

  const openOrder = useCallback((tx: Pick<Transaction, '_id' | 'transactionCode' | 'amount' | 'credits'> & { expiresAt: string | null; confirmedAt?: string | null }, bankInfo: BankInfo, qrCodeUrl: string) => {
    setOrder({
      id: tx._id,
      code: tx.transactionCode,
      amount: tx.amount,
      credits: tx.credits,
      expiresAt: tx.expiresAt ? new Date(tx.expiresAt).getTime() : Date.now() + 30 * 60_000,
      qrCodeUrl,
      bankInfo,
    });
    setOrderStatus(tx.confirmedAt ? 'confirmed' : 'waiting');
  }, []);

  useEffect(() => {
    void loadPackages();
    void loadHistory();
  }, [loadPackages, loadHistory]);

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

  // Đếm ngược theo hạn của server. Hết giờ KHÔNG huỷ đơn: huỷ là xoá, tiền đến muộn sẽ mất dấu.
  const orderExpiresAt = order?.expiresAt;
  useEffect(() => {
    if (!orderExpiresAt) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((orderExpiresAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) setOrderStatus((status) => (status === 'waiting' || status === 'confirmed' ? 'expired' : status));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [orderExpiresAt]);

  // Tự nhận kết quả từ webhook ngân hàng, kể cả khi mã đã hết hạn.
  const orderId = order?.id;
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
        void loadHistory();
        if (status === 'completed') void refreshUser();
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
  }, [orderId, settled, loadHistory, refreshUser]);

  const closeOrder = () => {
    setOrder(null);
    setOrderStatus('waiting');
    setError('');
  };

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

  const handleConfirm = () => {
    if (!order) return;
    setOrderStatus('confirmed');
    confirmPayment(order.id).catch((err) => console.error('Failed to confirm payment:', err));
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

  const renderChooser = (): ReactNode => (
    <>
      <h2 className="text-xl font-extrabold text-[var(--text-primary)]">{t('workflow.wallet.topup.title')}</h2>
      {packagesFailed ? (
        <div className="mt-4 space-y-3 text-sm">
          <p className="text-[var(--text-error)]">{t('workflow.wallet.topup.loadError')}</p>
          <button type="button" onClick={loadPackages} className={`${LINK} ${TEXT_BTN}`}>{t('workflow.wallet.topup.retry')}</button>
        </div>
      ) : (
        <>
          <fieldset className="mt-3" disabled={busy}>
            <legend className="sr-only">{t('workflow.wallet.topup.choose')}</legend>
            {!packages && Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="my-2 h-12 animate-pulse rounded-xl bg-[var(--border-primary)] motion-reduce:animate-none" />
            ))}
            {packages?.map((pkg) => {
              const active = pkg.id === selectedId;
              return (
                <label
                  key={pkg.id}
                  className={`-mx-3 flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition-colors ${active ? 'bg-[color:color-mix(in_srgb,var(--accent-primary)_16%,transparent)]' : 'hover:bg-[color:color-mix(in_srgb,var(--accent-primary)_7%,transparent)]'}`}
                >
                  <input type="radio" name="credit-package" value={pkg.id} checked={active} onChange={() => setSelectedId(pkg.id)} className="h-4 w-4 shrink-0 accent-[var(--accent-primary)]" />
                  <span className="min-w-0 flex-1 text-[var(--text-primary)]">
                    <span className="font-bold tabular-nums">{formatCredits(pkg.credits)} {t('workflow.wallet.unit')}</span>
                    {pkg.bonus && <span className={`ml-2 text-sm font-bold ${GOOD}`}>{pkg.bonus}</span>}
                    {pkg.popular && <span className={`block text-xs ${MUTED}`}>{t('workflow.wallet.popular')}</span>}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-[var(--text-primary)]">{formatCurrency(pkg.price)}</span>
                </label>
              );
            })}
          </fieldset>
          <div className="mt-4 space-y-4 border-t border-[var(--border-primary)] pt-4">
            <p className="flex items-baseline justify-between gap-4 text-sm text-[var(--text-primary)]">
              <span className={MUTED}>{t('workflow.wallet.topup.after')}</span>
              <span className="text-base font-extrabold tabular-nums">{selected ? `${formatCredits(balance + selected.credits)} ${t('workflow.wallet.unit')}` : '…'}</span>
            </p>
            {errorNote}
            <button type="button" onClick={handleCreate} disabled={busy || !selected} className={PRIMARY_BTN}>
              {busy ? t('workflow.wallet.topup.creating') : fill(t('workflow.wallet.topup.submit'), { price: selected ? formatCurrency(selected.price) : '' })}
            </button>
            <p className={`text-sm leading-relaxed ${MUTED}`}>{t('workflow.wallet.topup.note')}</p>
          </div>
        </>
      )}
    </>
  );

  const renderResult = (current: Order): ReactNode => {
    const done = orderStatus === 'completed';
    return (
      <div role="status" className="space-y-4">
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
          <>
            <img
              src={current.qrCodeUrl}
              alt={fill(t('workflow.wallet.pay.qrAlt'), { price, code: current.code })}
              width={540}
              height={640}
              className="mx-auto mt-4 h-auto w-full max-w-[260px] rounded-xl bg-white"
            />
            <dl className="mt-3 divide-y divide-[var(--border-primary)]">
              <div className="py-2.5">
                <dt className={`text-xs ${MUTED}`}>{t('workflow.wallet.pay.bank')}</dt>
                <dd className="font-semibold text-[var(--text-primary)]">{current.bankInfo.bankName}, {current.bankInfo.accountHolder}</dd>
              </div>
              <CopyRow label={t('workflow.wallet.pay.account')} value={current.bankInfo.accountNumber} />
              <CopyRow label={t('workflow.wallet.pay.amount')} value={price} copyValue={String(current.amount)} />
              <CopyRow label={t('workflow.wallet.pay.content')} value={current.code} strong />
            </dl>
          </>
        )}

        <div className="mt-3 space-y-4 text-sm leading-relaxed">
          <p role="status" className="text-[var(--text-primary)]">
            {expired
              ? t('workflow.wallet.pay.expired')
              : orderStatus === 'confirmed'
                ? t('workflow.wallet.pay.waiting')
                : fill(t('workflow.wallet.pay.keepContent'), { credits: formatCredits(current.credits) })}
          </p>
          {errorNote}
          {expired && <button type="button" onClick={closeOrder} className={PRIMARY_BTN}>{t('workflow.wallet.pay.newCode')}</button>}
          {orderStatus === 'waiting' && (
            <>
              <button type="button" onClick={handleConfirm} disabled={busy} className={PRIMARY_BTN}>{t('workflow.wallet.pay.confirm')}</button>
              <p className={MUTED}>
                <button type="button" onClick={handleCancel} disabled={busy} className={`mr-2 text-[var(--text-primary)] ${TEXT_BTN}`}>{t('workflow.wallet.pay.cancel')}</button>
                {t('workflow.wallet.pay.cancelHint')}
              </p>
            </>
          )}
        </div>
      </>
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 pb-20 pt-10 sm:px-6 md:pt-14">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--text-primary)] md:text-4xl">{t('workflow.wallet.title')}</h1>
          <p className={`mt-2 max-w-[46ch] text-pretty ${MUTED}`}>{t('workflow.wallet.intro')}</p>
        </div>
        <p className="text-[var(--text-primary)] sm:text-right">
          <span className={`block text-sm ${MUTED}`}>{t('workflow.wallet.balance')}</span>
          <span className="text-4xl font-extrabold tabular-nums tracking-tight">{formatCredits(balance)}</span>{' '}
          <span className="text-lg font-bold">{t('workflow.wallet.unit')}</span>
        </p>
      </header>

      <div className="mt-10 grid grid-cols-1 items-start gap-12 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section ref={panelRef} tabIndex={-1} aria-label={t('workflow.wallet.topup.title')} className={`${PANEL} scroll-mt-24 p-5 outline-none sm:p-6 lg:order-2 ${order ? '' : 'lg:sticky lg:top-24'}`}>
          {!order ? renderChooser() : settled ? renderResult(order) : renderPayment(order)}
        </section>

        <section aria-labelledby="wallet-services" className="lg:order-1">
          <h2 id="wallet-services" className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">{t('workflow.wallet.services.title')}</h2>
          <ul className="mt-4 divide-y divide-[var(--border-primary)] border-y border-[var(--border-primary)]">
            {CREDIT_SERVICES.map((service) => (
              <li key={service.key} className="grid gap-x-8 gap-y-4 py-5 sm:grid-cols-2">
                <div className="flex gap-4">
                  <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg text-[var(--accent-primary)]">
                    {service.tool ? STUDIO_TOOLS.find((tool) => tool.key === service.tool)?.logo : <GraduationCapIcon size={32} />}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-bold">
                      <Link to={service.to} className="text-[var(--text-primary)] underline decoration-[var(--border-primary)] underline-offset-4 transition-colors hover:text-[var(--accent-primary)] hover:decoration-current">{t(service.titleKey)}</Link>
                    </h3>
                    <p className={`mt-1 text-sm leading-relaxed text-pretty ${MUTED}`}>{t(`workflow.wallet.services.${service.descKey}`)}</p>
                  </div>
                </div>
                {service.prices ? (
                  <ul className="space-y-2.5 pl-[60px] text-sm sm:pl-0">
                    {service.prices.map(({ labelKey, credits }) => (
                      <li key={labelKey} className="flex items-baseline justify-between gap-4 text-[var(--text-primary)]">
                        <span>{t(`workflow.wallet.services.${labelKey}`)}</span>
                        <span className="shrink-0 text-right">
                          <span className="font-bold tabular-nums">{formatCredits(credits)}</span>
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
                  <p className="pl-[60px] text-sm leading-relaxed text-pretty text-[var(--text-primary)] sm:pl-0">{t(`workflow.wallet.services.${service.noteKey}`)}</p>
                )}
              </li>
            ))}
          </ul>
          <p className={`mt-4 max-w-[65ch] text-sm leading-relaxed ${MUTED}`}>
            {t('workflow.wallet.services.briefNote')}{' '}
            <Link to="/contact" className={`whitespace-nowrap ${LINK} ${TEXT_BTN}`}>{t('workflow.wallet.services.briefLink')}</Link>
          </p>
        </section>
      </div>

      <section aria-labelledby="wallet-history" className="mt-16">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="wallet-history" className="text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">{t('workflow.wallet.history')}</h2>
          <button type="button" onClick={loadHistory} disabled={historyLoading} className={`min-h-[44px] text-sm ${LINK} ${TEXT_BTN}`}>
            {t(historyLoading ? 'workflow.wallet.historyLoading' : 'workflow.wallet.historyReload')}
          </button>
        </div>
        {historyFailed ? (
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
