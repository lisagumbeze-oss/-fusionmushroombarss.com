import crypto from 'crypto';
import rawConfig from '../../contact-channels.config.json';
import type {
  ContactChannel,
  ContactChannelsPublicConfig,
  ContactIconStyle,
  ContactMessageType,
} from './contact-channels';

interface RawContactChannelsConfig {
  enabled: boolean;
  linkMode: 'server' | 'direct';
  brandName?: string;
  whatsapp: { enabled: boolean };
  telegram: { enabled: boolean };
  dock: {
    side: 'left' | 'right';
    backToTop: boolean;
    showAfterScrollPx: number;
  };
  iconStyle: ContactIconStyle;
  showPriceInMessage: boolean;
  messageTemplates: Record<string, Record<string, string>>;
  excludePages: string[];
  telegramClipboardFallback: boolean;
}

const fileConfig = rawConfig as RawContactChannelsConfig;

export const CONTACT_BRAND_NAME = fileConfig.brandName || 'Fusion Mushroom Bars';
export const CONTACT_SITE_URL = (
  process.env.NEXT_PUBLIC_BASE_URL || 'https://fusionmushroombarss.com'
).replace(/\/+$/, '');

export const CONTACT_MAX_MESSAGE_LENGTH = 1000;
export const CONTACT_DEFAULT_BULK_MIN_QTY = 6;

export const ALLOWED_CONTACT_CHANNELS = new Set<ContactChannel>(['whatsapp', 'telegram']);
export const ALLOWED_CONTACT_TYPES = new Set<ContactMessageType>([
  'product',
  'wholesale',
  'category',
  'cart',
  'order',
  'general',
]);

/**
 * Normalize and validate an international WhatsApp number:
 * digits only, 8..15 digits, country code included, no leading 0.
 */
export function normalizeWhatsAppNumber(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (!digits || digits.startsWith('0')) {
    return null;
  }
  if (digits.length < 8 || digits.length > 15) {
    return null;
  }
  return digits;
}

/**
 * Normalize and validate a Telegram public username:
 * strip leading @ and any t.me/ prefix; 5..32 chars, starts with letter, letters/digits/underscore.
 */
export function normalizeTelegramUsername(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let clean = raw.trim();
  clean = clean.replace(/^https?:\/\/(www\.)?t\.me\//i, '');
  clean = clean.replace(/^t\.me\//i, '');
  clean = clean.replace(/^@+/, '');
  clean = clean.replace(/\/.*$/, '').trim();
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(clean)) {
    return null;
  }
  return clean;
}

function isGloballyEnabled(): boolean {
  if (!fileConfig.enabled) return false;
  if (process.env.CONTACT_CHANNELS_ENABLED?.toLowerCase() === 'false') {
    return false;
  }
  return true;
}

export function getWhatsAppNumber(): string | null {
  if (!isGloballyEnabled() || !fileConfig.whatsapp?.enabled) {
    return null;
  }
  if (process.env.WHATSAPP_ENABLED?.toLowerCase() === 'false') {
    return null;
  }
  return normalizeWhatsAppNumber(process.env.WHATSAPP_NUMBER);
}

export function getTelegramUsername(): string | null {
  if (!isGloballyEnabled() || !fileConfig.telegram?.enabled) {
    return null;
  }
  if (process.env.TELEGRAM_ENABLED?.toLowerCase() === 'false') {
    return null;
  }
  return normalizeTelegramUsername(process.env.TELEGRAM_USERNAME);
}

export function isWhatsAppEnabled(): boolean {
  return getWhatsAppNumber() !== null;
}

export function isTelegramEnabled(): boolean {
  return getTelegramUsername() !== null;
}

export function getContactConfig(): RawContactChannelsConfig {
  return fileConfig;
}

/**
 * Safe subset of configuration passed to Client Components.
 * NEVER includes WHATSAPP_NUMBER or TELEGRAM_USERNAME.
 */
export function getContactPublicConfig(): ContactChannelsPublicConfig {
  const whatsappEnabled = isWhatsAppEnabled();
  const telegramEnabled = isTelegramEnabled();
  return {
    enabled: isGloballyEnabled() && (whatsappEnabled || telegramEnabled),
    whatsappEnabled,
    telegramEnabled,
    dock: {
      side: fileConfig.dock?.side === 'right' ? 'right' : 'left',
      backToTop: fileConfig.dock?.backToTop !== false,
      showAfterScrollPx:
        typeof fileConfig.dock?.showAfterScrollPx === 'number'
          ? fileConfig.dock.showAfterScrollPx
          : 300,
    },
    iconStyle: fileConfig.iconStyle || 'brand',
    excludePages: Array.isArray(fileConfig.excludePages) ? fileConfig.excludePages : ['/admin'],
    telegramClipboardFallback: Boolean(fileConfig.telegramClipboardFallback),
  };
}

function getOrderTokenSecret(): string {
  return (
    process.env.CONTACT_ORDER_TOKEN_SECRET ||
    process.env.WHATSAPP_ORDER_TOKEN_SECRET ||
    process.env.ADMIN_PASSWORD ||
    'fusion-contact-order-secret'
  );
}

const ORDER_TOKEN_TTL_SEC = 60 * 60 * 24 * 30; // 30 days

/**
 * Creates a signed, expiring HMAC-SHA256 token for an order ID.
 * Format: `{orderId}.{expSec}.{sig}`
 */
export function signOrderToken(orderId: string): string {
  const exp = Math.floor(Date.now() / 1000) + ORDER_TOKEN_TTL_SEC;
  const payload = `${orderId}.${exp}`;
  const sig = crypto
    .createHmac('sha256', getOrderTokenSecret())
    .update(payload)
    .digest('base64url')
    .slice(0, 16);
  return `${payload}.${sig}`;
}

export function verifyOrderToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');

  // New expiring format: orderId.exp.sig
  if (parts.length === 3) {
    const [orderId, expStr, providedSig] = parts;
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(orderId)) return null;
    const exp = Number.parseInt(expStr, 10);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;

    const expectedSig = crypto
      .createHmac('sha256', getOrderTokenSecret())
      .update(`${orderId}.${expStr}`)
      .digest('base64url')
      .slice(0, 16);

    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length) return null;
    if (!crypto.timingSafeEqual(a, b)) return null;
    return orderId;
  }

  // Backward compatibility for legacy 2-part tokens: orderId.sig
  if (parts.length === 2) {
    const [orderId, providedSig] = parts;
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(orderId)) return null;
    const expectedSig = crypto
      .createHmac('sha256', getOrderTokenSecret())
      .update(orderId)
      .digest('base64url')
      .slice(0, 16);
    const a = Buffer.from(providedSig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length) return null;
    if (!crypto.timingSafeEqual(a, b)) return null;
    return orderId;
  }

  return null;
}

export interface ProductMessageData {
  name: string;
  slug: string;
  sku?: string | null;
  variantLabel?: string | null;
  quantity?: number;
  price?: number | null;
}

export interface CartMessageItem {
  name: string;
  quantity: number;
  unitPrice?: number;
}

export type ContactMessageContext =
  | { kind: 'product'; product: ProductMessageData }
  | { kind: 'out_of_stock'; product: ProductMessageData }
  | {
      kind: 'wholesale';
      product?: ProductMessageData;
      quantity?: number;
      items?: CartMessageItem[];
      totalAmount?: number | null;
      invoiceNumber?: string | null;
      categoryName?: string | null;
    }
  | { kind: 'category'; categoryName: string; categoryUrl: string }
  | { kind: 'cart'; items: CartMessageItem[]; totalAmount?: number | null; totalItems?: number }
  | { kind: 'order'; orderRef: string }
  | { kind: 'general'; pageTitle?: string | null; pagePath?: string | null };

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function appendUtm(url: string, channel: ContactChannel, campaign: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}utm_source=${channel}&utm_medium=chat&utm_campaign=${campaign}`;
}

export function buildContactMessage(
  ctx: ContactMessageContext,
  channel: ContactChannel = 'whatsapp'
): string {
  const brand = CONTACT_BRAND_NAME;
  const siteUrl = CONTACT_SITE_URL;
  const showPrice = fileConfig.showPriceInMessage !== false;
  let message = '';

  switch (ctx.kind) {
    case 'product': {
      const name = truncateText(ctx.product.name.trim(), 120);
      const lines: string[] = [
        `Hello ${brand}, I'm interested in this product:`,
        name,
      ];
      if (ctx.product.variantLabel) {
        lines.push(`Variant: ${truncateText(ctx.product.variantLabel.trim(), 48)}`);
      }
      const qty = Math.min(9999, Math.max(1, Math.floor(ctx.product.quantity || 1)));
      if (qty > 1) {
        lines.push(`Quantity: ${qty}`);
      }
      if (showPrice && typeof ctx.product.price === 'number' && Number.isFinite(ctx.product.price)) {
        lines.push(`Price: $${ctx.product.price.toFixed(2)} USD`);
      }
      if (ctx.product.sku) {
        lines.push(`SKU: ${ctx.product.sku.trim()}`);
      }
      const canonical = `${siteUrl}/shop/${encodeURIComponent(ctx.product.slug)}`;
      lines.push(appendUtm(canonical, channel, 'product_enquiry'));
      lines.push('Is it available?');
      message = lines.join('\n');
      break;
    }

    case 'out_of_stock': {
      const name = truncateText(ctx.product.name.trim(), 120);
      const canonical = `${siteUrl}/shop/${encodeURIComponent(ctx.product.slug)}`;
      message = `Hello ${brand}, please let me know when ${name} is back in stock.\n${appendUtm(canonical, channel, 'product_enquiry')}`;
      break;
    }

    case 'wholesale': {
      const wholesaleUrl = appendUtm(`${siteUrl}/wholesale`, channel, 'wholesale_enquiry');
      if (ctx.invoiceNumber) {
        const cleanInv = ctx.invoiceNumber.replace(/[^A-Za-z0-9-]/g, '').slice(0, 32);
        message = `Hello ${brand}, I have a question about wholesale proforma invoice #${cleanInv}.\n${wholesaleUrl}`;
      } else if (ctx.items && ctx.items.length > 0) {
        const shown = ctx.items.slice(0, 10);
        const remaining = ctx.items.length - shown.length;
        const lines = shown.map(
          (item) => `- ${truncateText(item.name.trim(), 60)} x ${item.quantity}`
        );
        if (remaining > 0) {
          lines.push(`and ${remaining} more item${remaining === 1 ? '' : 's'}`);
        }
        const totalLine =
          showPrice && typeof ctx.totalAmount === 'number' && ctx.totalAmount > 0
            ? `\nEstimated wholesale total: $${ctx.totalAmount.toFixed(2)} USD`
            : '';
        message = `Hello ${brand}, I'd like a wholesale quote for:\n${lines.join('\n')}${totalLine}\n${wholesaleUrl}`;
      } else if (ctx.product) {
        const qty = Math.min(
          9999,
          Math.max(1, Math.floor(ctx.quantity || ctx.product.quantity || CONTACT_DEFAULT_BULK_MIN_QTY))
        );
        const name = truncateText(ctx.product.name.trim(), 120);
        const variant = ctx.product.variantLabel
          ? ` (${truncateText(ctx.product.variantLabel.trim(), 48)})`
          : '';
        const canonical = appendUtm(
          `${siteUrl}/shop/${encodeURIComponent(ctx.product.slug)}`,
          channel,
          'wholesale_enquiry'
        );
        message = `Hello ${brand}, I'd like a bulk quote for ${qty} x ${name}${variant}.\n${canonical}`;
      } else if (ctx.categoryName) {
        const cat = truncateText(ctx.categoryName.trim(), 60);
        message = `Hello ${brand}, I'd like bulk pricing information for ${cat}.\n${wholesaleUrl}`;
      } else {
        message = `Hello ${brand}, I'd like information about wholesale and bulk pricing.\n${wholesaleUrl}`;
      }
      break;
    }

    case 'category': {
      const cat = truncateText(ctx.categoryName.trim(), 80);
      message = `Hello ${brand}, I'd like some help choosing from ${cat}.\n${appendUtm(ctx.categoryUrl, channel, 'category_enquiry')}`;
      break;
    }

    case 'cart': {
      const cartUrl = `${siteUrl}/cart`;
      if (ctx.items.length === 0) {
        message = `Hello ${brand}, I need help with my cart.\n${cartUrl}`;
      } else {
        const maxLines = 10;
        const shown = ctx.items.slice(0, maxLines);
        const remaining = (ctx.totalItems ?? ctx.items.length) - shown.length;
        const lines = shown.map(
          (item) => `- ${truncateText(item.name.trim(), 60)} x ${item.quantity}`
        );
        if (remaining > 0) {
          lines.push(`and ${remaining} more item${remaining === 1 ? '' : 's'}`);
        }
        const totalLine =
          showPrice && typeof ctx.totalAmount === 'number' && ctx.totalAmount > 0
            ? `\nCart total: $${ctx.totalAmount.toFixed(2)} USD`
            : '';
        message = `Hello ${brand}, I need help with my cart:\n${lines.join('\n')}${totalLine}\n${cartUrl}`;
      }
      break;
    }

    case 'order': {
      const cleanRef = ctx.orderRef.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
      message = `Hello ${brand}, I have a question about my order #${cleanRef}.`;
      break;
    }

    case 'general':
    default: {
      const cleanPath =
        ctx.pagePath && ctx.pagePath.startsWith('/') && !ctx.pagePath.startsWith('//')
          ? ctx.pagePath.split('?')[0].slice(0, 140)
          : '';
      const cleanTitle = ctx.pageTitle ? truncateText(ctx.pageTitle.trim(), 80) : '';
      const pageUrl = cleanPath ? `${siteUrl}${cleanPath}` : siteUrl;
      if (cleanTitle && cleanPath && cleanPath !== '/') {
        message = `Hello ${brand}, I have a question while viewing "${cleanTitle}".\n${pageUrl}`;
      } else if (cleanPath && cleanPath !== '/') {
        message = `Hello ${brand}, I have a question about your store.\n${pageUrl}`;
      } else {
        message = `Hello ${brand}, I have a question about your store.\n${siteUrl}`;
      }
      break;
    }
  }

  return truncateText(message, CONTACT_MAX_MESSAGE_LENGTH);
}

/**
 * Builds the final redirect destination. Only the two configured destinations are possible.
 */
export function buildChannelDestination(
  channel: ContactChannel,
  message: string
): string | null {
  const encoded = encodeURIComponent(message);
  if (channel === 'whatsapp') {
    const number = getWhatsAppNumber();
    if (!number) return null;
    return `https://wa.me/${number}?text=${encoded}`;
  }
  if (channel === 'telegram') {
    const username = getTelegramUsername();
    if (!username) return null;
    return `https://t.me/${username}?text=${encoded}`;
  }
  return null;
}
