'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import type {
  SocialProofNotice,
  SocialProofPayload,
} from '@/lib/social-proof-server';
import styles from './SocialProof.module.css';

const STORAGE_DISMISSED_KEY = 'sp_session_disabled';
const STORAGE_COUNT_KEY = 'sp_session_count';
const STORAGE_SEEN_KEY = 'sp_session_seen';
const MEMORY_CACHE_MS = 300_000; // 5 minutes

let memoryCache: { payload: SocialProofPayload; fetchedAt: number } | null = null;

function safeGetSession(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetSession(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore private-mode / storage quota errors
  }
}

function getSeenProducts(): Set<string> {
  const raw = safeGetSession(STORAGE_SEEN_KEY);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function addSeenProduct(productId: string): void {
  const seen = getSeenProducts();
  seen.add(productId);
  safeSetSession(STORAGE_SEEN_KEY, JSON.stringify(Array.from(seen)));
}

function getSessionCount(): number {
  const raw = safeGetSession(STORAGE_COUNT_KEY);
  const parsed = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function trackEvent(name: string, params: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== 'function') return;
  gtag('event', name, params);
}

function buildTargetHref(notice: SocialProofNotice): string {
  const sep = notice.productUrl.includes('?') ? '&' : '?';
  const campaign = notice.type === 'purchase' ? 'recent_purchase' : notice.type;
  return `${notice.productUrl}${sep}utm_source=site&utm_medium=social_proof&utm_campaign=${encodeURIComponent(campaign)}`;
}

function formatHeadline(notice: SocialProofNotice): string {
  if (notice.type === 'purchase') {
    if (notice.productKind === 'wholesale') {
      const qtyPart = notice.quantityLabel ? ` (${notice.quantityLabel})` : '';
      return `A buyer in ${notice.locationLabel} placed a bulk order for ${notice.productName}${qtyPart}`;
    }
    if (notice.productKind === 'promo' && notice.promoName) {
      return `Someone in ${notice.locationLabel} bought ${notice.productName} during the ${notice.promoName}`;
    }
    return `Someone in ${notice.locationLabel} bought ${notice.productName}`;
  }

  if (notice.type === 'customer_rating') {
    return notice.productName;
  }
  if (notice.type === 'low_stock') {
    return notice.productName;
  }
  if (notice.type === 'new_arrival') {
    return notice.productName;
  }
  return notice.productName;
}

function formatSubline(notice: SocialProofNotice): string {
  if (notice.type === 'purchase') {
    return `${notice.timeBucket} · Verified purchase`;
  }
  return notice.metaLabel || 'View product';
}

function isExcludedRoute(pathname: string | null, excludePages: string[]): boolean {
  if (!pathname) return true;
  const lower = pathname.toLowerCase();
  return excludePages.some((prefix) => {
    const p = prefix.toLowerCase();
    return lower === p || lower.startsWith(`${p}/`);
  });
}

export default function SocialProof() {
  const pathname = usePathname();
  const [payload, setPayload] = useState<SocialProofPayload | null>(null);
  const [activeNotice, setActiveNotice] = useState<SocialProofNotice | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  const isPausedRef = useRef(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (nextTimerRef.current) {
      clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
  }, []);

  // Fetch sanitized notices once after idle
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (safeGetSession(STORAGE_DISMISSED_KEY) === '1') return;

    let cancelled = false;

    const loadData = async () => {
      const now = Date.now();
      if (memoryCache && now - memoryCache.fetchedAt < MEMORY_CACHE_MS) {
        if (!cancelled) setPayload(memoryCache.payload);
        return;
      }

      try {
        const res = await fetch('/api/social-proof', { credentials: 'omit' });
        if (!res.ok) return;
        const data: SocialProofPayload = await res.json();
        memoryCache = { payload: data, fetchedAt: Date.now() };
        if (!cancelled) setPayload(data);
      } catch {
        // Silently ignore network errors
      }
    };

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    let idleId: number | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    if (typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(() => {
        void loadData();
      }, { timeout: 3000 });
    } else {
      fallbackTimer = setTimeout(() => {
        void loadData();
      }, 1500);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
      }
    };
  }, []);

  const hideCurrent = useCallback(() => {
    setIsVisible(false);
  }, []);

  const scheduleHide = useCallback(
    (displayMs: number, scheduleNextFn: () => void) => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => {
        if (isPausedRef.current) return;
        setIsVisible(false);
        scheduleNextFn();
      }, displayMs);
    },
    []
  );

  // Rotation loop — stops on excluded routes, pauses when tab is hidden
  useEffect(() => {
    clearTimers();
    setIsVisible(false);

    if (!payload || !payload.enabled || payload.notices.length === 0) return;
    if (safeGetSession(STORAGE_DISMISSED_KEY) === '1') return;
    if (isExcludedRoute(pathname, payload.config.excludePages)) return;

    const { displaySeconds, startDelaySeconds, intervalSeconds, maxPerSession } = payload.config;
    const displayMs = Math.max(3, displaySeconds) * 1000;
    const startDelayMs = Math.max(5, startDelaySeconds) * 1000;
    const intervalMs = Math.max(20, intervalSeconds) * 1000;

    const pickNextNotice = (): SocialProofNotice | null => {
      if (safeGetSession(STORAGE_DISMISSED_KEY) === '1') return null;
      if (getSessionCount() >= maxPerSession) return null;

      const seen = getSeenProducts();
      const candidate = payload.notices.find((n) => {
        if (seen.has(n.productId)) return false;
        if (pathname && n.productUrl === pathname) return false;
        return true;
      });
      return candidate || null;
    };

    const scheduleNext = (delayMs: number) => {
      if (nextTimerRef.current) clearTimeout(nextTimerRef.current);
      nextTimerRef.current = setTimeout(() => {
        if (document.hidden || isPausedRef.current) {
          scheduleNext(intervalMs);
          return;
        }
        const next = pickNextNotice();
        if (!next) return;

        addSeenProduct(next.productId);
        safeSetSession(STORAGE_COUNT_KEY, String(getSessionCount() + 1));

        setActiveNotice(next);
        setIsVisible(true);
        trackEvent('social_proof_view', {
          notice_type: next.type,
          product_kind: next.productKind,
        });

        scheduleHide(displayMs, () => scheduleNext(intervalMs));
      }, delayMs);
    };

    scheduleNext(startDelayMs);

    const handleVisibilityChange = () => {
      if (document.hidden) {
        isPausedRef.current = true;
      } else {
        isPausedRef.current = false;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsVisible(false);
        trackEvent('social_proof_dismiss', { method: 'escape' });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      clearTimers();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [payload, pathname, clearTimers, scheduleHide]);

  const handleMouseEnter = () => {
    isPausedRef.current = true;
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  const handleMouseLeave = () => {
    isPausedRef.current = false;
    if (isVisible && payload) {
      const displayMs = Math.max(3, payload.config.displaySeconds) * 1000;
      hideTimerRef.current = setTimeout(() => {
        if (!isPausedRef.current) setIsVisible(false);
      }, displayMs);
    }
  };

  const handleDismiss = () => {
    hideCurrent();
    trackEvent('social_proof_dismiss', { method: 'close_button' });
  };

  const handleDisableForSession = () => {
    safeSetSession(STORAGE_DISMISSED_KEY, '1');
    clearTimers();
    setIsVisible(false);
    setActiveNotice(null);
    trackEvent('social_proof_dismiss', { method: 'session_opt_out' });
  };

  if (!activeNotice) return null;

  const headline = formatHeadline(activeNotice);
  const subline = formatSubline(activeNotice);
  const href = buildTargetHref(activeNotice);
  const ariaLinkLabel = `${headline}, ${subline}. View product`;

  return (
    <aside
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={`${styles.container} ${isVisible ? styles.visible : ''}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleMouseEnter}
      onBlur={handleMouseLeave}
    >
      <Link
        href={href}
        className={styles.link}
        aria-label={ariaLinkLabel}
        onClick={() => {
          trackEvent('social_proof_click', {
            product_id: activeNotice.productId,
            notice_type: activeNotice.type,
            product_kind: activeNotice.productKind,
          });
          setIsVisible(false);
        }}
      >
        <img
          src={activeNotice.productImage}
          alt=""
          width={52}
          height={52}
          loading="lazy"
          decoding="async"
          className={styles.thumb}
        />
        <div className={styles.body}>
          <p className={styles.headline}>{headline}</p>
          <p className={styles.subline}>
            <span className={styles.dot} aria-hidden="true" />
            <span>{subline}</span>
          </p>
        </div>
      </Link>

      <div className={styles.controls}>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={handleDismiss}
          aria-label="Dismiss notification"
          title="Dismiss"
        >
          <X size={14} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.muteBtn}
          onClick={handleDisableForSession}
          aria-label="Turn off notifications for this session"
          title="Hide for this session"
        >
          Hide
        </button>
      </div>
    </aside>
  );
}
