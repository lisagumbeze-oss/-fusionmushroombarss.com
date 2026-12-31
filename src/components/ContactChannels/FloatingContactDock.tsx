'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ChevronUp } from 'lucide-react';
import {
  buildContactHref,
  trackContactClick,
  type ContactChannel,
  type ContactRedirectParams,
} from '@/lib/contact-channels';
import { useContactChannels } from '@/context/ContactChannelsContext';
import styles from './FloatingContactDock.module.css';

export default function FloatingContactDock() {
  const pathname = usePathname() || '/';
  const { config, pageContext } = useContactChannels();

  const [showBackToTop, setShowBackToTop] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [pageTitle, setPageTitle] = useState('');
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const isExcluded =
    !config.enabled ||
    config.excludePages.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  // Track current document title for general context messages
  useEffect(() => {
    if (isExcluded) return;
    setPageTitle(document.title || '');
  }, [pathname, isExcluded]);

  // IntersectionObserver on a top sentinel (300px tall) — no scroll listener
  useEffect(() => {
    if (isExcluded || !config.dock.backToTop) return;
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowBackToTop(!entry.isIntersecting);
      },
      { threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isExcluded, config.dock.backToTop]);

  // Hide dock while any modal, filter drawer, or mobile navigation dialog is open
  useEffect(() => {
    if (isExcluded || typeof MutationObserver === 'undefined') return;

    const checkOverlays = () => {
      const hasDialog = Boolean(
        document.querySelector('[role="dialog"][aria-modal="true"], [data-modal-open="true"]')
      );
      setOverlayOpen(hasDialog);
    };

    checkOverlays();
    const observer = new MutationObserver(checkOverlays);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-modal', 'data-modal-open'],
    });
    return () => observer.disconnect();
  }, [isExcluded]);

  if (isExcluded) return null;

  const channels: ContactChannel[] = [];
  if (config.whatsappEnabled) channels.push('whatsapp');
  if (config.telegramEnabled) channels.push('telegram');
  if (channels.length === 0 && !config.dock.backToTop) return null;

  const effectiveParams: ContactRedirectParams = pageContext
    ? {
        ...pageContext,
        pagePath: pageContext.pagePath || pathname,
        pageTitle: pageContext.pageTitle || pageTitle,
      }
    : {
        type: 'general',
        pagePath: pathname,
        pageTitle,
      };

  const handleBackToTop = () => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? 'auto' : 'smooth',
    });

    // Move keyboard focus sensibly to top of page
    const target =
      document.querySelector<HTMLElement>('main') ||
      document.querySelector<HTMLElement>('header') ||
      document.body;

    if (target) {
      const hadTabIndex = target.hasAttribute('tabindex');
      if (!hadTabIndex) {
        target.setAttribute('tabindex', '-1');
      }
      target.focus({ preventScroll: true });
      if (!hadTabIndex) {
        target.addEventListener(
          'blur',
          () => {
            target.removeAttribute('tabindex');
          },
          { once: true }
        );
      }
    }
  };

  const iconStyle = config.iconStyle || 'brand';
  const sideClass = config.dock.side === 'right' ? styles.sideRight : styles.sideLeft;

  return (
    <>
      {/* Zero-footprint sentinel for IntersectionObserver (no scroll listener) */}
      <div
        ref={sentinelRef}
        aria-hidden="true"
        className={styles.sentinel}
        style={{ height: `${config.dock.showAfterScrollPx || 300}px` }}
      />

      <aside
        aria-label="Chat with us and back to top"
        className={`${styles.dock} ${sideClass} ${overlayOpen ? styles.hidden : ''}`.trim()}
        aria-hidden={overlayOpen || undefined}
      >
        {channels.map((channel) => {
          const href = buildContactHref(channel, effectiveParams);
          const isWa = channel === 'whatsapp';
          const label = pageContext?.productName
            ? isWa
              ? `Chat on WhatsApp about ${pageContext.productName}`
              : `Message us on Telegram about ${pageContext.productName}`
            : isWa
              ? 'Chat on WhatsApp'
              : 'Message us on Telegram';

          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={label}
              title={label}
              tabIndex={overlayOpen ? -1 : 0}
              data-contact-channel={channel}
              data-contact-location="dock"
              onClick={() =>
                trackContactClick({
                  channel,
                  location: 'dock',
                  productId: effectiveParams.product,
                  category: pageContext?.category || effectiveParams.category,
                  pageType: effectiveParams.type,
                })
              }
              className={`${styles.dockBtn} ${styles[`style_${iconStyle}`]} ${
                isWa ? styles.whatsapp : styles.telegram
              }`}
            >
              <svg className={styles.glyph} aria-hidden="true" focusable="false">
                <use href={`#contact-icon-${channel}`} />
              </svg>
            </a>
          );
        })}

        {config.dock.backToTop && (
          <div className={styles.backToTopSlot}>
            <button
              type="button"
              onClick={handleBackToTop}
              aria-label="Back to top"
              title="Back to top"
              tabIndex={showBackToTop && !overlayOpen ? 0 : -1}
              aria-hidden={!showBackToTop || overlayOpen || undefined}
              className={`${styles.dockBtn} ${styles.backToTop} ${
                showBackToTop ? styles.backToTopVisible : styles.backToTopHidden
              }`}
            >
              <ChevronUp size={22} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
