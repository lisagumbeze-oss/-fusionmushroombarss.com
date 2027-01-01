'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { getSmartsuppMobileOffsetY, SMARTSUPP_MOBILE_QUERY } from '@/lib/smartsupp-offset';

type SmartsuppWindow = Window & {
  _smartsupp?: { key?: string; color?: string; offsetY?: number };
  smartsupp?: (...args: unknown[]) => void;
};

const SMARTSUPP_BOOTSTRAP = `
  window._smartsupp = window._smartsupp || {};
  window._smartsupp.key = '0bdb3fb9e0920fff6f5fa54237b5821e00ff112f';
  window._smartsupp.color = '#111315';
  if (window.matchMedia('(max-width: 768px)').matches) {
    var nav = 65;
    var gap = 12;
    var buffer = 16;
    var safe = 0;
    try {
      var probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;bottom:0;padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none;';
      document.body.appendChild(probe);
      safe = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
      document.body.removeChild(probe);
    } catch (e) {}
    window._smartsupp.offsetY = Math.ceil(nav + safe + gap + buffer);
  }
  window.smartsupp||(function(d) {
    var s,c,o=window.smartsupp=function(){ o._.push(arguments)};o._=[];
    s=d.getElementsByTagName('script')[0];c=d.createElement('script');
    c.type='text/javascript';c.charset='utf-8';c.async=true;
    c.src='https://www.smartsuppchat.com/loader.js?';s.parentNode.insertBefore(c,s);
  })(document);
`;

function isAdminPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return /(?:^|\/)(admin|dashboard)(?:\/|$)/i.test(pathname);
}

function applySmartsuppOffset() {
  const win = window as SmartsuppWindow;
  const offset = window.matchMedia(SMARTSUPP_MOBILE_QUERY).matches
    ? getSmartsuppMobileOffsetY()
    : 0;

  if (win._smartsupp) {
    win._smartsupp.offsetY = offset;
  }
  if (typeof win.smartsupp === 'function') {
    try {
      win.smartsupp('offsetY', offset);
    } catch {
      // ignore if widget API not ready yet
    }
  }
}

export default function SmartsuppPosition() {
  const pathname = usePathname();
  const isAdmin = isAdminPath(pathname);

  useEffect(() => {
    const win = window as SmartsuppWindow;

    if (isAdmin) {
      document.documentElement.setAttribute('data-hide-smartsupp', 'true');
      if (typeof win.smartsupp === 'function') {
        try {
          win.smartsupp('chat:close');
          win.smartsupp('chat:hide');
        } catch {
          // ignore if widget API not ready yet
        }
      }
      return;
    }

    document.documentElement.removeAttribute('data-hide-smartsupp');

    const showChat = () => {
      if (typeof win.smartsupp === 'function') {
        try {
          win.smartsupp('chat:show');
        } catch {
          // ignore if widget API not ready yet
        }
      }
    };

    showChat();
    const showInterval = window.setInterval(showChat, 500);
    const showTimeout = window.setTimeout(() => window.clearInterval(showInterval), 3000);

    applySmartsuppOffset();

    window.addEventListener('resize', applySmartsuppOffset);
    window.addEventListener('orientationchange', applySmartsuppOffset);

    const interval = window.setInterval(applySmartsuppOffset, 500);
    const timeout = window.setTimeout(() => window.clearInterval(interval), 15000);

    return () => {
      window.clearInterval(showInterval);
      window.clearTimeout(showTimeout);
      window.removeEventListener('resize', applySmartsuppOffset);
      window.removeEventListener('orientationchange', applySmartsuppOffset);
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [isAdmin, pathname]);

  if (isAdmin) {
    return null;
  }

  return (
    <>
      <Script
        id="smartsupp-chat"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{ __html: SMARTSUPP_BOOTSTRAP }}
      />
      <noscript>
        Powered by{' '}
        <a href="https://www.smartsupp.com" target="_blank" rel="noopener noreferrer">
          Smartsupp
        </a>
      </noscript>
    </>
  );
}
