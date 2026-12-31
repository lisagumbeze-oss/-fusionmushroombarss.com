'use client';

import React from 'react';
import {
  buildContactHref,
  trackContactClick,
  type ContactChannel,
  type ContactIconStyle,
  type ContactItemRef,
  type ContactLocation,
  type ContactMessageType,
} from '@/lib/contact-channels';
import { useContactChannels } from '@/context/ContactChannelsContext';
import styles from './ContactChannelIcons.module.css';

export interface ContactChannelIconsProps {
  type: ContactMessageType;
  location: ContactLocation;
  productSlug?: string;
  productName?: string;
  variant?: string;
  quantity?: number;
  category?: string;
  orderToken?: string;
  cartItems?: ContactItemRef[];
  invoiceNumber?: string;
  pagePath?: string;
  pageTitle?: string;
  locale?: string;
  /** Visual preset */
  size?: 'card' | 'detail' | 'compact' | 'labeled';
  /** Optional caption shown beside/above icons (text only, never contact details) */
  caption?: string;
  /** Optional style override */
  iconStyleOverride?: ContactIconStyle;
  className?: string;
  /** Optional server-side override when rendered in Server Components */
  whatsappEnabledOverride?: boolean;
  telegramEnabledOverride?: boolean;
}

function getAccessibleLabel(
  channel: ContactChannel,
  type: ContactMessageType,
  productName?: string
): string {
  const isWa = channel === 'whatsapp';
  if (productName) {
    return isWa
      ? `Chat on WhatsApp about ${productName}`
      : `Message us on Telegram about ${productName}`;
  }
  switch (type) {
    case 'cart':
      return isWa ? 'Chat on WhatsApp about your cart' : 'Message us on Telegram about your cart';
    case 'wholesale':
      return isWa
        ? 'Chat on WhatsApp about wholesale pricing'
        : 'Message us on Telegram about wholesale pricing';
    case 'order':
      return isWa ? 'Chat on WhatsApp about your order' : 'Message us on Telegram about your order';
    default:
      return isWa ? 'Chat on WhatsApp' : 'Message us on Telegram';
  }
}

export default function ContactChannelIcons({
  type,
  location,
  productSlug,
  productName,
  variant,
  quantity,
  category,
  orderToken,
  cartItems,
  invoiceNumber,
  pagePath,
  pageTitle,
  locale = 'en',
  size = 'compact',
  caption,
  iconStyleOverride,
  className = '',
  whatsappEnabledOverride,
  telegramEnabledOverride,
}: ContactChannelIconsProps) {
  const { config } = useContactChannels();

  const waEnabled =
    whatsappEnabledOverride !== undefined ? whatsappEnabledOverride : config.whatsappEnabled;
  const tgEnabled =
    telegramEnabledOverride !== undefined ? telegramEnabledOverride : config.telegramEnabled;

  if (!waEnabled && !tgEnabled) return null;

  const iconStyle = iconStyleOverride || config.iconStyle || 'brand';
  const params = {
    type,
    product: productSlug,
    variant,
    quantity,
    category,
    orderToken,
    cartItems,
    invoiceNumber,
    pagePath,
    pageTitle,
    locale,
  };

  const channels: ContactChannel[] = [];
  if (waEnabled) channels.push('whatsapp');
  if (tgEnabled) channels.push('telegram');

  const isLabeled = size === 'labeled';

  return (
    <div
      className={`${styles.wrapper} ${styles[`wrap_${size}`]} ${className}`.trim()}
      data-contact-location={location}
    >
      {caption && <span className={styles.caption}>{caption}</span>}
      <div className={styles.row}>
        {channels.map((channel) => {
          const href = buildContactHref(channel, params);
          const label = getAccessibleLabel(channel, type, productName);
          const visibleLabel =
            channel === 'whatsapp' ? 'Chat on WhatsApp' : 'Message on Telegram';

          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={label}
              title={label}
              data-contact-channel={channel}
              data-contact-location={location}
              onClick={() =>
                trackContactClick({
                  channel,
                  location,
                  productId: productSlug,
                  category,
                  pageType: type,
                  locale,
                })
              }
              className={`${styles.btn} ${styles[size]} ${styles[`style_${iconStyle}`]} ${
                channel === 'whatsapp' ? styles.whatsapp : styles.telegram
              }`}
            >
              <span className={styles.visual}>
                <svg className={styles.glyph} aria-hidden="true" focusable="false">
                  <use href={`#contact-icon-${channel}`} />
                </svg>
              </span>
              {isLabeled && <span className={styles.labelText}>{visibleLabel}</span>}
            </a>
          );
        })}
      </div>
    </div>
  );
}
