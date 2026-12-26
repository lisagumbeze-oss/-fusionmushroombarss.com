import crypto from 'crypto';
import type { WhatsAppMessageType } from './whatsapp';

export const WHATSAPP_BRAND_NAME = 'Fusion Shroom Bars';
export const WHATSAPP_SITE_URL = (
  process.env.NEXT_PUBLIC_BASE_URL || 'https://fusionmushroombarss.com'
).replace(/\/+$/, '');

export const WHATSAPP_CONFIG = {
  brandName: WHATSAPP_BRAND_NAME,
  siteUrl: WHATSAPP_SITE_URL,
  defaultLocale: 'en',
  includePrice: false, // Default off per spec (prices may be stale or tier-dependent)
  maxMessageLength: 1000,
  defaultBulkMinQty: 5,
} as const;

/**
 * Normalize and validate an E.164 WhatsApp number (digits only, 8..15 digits,
 * no leading 00 or 0 before country code).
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
 * Single server-side source of truth for the WhatsApp number.
 * Returns null if unconfigured, invalid, or explicitly disabled via WHATSAPP_ENABLED=false.
 */
export function getWhatsAppNumber(): string | null {
  if (process.env.WHATSAPP_ENABLED?.toLowerCase() === 'false') {
    return null;
  }
  return normalizeWhatsAppNumber(process.env.WHATSAPP_NUMBER);
}

export function isWhatsAppEnabled(): boolean {
  return getWhatsAppNumber() !== null;
}

function getOrderTokenSecret(): string {
  return (
    process.env.WHATSAPP_ORDER_TOKEN_SECRET ||
    process.env.ADMIN_PASSWORD ||
    process.env.WHATSAPP_NUMBER ||
    'fusion-whatsapp-order-secret'
  );
}

/**
 * Creates a short HMAC-SHA256 signed token for an order ID so the redirect
 * route never accepts raw sequential or guessable order references.
 */
export function signOrderToken(orderId: string): string {
  const sig = crypto
    .createHmac('sha256', getOrderTokenSecret())
    .update(orderId)
    .digest('base64url')
    .slice(0, 16);
  return `${orderId}.${sig}`;
}

export function verifyOrderToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const dotIdx = token.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const orderId = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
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
}

export type MessageContext =
  | { kind: 'product'; product: ProductMessageData }
  | { kind: 'out_of_stock'; product: ProductMessageData }
  | { kind: 'wholesale'; product?: ProductMessageData; quantity?: number }
  | { kind: 'category'; categoryName: string; categoryUrl: string }
  | { kind: 'cart'; items: CartMessageItem[]; totalItems?: number }
  | { kind: 'order'; orderRef: string }
  | { kind: 'general' };

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function formatProductLabel(product: ProductMessageData, maxNameLen = 120): string {
  const name = truncateText(product.name.trim(), maxNameLen);
  const variant = product.variantLabel ? ` (${truncateText(product.variantLabel.trim(), 48)})` : '';
  const sku = product.sku ? ` - SKU: ${product.sku.trim()}` : '';
  return `${name}${variant}${sku}`;
}

export function buildWhatsAppMessage(
  ctx: MessageContext,
  _locale: string = WHATSAPP_CONFIG.defaultLocale
): string {
  const brand = WHATSAPP_CONFIG.brandName;
  const siteUrl = WHATSAPP_CONFIG.siteUrl;
  let message = '';

  switch (ctx.kind) {
    case 'product': {
      const qty = Math.min(9999, Math.max(1, Math.floor(ctx.product.quantity || 1)));
      const label = formatProductLabel(ctx.product);
      const pricePart =
        WHATSAPP_CONFIG.includePrice && typeof ctx.product.price === 'number'
          ? ` Price: $${ctx.product.price.toFixed(2)}.`
          : '';
      const url = `${siteUrl}/shop/${encodeURIComponent(ctx.product.slug)}`;
      message = `Hello ${brand}, I'm interested in ${label}.${pricePart} Quantity: ${qty}. ${url}`;
      break;
    }

    case 'out_of_stock': {
      const name = truncateText(ctx.product.name.trim(), 120);
      const url = `${siteUrl}/shop/${encodeURIComponent(ctx.product.slug)}`;
      message = `Hello ${brand}, please let me know when ${name} is back in stock. ${url}`;
      break;
    }

    case 'wholesale': {
      if (ctx.product) {
        const qty = Math.min(
          9999,
          Math.max(1, Math.floor(ctx.quantity || ctx.product.quantity || WHATSAPP_CONFIG.defaultBulkMinQty))
        );
        const name = truncateText(ctx.product.name.trim(), 120);
        const variant = ctx.product.variantLabel
          ? ` (${truncateText(ctx.product.variantLabel.trim(), 48)})`
          : '';
        const url = `${siteUrl}/shop/${encodeURIComponent(ctx.product.slug)}`;
        message = `Hello ${brand}, I'd like a bulk quote for ${qty} x ${name}${variant}. ${url}`;
      } else {
        message = `Hello ${brand}, I'd like a bulk quote for an order. ${siteUrl}/shop`;
      }
      break;
    }

    case 'category': {
      const cat = truncateText(ctx.categoryName.trim(), 80);
      message = `Hello ${brand}, I'd like some help choosing from ${cat}. ${ctx.categoryUrl}`;
      break;
    }

    case 'cart': {
      if (ctx.items.length === 0) {
        message = `Hello ${brand}, I need help with my cart. ${siteUrl}/cart`;
      } else {
        const maxLines = 10;
        const shown = ctx.items.slice(0, maxLines);
        const remaining = (ctx.totalItems ?? ctx.items.length) - shown.length;
        const lines = shown.map(
          (item) => `- ${item.quantity} x ${truncateText(item.name.trim(), 60)}`
        );
        if (remaining > 0) {
          lines.push(`and ${remaining} more item${remaining === 1 ? '' : 's'}`);
        }
        message = `Hello ${brand}, I need help with my cart:\n${lines.join('\n')}\n${siteUrl}/cart`;
      }
      break;
    }

    case 'order': {
      const cleanRef = ctx.orderRef.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
      message = `Hello ${brand}, I have a question about order #${cleanRef}.`;
      break;
    }

    case 'general':
    default: {
      message = `Hello ${brand}, I have a question about your store.`;
      break;
    }
  }

  return truncateText(message, WHATSAPP_CONFIG.maxMessageLength);
}

export function buildWaMeDestination(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

export const ALLOWED_WHATSAPP_TYPES = new Set<WhatsAppMessageType>([
  'product',
  'wholesale',
  'category',
  'cart',
  'order',
  'general',
]);
