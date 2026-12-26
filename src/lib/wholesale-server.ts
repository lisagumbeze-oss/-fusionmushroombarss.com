import crypto from 'crypto';
import prisma from '@/lib/prisma';
import {
  WHOLESALE_CONFIG,
  WholesaleOrderSummary,
  calculateWholesaleOrder,
} from './wholesale';
import type { BuyerDetails } from './wholesale-pdf';

export interface SelectionItemInput {
  productId: string;
  quantity: number;
}

// Simple in-memory sliding-window rate limiter (per IP & per email)
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    rateBuckets.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
  return true;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

export function generateInvoiceNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `PI-${datePart}-${randPart}`;
}

export function generateResumeToken(): string {
  return crypto.randomBytes(20).toString('hex');
}

export async function validateAndPriceSelection(
  rawItems: SelectionItemInput[],
  options?: { enforceMoq?: boolean }
): Promise<{ summary: WholesaleOrderSummary } | { error: string; status: number }> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'Select at least one product to create your invoice.', status: 400 };
  }
  if (rawItems.length > 200) {
    return { error: 'Too many line items in a single invoice.', status: 400 };
  }

  // Merge duplicate productIds and validate integer quantities
  const qtyById = new Map<string, number>();
  for (const item of rawItems) {
    if (!item?.productId || typeof item.productId !== 'string') continue;
    const qty = Math.floor(Number(item.quantity));
    if (!Number.isFinite(qty) || qty <= 0) continue;
    qtyById.set(item.productId, (qtyById.get(item.productId) || 0) + qty);
  }

  const ids = Array.from(qtyById.keys());
  if (ids.length === 0) {
    return { error: 'Select at least one product with quantity greater than zero.', status: 400 };
  }

  const products = await prisma.product.findMany({
    where: { id: { in: ids }, isActive: true },
  });

  if (products.length === 0) {
    return { error: 'No valid active products found for this selection.', status: 400 };
  }

  const productMap = new Map(products.map((p) => [p.id, p]));
  const entries: Array<{ product: any; quantity: number }> = [];

  for (const [productId, quantity] of qtyById.entries()) {
    const prod = productMap.get(productId);
    if (!prod) {
      return { error: `Product ${productId} is no longer available.`, status: 400 };
    }
    if (prod.stock < quantity) {
      return {
        error: `Requested quantity (${quantity}) for "${prod.name}" exceeds available stock (${prod.stock}).`,
        status: 400,
      };
    }
    entries.push({ product: prod, quantity });
  }

  const summary = calculateWholesaleOrder(entries);

  if (options?.enforceMoq !== false && !summary.meetsMoq) {
    return {
      error: `Minimum wholesale order quantity is ${WHOLESALE_CONFIG.moq} total units (currently ${summary.totalUnits}).`,
      status: 400,
    };
  }

  return { summary };
}

export async function saveWholesaleInvoice(params: {
  summary: WholesaleOrderSummary;
  buyer?: BuyerDetails;
  notifyStore?: boolean;
  status?: 'GENERATED' | 'EMAILED';
}) {
  const invoiceNumber = generateInvoiceNumber();
  const token = generateResumeToken();
  const now = new Date();
  const validUntil = new Date(
    now.getTime() + WHOLESALE_CONFIG.invoiceValidityDays * 24 * 60 * 60 * 1000
  );

  const record = await (prisma as any).wholesaleInvoice.create({
    data: {
      invoiceNumber,
      token,
      status: params.status || 'GENERATED',
      currency: params.summary.currency,
      itemsJson: JSON.stringify(params.summary.lines),
      totalUnits: params.summary.totalUnits,
      retailSubtotal: params.summary.retailSubtotal,
      tierSavings: params.summary.tierSavings,
      netSubtotal: params.summary.netSubtotal,
      shippingAmount: params.summary.estimatedShipping,
      grandTotal: params.summary.grandTotal,
      buyerName: params.buyer?.name?.trim() || null,
      buyerCompany: params.buyer?.company?.trim() || null,
      buyerEmail: params.buyer?.email?.trim() || null,
      buyerPhone: params.buyer?.phone?.trim() || null,
      buyerAddress: params.buyer?.address?.trim() || null,
      buyerTaxId: params.buyer?.taxId?.trim() || null,
      buyerPoNumber: params.buyer?.poNumber?.trim() || null,
      buyerNotes: params.buyer?.notes?.trim() || null,
      notifyStore: Boolean(params.notifyStore),
      validUntil,
      emailedAt: params.status === 'EMAILED' ? now : null,
    },
  });

  return { record, issueDate: now, validUntil };
}
