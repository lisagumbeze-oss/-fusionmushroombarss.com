import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import prisma from '@/lib/prisma';
import { escapeHtml, siteUrl } from '@/lib/email';

export type OrderUpdateType = 'payment' | 'tracking' | 'message' | 'request';

export type OrderUpdateSubtype =
  // Payment
  | 'payment_instructions'
  | 'payment_reminder'
  | 'payment_link'
  | 'payment_received'
  // Tracking
  | 'shipped'
  | 'out_for_delivery'
  | 'pickup_ready'
  | 'delivery_delay'
  | 'delivered_with_proof'
  // Message
  | 'custom_message'
  // Request
  | 'info_request';

export interface CarrierConfig {
  id: string;
  name: string;
  trackingUrlPattern: string | null;
}

export const CONFIGURED_CARRIERS: CarrierConfig[] = [
  {
    id: 'usps',
    name: 'USPS',
    trackingUrlPattern: 'https://tools.usps.com/go/TrackConfirmAction?tLabels={tracking}',
  },
  {
    id: 'ups',
    name: 'UPS',
    trackingUrlPattern: 'https://www.ups.com/track?tracknum={tracking}',
  },
  {
    id: 'fedex',
    name: 'FedEx',
    trackingUrlPattern: 'https://www.fedex.com/fedextrack/?trknbr={tracking}',
  },
  {
    id: 'dhl',
    name: 'DHL Express',
    trackingUrlPattern: 'https://www.dhl.com/en/express/tracking.html?AWB={tracking}',
  },
  {
    id: 'canada_post',
    name: 'Canada Post',
    trackingUrlPattern: 'https://www.canadapost-postescanada.ca/track-reperage/en#/search?searchFor={tracking}',
  },
  {
    id: 'royal_mail',
    name: 'Royal Mail',
    trackingUrlPattern: 'https://www.royalmail.com/track-your-item#/tracking-results/{tracking}',
  },
  {
    id: 'other',
    name: 'Other Carrier',
    trackingUrlPattern: null,
  },
];

export const ATTACHMENT_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024, // 5 MB per file
  maxTotalBytes: 10 * 1024 * 1024, // 10 MB total (well under Resend 40MB limit)
  maxFiles: 5,
  allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg'] as const,
};

export const RATE_LIMITS = {
  perOrderPerHour: Number(process.env.ORDER_UPDATE_RATE_LIMIT_PER_ORDER || 10),
  perAdminPerHour: Number(process.env.ORDER_UPDATE_RATE_LIMIT_PER_ADMIN || 60),
};

export const ALLOWED_CTA_DOMAINS = [
  'fusionmushroombarss.com',
  'www.fusionmushroombarss.com',
];

export const ALLOWED_PAYMENT_GATEWAY_DOMAINS = [
  'checkout.stripe.com',
  'buy.stripe.com',
  'paystack.com',
  'checkout.paystack.com',
  'checkout.flutterwave.com',
  'commerce.coinbase.com',
  'fusionmushroombarss.com',
];

export const UPLOAD_TMP_DIR = path.join(process.cwd(), '.tmp', 'order-update-uploads');

export interface AttachmentMetadata {
  storageKey: string;
  name: string;
  type: string;
  size: number;
  generatedKind?: 'invoice' | 'receipt';
}

export interface PaymentFields {
  paymentMethodLabel?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  ibanOrRouting?: string;
  paymentReference?: string;
  dueDate?: string;
  instructionsText?: string;
  proofMethod?: 'reply' | 'link';
  proofLink?: string;
  paymentLinkUrl?: string;
}

export interface TrackingFields {
  carrier?: string;
  customCarrierName?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  shippedDate?: string;
  estimatedDelivery?: string;
  includedItemIds?: string[];
  pickupLocation?: string;
  pickupHours?: string;
  delayReason?: string;
  newEstimatedDelivery?: string;
}

export interface CustomMessageFields {
  headline?: string;
  bodyHtml?: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface InfoRequestFields {
  neededType?:
    | 'address_confirmation'
    | 'phone_number'
    | 'variant_choice'
    | 'document_verification'
    | 'option_decision'
    | 'other';
  questionText?: string;
  responseDeadline?: string;
  responseMethod?: 'reply' | 'signed_link';
  saveAwaitingNote?: boolean;
}

export interface OrderUpdatePayload {
  updateKey: string;
  type: OrderUpdateType;
  subtype: OrderUpdateSubtype;
  subject?: string;
  note?: string;
  recipientOverride?: string;
  recipientChangedReason?: string;
  linkedStatusChange?: string | null;
  copyToAdmin?: boolean;
  attachments?: AttachmentMetadata[];
  fields: PaymentFields | TrackingFields | CustomMessageFields | InfoRequestFields;
}

// ---------------------------------------------------------------------------
// Security, validation, and sanitization helpers
// ---------------------------------------------------------------------------

const STRICT_EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;

export function containsHeaderInjection(value: string): boolean {
  return /[\r\n\0]/.test(value);
}

export function validateStrictEmail(email: string): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = String(email || '').trim();
  if (!trimmed || trimmed.length > 254) {
    return { ok: false, error: 'Invalid email address.' };
  }
  if (containsHeaderInjection(trimmed)) {
    return { ok: false, error: 'Email contains illegal header characters.' };
  }
  if (!STRICT_EMAIL_RE.test(trimmed)) {
    return { ok: false, error: 'Email format is invalid.' };
  }
  return { ok: true, value: trimmed };
}

export function validateHttpsUrl(
  rawUrl: string,
  allowedDomains?: string[]
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { ok: false, error: 'URL is required.' };
  if (containsHeaderInjection(trimmed)) {
    return { ok: false, error: 'URL contains illegal characters.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'URL must use HTTPS.' };
    }
    if (allowedDomains && allowedDomains.length > 0) {
      const host = parsed.hostname.toLowerCase();
      const allowed = allowedDomains.some(
        (d) => host === d.toLowerCase() || host.endsWith(`.${d.toLowerCase()}`)
      );
      if (!allowed) {
        return {
          ok: false,
          error: `URL domain "${host}" is not on the allowed domain list.`,
        };
      }
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return { ok: false, error: 'Invalid URL format.' };
  }
}

export function buildCarrierTrackingUrl(carrierId: string, trackingNumber: string): string | null {
  const cleanTracking = trackingNumber.trim();
  if (!cleanTracking) return null;
  const carrier = CONFIGURED_CARRIERS.find((c) => c.id === carrierId);
  if (!carrier?.trackingUrlPattern) return null;
  return carrier.trackingUrlPattern.replace('{tracking}', encodeURIComponent(cleanTracking));
}

/**
 * Strict server-side allowlist sanitizer for Custom Message limited rich text:
 * Allows ONLY: p, br, strong, b, em, i, ul, ol, li, and <a href="https://...">
 * Strips scripts, styles, iframes, forms, event handlers, and non-HTTPS links.
 */
export function sanitizeLimitedRichText(input: string): string {
  if (!input) return '';

  // 1. Remove dangerous container blocks completely
  let cleaned = input
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*>[\s\S]*?<\/embed>/gi, '')
    .replace(/<form\b[^>]*>[\s\S]*?<\/form>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // 2. Process every HTML tag against strict allowlist
  const allowedSimpleTags = new Set(['p', 'br', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li']);

  cleaned = cleaned.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (match, rawTag, rawAttrs) => {
    const tag = String(rawTag).toLowerCase();
    const isClosing = match.startsWith('</');

    if (allowedSimpleTags.has(tag)) {
      if (tag === 'br') return '<br />';
      return isClosing ? `</${tag}>` : `<${tag}>`;
    }

    if (tag === 'a') {
      if (isClosing) return '</a>';
      const hrefMatch = String(rawAttrs).match(/href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = (hrefMatch?.[1] || hrefMatch?.[2] || hrefMatch?.[3] || '').trim();
      const validated = validateHttpsUrl(rawHref);
      if (!validated.ok) {
        return '';
      }
      return `<a href="${escapeHtml(validated.url)}" target="_blank" rel="noopener noreferrer" style="color:#9a6b32;text-decoration:underline;">`;
    }

    // Disallowed tag: strip tag wrapper
    return '';
  });

  // 3. If the user entered plain text without <p> tags, wrap paragraphs cleanly
  if (!/<(p|ul|ol)\b/i.test(cleaned)) {
    const paragraphs = cleaned
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${p.replace(/\n/g, '<br />')}</p>`);
    return paragraphs.join('');
  }

  return cleaned.trim();
}

export function validateAccountNumberFormat(accountNumber: string): {
  ok: boolean;
  warning?: string;
} {
  const clean = accountNumber.replace(/\s+/g, '').trim();
  if (!clean) return { ok: true };
  // Allow crypto addresses (bc1..., 1..., 3..., 0x...), cashtags ($...), email-based Zelle, IBAN, or digits-only account numbers
  if (clean.startsWith('$') || clean.includes('@') || /^(bc1|[13]|0x)[a-zA-Z0-9]{20,}$/.test(clean)) {
    return { ok: true };
  }
  // IBAN check (2 letters + 2 digits + 11..30 alphanumeric)
  if (/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/i.test(clean)) {
    return { ok: verifyIbanChecksum(clean), warning: verifyIbanChecksum(clean) ? undefined : 'IBAN checksum appears invalid.' };
  }
  // Standard numeric bank account number (6-20 digits, optional hyphens)
  if (/^\d[\d-]{5,22}$/.test(clean)) {
    return { ok: true };
  }
  return {
    ok: false,
    warning: 'Account identifier format is unusual — please verify digits, IBAN, or wallet address carefully.',
  };
}

function verifyIbanChecksum(iban: string): boolean {
  const rearranged = (iban.slice(4) + iban.slice(0, 4)).toUpperCase();
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
  let remainder = 0;
  for (let i = 0; i < numeric.length; i++) {
    remainder = (remainder * 10 + Number(numeric[i])) % 97;
  }
  return remainder === 1;
}

// ---------------------------------------------------------------------------
// Signed Guest Order View Token
// ---------------------------------------------------------------------------

function getOrderTokenSecret(): string {
  return (
    process.env.ORDER_TOKEN_SECRET ||
    process.env.ADMIN_PASSWORD ||
    'fusion-order-token-fallback-secret'
  );
}

export function createOrderViewToken(orderId: string, customerEmail: string): string {
  const payload = `${orderId}:${customerEmail.trim().toLowerCase()}`;
  return crypto
    .createHmac('sha256', getOrderTokenSecret())
    .update(payload)
    .digest('hex')
    .slice(0, 32);
}

export function verifyOrderViewToken(orderId: string, customerEmail: string, token: string): boolean {
  if (!token) return false;
  const expected = createOrderViewToken(orderId, customerEmail);
  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  } catch {
    return false;
  }
}

export function buildCustomerOrderUrl(orderId: string, customerEmail: string): string {
  const token = createOrderViewToken(orderId, customerEmail);
  return siteUrl(`/order/${orderId}?token=${token}`);
}

export function computeHtmlHash(html: string): string {
  return crypto.createHash('sha256').update(html).digest('hex');
}

// ---------------------------------------------------------------------------
// Magic-byte attachment validation & temp storage
// ---------------------------------------------------------------------------

export function sanitizeAttachmentFilename(filename: string): string {
  const base = path.basename(filename || 'attachment');
  const cleaned = base.replace(/[^a-zA-Z0-9 ._()-]/g, '_').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 120) || 'attachment';
}

export function detectMimeTypeByMagicBytes(buffer: Buffer): 'application/pdf' | 'image/png' | 'image/jpeg' | null {
  if (!buffer || buffer.length < 4) return null;
  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return 'application/pdf';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

export async function saveTempAttachment(
  buffer: Buffer,
  originalFilename: string,
  generatedKind?: 'invoice' | 'receipt'
): Promise<{ ok: true; meta: AttachmentMetadata } | { ok: false; error: string }> {
  if (buffer.length === 0) {
    return { ok: false, error: 'File is empty.' };
  }
  if (buffer.length > ATTACHMENT_LIMITS.maxFileBytes) {
    return {
      ok: false,
      error: `File exceeds the ${Math.round(ATTACHMENT_LIMITS.maxFileBytes / (1024 * 1024))} MB per-file limit.`,
    };
  }

  const detectedMime = detectMimeTypeByMagicBytes(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      error: 'Unsupported file content. Only valid PDF, PNG, and JPG files are allowed (verified by file signature).',
    };
  }

  await fs.mkdir(UPLOAD_TMP_DIR, { recursive: true });
  const ext = detectedMime === 'application/pdf' ? '.pdf' : detectedMime === 'image/png' ? '.png' : '.jpg';
  const storageKey = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(UPLOAD_TMP_DIR, storageKey);
  await fs.writeFile(fullPath, buffer);

  return {
    ok: true,
    meta: {
      storageKey,
      name: sanitizeAttachmentFilename(originalFilename),
      type: detectedMime,
      size: buffer.length,
      generatedKind,
    },
  };
}

export async function loadTempAttachmentsForSend(
  attachments: AttachmentMetadata[]
): Promise<Array<{ filename: string; content: Buffer; contentType: string; storageKey: string }>> {
  const loaded: Array<{ filename: string; content: Buffer; contentType: string; storageKey: string }> = [];
  let totalBytes = 0;

  for (const att of attachments) {
    const safeKey = path.basename(att.storageKey);
    const fullPath = path.join(UPLOAD_TMP_DIR, safeKey);
    const buf = await fs.readFile(fullPath);
    const detected = detectMimeTypeByMagicBytes(buf);
    if (!detected) {
      throw new Error(`Attachment "${att.name}" failed content verification.`);
    }
    totalBytes += buf.length;
    if (totalBytes > ATTACHMENT_LIMITS.maxTotalBytes) {
      throw new Error('Total attachment size exceeds 10 MB limit.');
    }
    loaded.push({
      filename: sanitizeAttachmentFilename(att.name),
      content: buf,
      contentType: detected,
      storageKey: safeKey,
    });
  }

  return loaded;
}

export async function deleteTempAttachments(attachments: AttachmentMetadata[]): Promise<void> {
  for (const att of attachments) {
    try {
      const safeKey = path.basename(att.storageKey);
      await fs.unlink(path.join(UPLOAD_TMP_DIR, safeKey));
    } catch {
      // Already cleaned up
    }
  }
}

// ---------------------------------------------------------------------------
// Business rules, bank-detail fraud check, duplicate check, rate limits
// ---------------------------------------------------------------------------

export interface ValidationAlert {
  code: string;
  level: 'warning' | 'block';
  message: string;
}

export async function checkRateLimits(orderId: string, adminUserId: string): Promise<{
  ok: true;
} | { ok: false; error: string }> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

  const [orderCount, adminCount] = await Promise.all([
    (prisma as any).orderUpdate.count({
      where: { orderId, isTest: false, createdAt: { gte: oneHourAgo } },
    }),
    (prisma as any).orderUpdate.count({
      where: { adminUserId, isTest: false, createdAt: { gte: oneHourAgo } },
    }),
  ]);

  if (orderCount >= RATE_LIMITS.perOrderPerHour) {
    return {
      ok: false,
      error: `Rate limit reached: maximum ${RATE_LIMITS.perOrderPerHour} updates per order per hour.`,
    };
  }
  if (adminCount >= RATE_LIMITS.perAdminPerHour) {
    return {
      ok: false,
      error: `Rate limit reached: maximum ${RATE_LIMITS.perAdminPerHour} updates per admin per hour.`,
    };
  }
  return { ok: true };
}

export async function evaluateOrderUpdateRules(params: {
  order: any;
  payload: OrderUpdatePayload;
  effectiveRecipient: string;
  recipientWasOverridden: boolean;
}): Promise<{ warnings: ValidationAlert[]; blocks: ValidationAlert[]; detailsDifferFromUsual: boolean }> {
  const { order, payload, effectiveRecipient, recipientWasOverridden } = params;
  const warnings: ValidationAlert[] = [];
  const blocks: ValidationAlert[] = [];
  let detailsDifferFromUsual = false;

  const statusUpper = String(order.status || 'PENDING').toUpperCase();

  // 1. Bounced email block
  if (order.emailBounced && !recipientWasOverridden) {
    blocks.push({
      code: 'RECIPIENT_BOUNCED',
      level: 'block',
      message: `Customer email (${effectiveRecipient}) previously hard-bounced${
        order.emailBounceReason ? `: ${order.emailBounceReason}` : ''
      }. Contact the customer by phone or WhatsApp before emailing again.`,
    });
  } else if (!recipientWasOverridden) {
    const recentBounce = await (prisma as any).emailLog.findFirst({
      where: { orderId: order.id, status: 'BOUNCED', recipientRole: 'customer' },
      orderBy: { createdAt: 'desc' },
    });
    if (recentBounce) {
      blocks.push({
        code: 'RECIPIENT_BOUNCED',
        level: 'block',
        message: `Previous email to this customer bounced (${recentBounce.lastError || 'hard bounce'}). Contact them by phone or WhatsApp instead.`,
      });
    }
  }

  // 2. Payment details / reminder on already Paid/Completed order
  if (
    payload.type === 'payment' &&
    (payload.subtype === 'payment_instructions' ||
      payload.subtype === 'payment_reminder' ||
      payload.subtype === 'payment_link') &&
    ['PAID', 'COMPLETED', 'SHIPPED', 'DELIVERED'].includes(statusUpper)
  ) {
    warnings.push({
      code: 'ORDER_ALREADY_PAID',
      level: 'warning',
      message: `This order is already marked ${statusUpper}. Confirm you really want to send a payment request/reminder.`,
    });
  }

  // 3. Tracking on Cancelled, Refunded, or Pending-unpaid order
  if (payload.type === 'tracking') {
    if (['CANCELLED', 'REFUNDED'].includes(statusUpper)) {
      blocks.push({
        code: 'TRACKING_ON_CANCELLED_ORDER',
        level: 'block',
        message: `Cannot send tracking details on a ${statusUpper} order.`,
      });
    } else if (statusUpper === 'PENDING') {
      warnings.push({
        code: 'TRACKING_ON_UNPAID_ORDER',
        level: 'warning',
        message: 'This order is still PENDING (unpaid). Confirm before sending shipping/tracking details.',
      });
    }
  }

  // 4. Duplicate send within last 10 minutes
  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000);
  const recentSameType = await (prisma as any).orderUpdate.findFirst({
    where: {
      orderId: order.id,
      type: payload.type,
      isTest: false,
      status: { in: ['QUEUED', 'SENT', 'DELIVERED'] },
      createdAt: { gte: tenMinAgo },
    },
    orderBy: { createdAt: 'desc' },
  });
  if (recentSameType) {
    const sentTime = new Date(recentSameType.createdAt).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    warnings.push({
      code: 'DUPLICATE_RECENT_SEND',
      level: 'warning',
      message: `You already sent a ${payload.type} update at ${sentTime}. Send again?`,
    });
  }

  // 5. Recipient override warning
  if (recipientWasOverridden) {
    warnings.push({
      code: 'RECIPIENT_OVERRIDDEN',
      level: 'warning',
      message: `Recipient changed from ${order.customerEmail} to ${effectiveRecipient}. This override is logged in the audit trail.`,
    });
  }

  // 6. Bank-detail fraud protection for payment emails
  if (payload.type === 'payment' && payload.subtype !== 'payment_received') {
    const pf = payload.fields as PaymentFields;
    const typedAccount = (pf.accountNumber || '').trim();
    if (typedAccount) {
      const fmt = validateAccountNumberFormat(typedAccount);
      if (!fmt.ok && fmt.warning) {
        warnings.push({
          code: 'UNUSUAL_ACCOUNT_FORMAT',
          level: 'warning',
          message: fmt.warning,
        });
      }

      const storedMethods = await prisma.manualPaymentMethod.findMany({
        where: { isActive: true },
      });
      const knownDetails = storedMethods.map((m) => m.details.trim().toLowerCase());

      // Also check last sent payment update across the store
      const lastPaymentUpdate = await (prisma as any).orderUpdate.findFirst({
        where: {
          type: 'payment',
          isTest: false,
          status: { in: ['SENT', 'DELIVERED'] },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (lastPaymentUpdate) {
        try {
          const parsed = JSON.parse(lastPaymentUpdate.structuredFields || '{}');
          if (parsed.accountNumber) {
            knownDetails.push(String(parsed.accountNumber).trim().toLowerCase());
          }
        } catch {
          // ignore
        }
      }

      if (knownDetails.length > 0 && !knownDetails.includes(typedAccount.toLowerCase())) {
        detailsDifferFromUsual = true;
        warnings.push({
          code: 'BANK_DETAILS_DIFFER',
          level: 'warning',
          message:
            'Details differ from your usual payment details configured in the store. Double-check the account/wallet details to prevent fraud.',
        });
      }
    }
  }

  return { warnings, blocks, detailsDifferFromUsual };
}
