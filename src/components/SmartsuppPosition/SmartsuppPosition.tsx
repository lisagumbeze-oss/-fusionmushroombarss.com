'use client';

import { useEffect } from 'react';
import { getSmartsuppMobileOffsetY, SMARTSUPP_MOBILE_QUERY } from '@/lib/smartsupp-offset';

function applySmartsuppOffset() {
  const win = window as Window & {
    _smartsupp?: { offsetY?: number };
    smartsupp?: (...args: unknown[]) => void;
  };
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
  useEffect(() => {
    applySmartsuppOffset();

    window.addEventListener('resize', applySmartsuppOffset);
    window.addEventListener('orientationchange', applySmartsuppOffset);

    const interval = window.setInterval(applySmartsuppOffset, 500);
    const timeout = window.setTimeout(() => window.clearInterval(interval), 15000);

    return () => {
      window.removeEventListener('resize', applySmartsuppOffset);
      window.removeEventListener('orientationchange', applySmartsuppOffset);
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, []);

  return null;
}
