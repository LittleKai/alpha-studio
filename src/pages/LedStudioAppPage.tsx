import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/context';
import { useTranslation } from '../i18n/context';
import SEOHead from '../components/ui/SEOHead';
import PageLoader from '../components/ui/PageLoader';
import LedStudioMyProjectsDrawer from '../components/studio/LedStudioMyProjectsDrawer';
import {
  LED_STUDIO_API_BASE,
  type LedStudioGateState,
  acquireLedStudioSessionTicket,
  resolveLedStudioTicketGate,
  listLedStudioWorkspaceProjects
} from '../services/ledStudioService';

const Login = lazy(() => import('../components/ui/Login'));

const TICKET_RENEW_INTERVAL_MS = 10 * 60 * 1000;

export default function LedStudioAppPage() {
  const { t, language } = useTranslation();
  const { user, token, isAuthenticated, isLoading: authLoading, logout } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const shareToken = searchParams.get('share')?.trim() || null;
  const openGuideAction = searchParams.get('openGuideAction')?.trim().replace(/[^a-z0-9_]/gi, '') || null;
  const openGuideTour = searchParams.get('openGuideTour')?.trim().replace(/[^a-z0-9_]/gi, '') || null;
  const bridgeReadyParam = searchParams.get('bridge')?.trim().toLowerCase() === 'ready';
  const pendingBridgeReadyRef = useRef<boolean>(false);

  // Consume ?bridge=ready once at top-level so F5 / reload does not re-trigger the probe/toast
  useEffect(() => {
    if (!bridgeReadyParam) return;
    pendingBridgeReadyRef.current = true;
    const next = new URLSearchParams(searchParams);
    next.delete('bridge');
    setSearchParams(next, { replace: true });
  }, [bridgeReadyParam, searchParams, setSearchParams]);

  const [gateState, setGateState] = useState<LedStudioGateState>('idle');
  const gateStateRef = useRef<LedStudioGateState>('idle');
  const [shareTitle, setShareTitle] = useState<string>('');
  const [sharePasswordInput, setSharePasswordInput] = useState<string>('');
  const [verifiedSharePassword, setVerifiedSharePassword] = useState<string>('');
  const verifiedSharePasswordRef = useRef<string>('');
  const prevShareTokenRef = useRef<string | null>(shareToken);
  const [passwordError, setPasswordError] = useState<boolean>(false);
  const [showLoginDialog, setShowLoginDialog] = useState<boolean>(false);
  const ticketRequestSeqRef = useRef<number>(0);
  const hadAuthSessionRef = useRef<boolean>(Boolean(isAuthenticated && token));
  const autoOpenedIdleLoginRef = useRef<boolean>(false);
  const [workspaceReady, setWorkspaceReady] = useState<boolean>(false);
  const [projectsOpen, setProjectsOpen] = useState<boolean>(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const prevWorkspaceStatusRef = useRef<{ projectId: string | null; syncState: string }>({
    projectId: null,
    syncState: 'idle'
  });
  const [slotSummary, setSlotSummary] = useState<{ used: number; max: number } | null>(null);
  const [drawerRefreshKey, setDrawerRefreshKey] = useState<number>(0);

  const postSlotsToIframe = useCallback((slots: { used: number; max: number } | null) => {
    if (!slots) return;
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      { type: 'ALPHA_LED_WORKSPACE_SLOTS', used: slots.used, max: slots.max },
      window.location.origin
    );
  }, []);

  const updateGateState = useCallback((next: LedStudioGateState) => {
    gateStateRef.current = next;
    setGateState(next);
  }, []);

  const syncWithIframe = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const isRolePro = Boolean(user && ['admin', 'partner'].includes(user.role));
    const lumi = (user as { lumiStage?: { plan?: string; expiresAt?: string } } | null)?.lumiStage;
    const isSubActive = Boolean(
      lumi?.plan && lumi.plan !== 'free' && lumi.expiresAt && new Date(lumi.expiresAt).getTime() > Date.now()
    );
    win.postMessage(
      {
        type: 'ALPHA_STUDIO_SYNC',
        locale: language,
        token: token || null,
        user: user ? { id: user._id, name: user.name, role: user.role } : null,
        proActive: isRolePro || isSubActive,
        shareToken: shareToken || null,
        sharePassword: verifiedSharePassword || null,
        apiBaseUrl: LED_STUDIO_API_BASE
      },
      window.location.origin
    );
    if (slotSummary) {
      postSlotsToIframe(slotSummary);
    }
    if (pendingBridgeReadyRef.current) {
      pendingBridgeReadyRef.current = false;
      win.postMessage({ type: 'ALPHA_BRIDGE_READY_SIGNAL' }, window.location.origin);
    }
  }, [language, token, user, shareToken, verifiedSharePassword, slotSummary, postSlotsToIframe]);

  useEffect(() => {
    if (shareToken || gateState !== 'ready' || !token) {
      setWorkspaceReady(false);
      return;
    }
    const refreshSlots = () => {
      void listLedStudioWorkspaceProjects(token)
        .then((res) => {
          const next = { used: res.usedSlots, max: res.maxSlots };
          setSlotSummary(next);
          postSlotsToIframe(next);
        })
        .catch(() => {});
    };
    refreshSlots();

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ALPHA_LED_WORKSPACE_STATUS') {
        setWorkspaceReady(true);
        const nextProjectId = msg.projectId || null;
        const nextSyncState = msg.syncState || 'idle';
        const prev = prevWorkspaceStatusRef.current;
        const shouldRefreshSlots =
          nextProjectId !== prev.projectId ||
          (nextSyncState === 'saved' && prev.syncState !== 'saved');
        prevWorkspaceStatusRef.current = { projectId: nextProjectId, syncState: nextSyncState };
        setActiveProjectId(nextProjectId);
        if (shouldRefreshSlots) {
          refreshSlots();
        }
      } else if (msg.type === 'ALPHA_LED_WORKSPACE_QUOTA_FULL' || msg.type === 'ALPHA_LED_WORKSPACE_OPEN_DRAWER') {
        setProjectsOpen(true);
      } else if (msg.type === 'ALPHA_LED_WORKSPACE_REFRESH') {
        refreshSlots();
        setDrawerRefreshKey((k) => k + 1);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [shareToken, gateState, token, postSlotsToIframe]);

  const requestTicket = useCallback(
    async (opts: { password?: string; silentRenewal?: boolean } = {}) => {
      const seq = ++ticketRequestSeqRef.current;
      const effectivePassword = opts.password ?? verifiedSharePasswordRef.current;
      if (!opts.silentRenewal) {
        updateGateState('verifying');
        setPasswordError(false);
      }

      const res = await acquireLedStudioSessionTicket({
        token: shareToken ? null : token,
        shareToken,
        password: effectivePassword || null
      });

      if (seq !== ticketRequestSeqRef.current) {
        return false;
      }

      const outcome = resolveLedStudioTicketGate(res, {
        hasShareToken: Boolean(shareToken),
        silentRenewal: Boolean(opts.silentRenewal),
        currentGateState: gateStateRef.current
      });

      if (outcome.ok) {
        if (shareToken && effectivePassword) {
          verifiedSharePasswordRef.current = effectivePassword;
          setVerifiedSharePassword(effectivePassword);
          try {
            window.sessionStorage?.setItem(`lumi_share_pwd_${shareToken}`, effectivePassword);
          } catch {
            // ignore storage errors
          }
        }
        updateGateState('ready');
        return true;
      }

      if (outcome.title) setShareTitle(outcome.title);
      setPasswordError(outcome.passwordError);
      updateGateState(outcome.nextGateState);
      if (outcome.nextGateState === 'session_expired') {
        hadAuthSessionRef.current = false;
        setShowLoginDialog(true);
        void logout();
      }
      return false;
    },
    [shareToken, token, updateGateState, logout]
  );

  // Acquire initial session ticket when authenticated or visiting a ?share= link
  useEffect(() => {
    const shareChanged = prevShareTokenRef.current !== shareToken;
    if (shareChanged) {
      prevShareTokenRef.current = shareToken;
      verifiedSharePasswordRef.current = '';
      setVerifiedSharePassword('');
      setShareTitle('');
      setSharePasswordInput('');
      setPasswordError(false);
    }

    if (shareToken) {
      autoOpenedIdleLoginRef.current = false;
      setShowLoginDialog(false);
      void requestTicket({ silentRenewal: !shareChanged && gateStateRef.current === 'ready' });
      return;
    }
    if (authLoading) return;
    if (!isAuthenticated || !token) {
      ticketRequestSeqRef.current += 1;
      if (hadAuthSessionRef.current) {
        hadAuthSessionRef.current = false;
        updateGateState('session_expired');
        setShowLoginDialog(true);
      } else if (gateStateRef.current !== 'session_expired') {
        updateGateState('idle');
        if (!autoOpenedIdleLoginRef.current) {
          autoOpenedIdleLoginRef.current = true;
          setShowLoginDialog(true);
        }
      }
      return;
    }
    hadAuthSessionRef.current = true;
    autoOpenedIdleLoginRef.current = false;
    setShowLoginDialog(false);
    void requestTicket({ silentRenewal: !shareChanged && gateStateRef.current === 'ready' });
  }, [shareToken, authLoading, isAuthenticated, token, requestTicket, updateGateState]);

  // Keep iframe synced when locale/auth changes
  useEffect(() => {
    if (gateState === 'ready') {
      syncWithIframe();
    }
  }, [gateState, syncWithIframe]);

  // Resilient ticket renewal: 10-min interval + visibilitychange + focus + online + iframe 403 retry handshake
  useEffect(() => {
    if (gateState !== 'ready') return;

    const renewSilently = () => {
      if (document.visibilityState === 'hidden') return;
      void requestTicket({ silentRenewal: true });
    };

    const intervalId = window.setInterval(renewSilently, TICKET_RENEW_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestTicket({ silentRenewal: true });
      }
    };
    const onFocusOrOnline = () => {
      void requestTicket({ silentRenewal: true });
    };
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'LUMI_REQUEST_TICKET_REFRESH') {
        const ok = await requestTicket({ silentRenewal: true });
        iframeRef.current?.contentWindow?.postMessage(
          { type: 'LUMI_TICKET_REFRESHED', ok },
          window.location.origin
        );
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    window.addEventListener('message', onMessage);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      window.removeEventListener('message', onMessage);
    };
  }, [gateState, requestTicket]);

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sharePasswordInput.trim();
    if (!trimmed) return;
    void requestTicket({ password: trimmed });
  };

  const seoHead = (
    <SEOHead
      title={t('studio.ledStudio.seoTitle')}
      description={t('studio.ledStudio.seoDesc')}
      path="/studio/led-studio/app"
      noindex
    />
  );

  // 1. Active verified studio or share session -> mount protected 3D iframe
  if (gateState === 'ready') {
    const iframeParams = new URLSearchParams();
    if (shareToken) iframeParams.set('share', shareToken);
    if (openGuideAction) iframeParams.set('openGuideAction', openGuideAction);
    if (openGuideTour) iframeParams.set('openGuideTour', openGuideTour);
    if (LED_STUDIO_API_BASE) iframeParams.set('apiBase', LED_STUDIO_API_BASE);
    const iframeQuery = iframeParams.toString();
    const iframeSrc = `/led-studio/index.html${iframeQuery ? `?${iframeQuery}` : ''}`;

    return (
      <div className="flex flex-col h-[100dvh] bg-[var(--bg-primary)] text-[var(--text-primary)] overflow-hidden">
        {seoHead}
        <iframe
          ref={iframeRef}
          src={iframeSrc}
          title="Alpha LED Studio 3D (by Alpha Studio · GROUPLIFE)"
          onLoad={syncWithIframe}
          className="w-full flex-1 border-0 bg-[#07111f]"
          allow="autoplay; fullscreen; clipboard-read; clipboard-write; local-network-access; loopback-network"
        />
        {!shareToken && isAuthenticated && workspaceReady && (
          <LedStudioMyProjectsDrawer
            open={projectsOpen}
            onClose={() => setProjectsOpen(false)}
            activeProjectId={activeProjectId}
            refreshKey={drawerRefreshKey}
            onOpenWorkspaceProject={(projectId) => {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'ALPHA_LED_WORKSPACE_COMMAND', action: 'openProject', projectId },
                window.location.origin
              );
            }}
            onOpenLegacyProject={(projectId) => {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'ALPHA_LED_LEGACY_OPEN', projectId },
                window.location.origin
              );
            }}
            onShareWorkspaceProject={(projectId) => {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'ALPHA_LED_WORKSPACE_COMMAND', action: 'shareProject', projectId },
                window.location.origin
              );
            }}
            onCreateNewProject={() => {
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'ALPHA_LED_WORKSPACE_COMMAND', action: 'promptNewProject' },
                window.location.origin
              );
            }}
            onProjectDeleted={(deletedId) => {
              if (activeProjectId === deletedId) {
                setActiveProjectId(null);
                prevWorkspaceStatusRef.current = { projectId: null, syncState: 'idle' };
              }
              if (token) {
                void listLedStudioWorkspaceProjects(token)
                  .then((res) => {
                    const next = { used: res.usedSlots, max: res.maxSlots };
                    setSlotSummary(next);
                    postSlotsToIframe(next);
                  })
                  .catch(() => {});
              }
              iframeRef.current?.contentWindow?.postMessage(
                { type: 'ALPHA_LED_WORKSPACE_COMMAND', action: 'projectDeleted', projectId: deletedId },
                window.location.origin
              );
            }}
          />
        )}
      </div>
    );
  }

  let gateContent: React.ReactNode;

  // 2. Loading auth or verifying ticket
  if ((!shareToken && authLoading) || gateState === 'verifying') {
    gateContent = (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-4">
        {seoHead}
        <PageLoader />
        <p className="mt-4 text-sm text-[var(--text-secondary)]">
          {shareToken ? t('studio.ledStudio.gate.verifyingShare') : t('studio.ledStudio.gate.verifyingSession')}
        </p>
      </div>
    );
  } else if (shareToken && gateState === 'password_required') {
    // 3. Password-protected ?share= gate (verified BEFORE loading the 3 MB WebGL bundle)
    gateContent = (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-4">
        {seoHead}
        <form onSubmit={handlePasswordSubmit} className="glass-card max-w-md w-full rounded-2xl p-6 space-y-4">
          <div className="text-xs font-bold tracking-wider uppercase text-[var(--accent-primary)]">
            {t('studio.ledStudio.badge')}
          </div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {shareTitle || t('studio.ledStudio.gate.passwordTitle')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('studio.ledStudio.gate.passwordDesc')}</p>
          <input
            type="password"
            value={sharePasswordInput}
            onChange={(e) => setSharePasswordInput(e.target.value)}
            placeholder={t('studio.ledStudio.gate.passwordPlaceholder')}
            aria-label={t('studio.ledStudio.gate.passwordPlaceholder')}
            autoFocus
            className="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-secondary)] border border-[var(--border-primary)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
          {passwordError && (
            <p className="text-sm text-red-500 dark:text-red-300">{t('studio.ledStudio.gate.invalidPassword')}</p>
          )}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              className="flex-1 py-2.5 px-5 bg-[var(--accent-primary)] text-[var(--text-on-accent)] font-bold rounded-xl shadow-[var(--accent-shadow)] hover:opacity-95 transition-all cursor-pointer"
            >
              {t('studio.ledStudio.gate.passwordSubmit')}
            </button>
            <Link
              to="/studio/led-studio"
              className="py-2.5 px-4 rounded-xl border border-[var(--border-primary)] text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              {t('studio.ledStudio.gate.backToOverview')}
            </Link>
          </div>
        </form>
      </div>
    );
  } else if (gateState === 'share_invalid' || gateState === 'share_pro_expired' || gateState === 'session_error') {
    // 4. Invalid / expired ?share= or non-auth session ticket error (zero bundle bytes loaded)
    const isShareErr = gateState === 'share_invalid' || gateState === 'share_pro_expired';
    gateContent = (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-4">
        {seoHead}
        <div className="glass-card max-w-md w-full rounded-2xl p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            {isShareErr ? t('studio.ledStudio.gate.shareInvalidTitle') : t('studio.ledStudio.gate.sessionErrorTitle')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {gateState === 'share_pro_expired'
              ? t('studio.ledStudio.gate.shareProExpiredDesc')
              : isShareErr
                ? t('studio.ledStudio.gate.shareInvalidDesc')
                : t('studio.ledStudio.gate.sessionErrorDesc')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {!isShareErr && (
              <>
                <button
                  type="button"
                  onClick={() => void requestTicket()}
                  className="py-2.5 px-5 bg-[var(--accent-primary)] text-[var(--text-on-accent)] font-bold rounded-xl shadow-[var(--accent-shadow)] cursor-pointer"
                >
                  {t('studio.ledStudio.gate.retryBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowLoginDialog(true)}
                  className="py-2.5 px-5 rounded-xl border border-[var(--border-primary)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                >
                  {t('studio.ledStudio.gate.reloginBtn')}
                </button>
              </>
            )}
            <Link
              to="/studio/led-studio"
              className="py-2.5 px-5 rounded-xl border border-[var(--border-primary)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors"
            >
              {t('studio.ledStudio.gate.backToOverview')}
            </Link>
          </div>
        </div>
      </div>
    );
  } else {
    // 5. Expired session or unauthenticated visitor on /studio/led-studio/app -> direct login gate
    const isExpired = gateState === 'session_expired';
    gateContent = (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-primary)] text-[var(--text-primary)] px-4">
        {seoHead}
        <div className="glass-card max-w-md w-full rounded-3xl border border-[var(--border-primary)] p-7 text-center space-y-5 shadow-xl">
          <img
            src="/led-studio-logo.webp"
            alt="Alpha LED Studio"
            className="mx-auto h-16 w-16 rounded-2xl object-contain bg-[var(--bg-card)] p-1.5 ring-1 ring-cyan-500/25 shadow-lg shadow-cyan-500/10"
          />
          <div className="space-y-2">
            <div className="text-[11px] font-bold tracking-widest uppercase text-cyan-600 dark:text-cyan-400">
              {t('studio.ledStudio.badge')}
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[var(--text-primary)]">
              {isExpired ? t('studio.ledStudio.gate.sessionExpiredTitle') : t('studio.ledStudio.gate.loginRequiredTitle')}
            </h1>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {isExpired ? t('studio.ledStudio.gate.sessionExpiredDesc') : t('studio.ledStudio.gate.loginRequiredDesc')}
            </p>
          </div>

          <div className="flex flex-col gap-3 pt-1">
            <button
              type="button"
              onClick={() => setShowLoginDialog(true)}
              className="w-full py-3 px-5 bg-[var(--accent-primary)] text-[var(--text-on-accent)] font-bold rounded-xl shadow-[var(--accent-shadow)] hover:opacity-95 transition-all cursor-pointer"
            >
              {isExpired ? t('studio.ledStudio.gate.reloginBtn') : t('common.authRequired.signIn')}
            </button>
            <Link
              to="/studio/led-studio"
              className="w-full py-2.5 px-4 rounded-xl border border-[var(--border-primary)] text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors"
            >
              {t('studio.ledStudio.gate.backToOverview')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {gateContent}
      {showLoginDialog && !shareToken && (
        <Suspense fallback={null}>
          <Login
            onLoginSuccess={() => setShowLoginDialog(false)}
            onClose={() => setShowLoginDialog(false)}
          />
        </Suspense>
      )}
    </>
  );
}
