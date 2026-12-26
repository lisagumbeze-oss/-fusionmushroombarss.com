'use client';

import { usePathname } from 'next/navigation';
import styles from './WhatsAppFloat.module.css';
import { buildWhatsAppRedirectHref, trackWhatsAppClick } from '@/lib/whatsapp';
import { useWhatsAppEnabled } from '@/context/WhatsAppContext';
import { WhatsAppGlyph } from '@/components/WhatsAppButton/WhatsAppButton';

const WHATSAPP_HREF = buildWhatsAppRedirectHref({ type: 'general' });

export default function WhatsAppFloat() {
  const pathname = usePathname();
  const isEnabled = useWhatsAppEnabled();

  if (!isEnabled) return null;

  const isExcluded =
    pathname?.startsWith('/admin') ||
    (pathname?.startsWith('/checkout') && !pathname?.startsWith('/checkout/success'));

  if (isExcluded) return null;

  return (
    <a
      href={WHATSAPP_HREF}
      target="_blank"
      rel="nofollow noopener noreferrer"
      className={styles.button}
      aria-label="Chat on WhatsApp"
      title="Chat on WhatsApp"
      data-wa-location="floating"
      onClick={() =>
        trackWhatsAppClick({
          location: 'floating',
          type: 'general',
        })
      }
    >
      <WhatsAppGlyph className={styles.icon} />
    </a>
  );
}
