import prisma from '@/lib/prisma';
import {
  FROM_ORDERS,
  ORDER_EMAIL,
  renderEmail,
  sendIdempotentEmail,
  siteUrl,
} from '@/lib/email';
import {
  CustomerOrderStatus,
  OrderStatusEmail,
  getStatusEmailSubject,
} from '@/emails/order-status-email';

export type OrderStatus =
  | 'PENDING'
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED';

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['PAID', 'PROCESSING', 'SHIPPED', 'COMPLETED', 'CANCELLED'],
  PAID: ['PROCESSING', 'SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
  PROCESSING: ['PAID', 'SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
  SHIPPED: ['DELIVERED', 'COMPLETED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
  DELIVERED: ['COMPLETED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
  COMPLETED: ['REFUNDED', 'PARTIALLY_REFUNDED'],
  CANCELLED: ['REFUNDED', 'PARTIALLY_REFUNDED'],
  REFUNDED: [],
  PARTIALLY_REFUNDED: ['REFUNDED'],
};

export function isValidStatusTransition(from: string, to: string): boolean {
  const f = from.toUpperCase() as OrderStatus;
  const t = to.toUpperCase() as OrderStatus;
  if (f === t) return false;
  return (ALLOWED_TRANSITIONS[f] || []).includes(t);
}

export interface UpdateOrderStatusOptions {
  actor?: string;
  reason?: string;
  trackingCarrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  forceResend?: boolean;
  /**
   * 'auto' (default): sends the standard automatic customer status email.
   * 'linked-update': suppresses the automatic status email because an admin manual update
   *   email is serving as the single customer email for this status transition.
   */
  emailMode?: 'auto' | 'linked-update';
  linkedUpdateId?: string;
}

export function getCanonicalStatusEmailKey(orderId: string, status: OrderStatus | string): string {
  return `${orderId}:${status.trim().toLowerCase()}:customer`;
}

export function getAllowedNextStatuses(from: string): OrderStatus[] {
  const f = from.toUpperCase() as OrderStatus;
  return ALLOWED_TRANSITIONS[f] || [];
}

/**
 * SINGLE ORDER-STATUS CHOKE POINT
 * Strict recipient rule:
 *   - Status changes ALWAYS email the CUSTOMER ONLY.
 *   - NEVER email the admin on status changes (no To, no CC, no BCC).
 */
export async function updateOrderStatus(
  orderId: string,
  rawNewStatus: string,
  options: UpdateOrderStatusOptions = {}
) {
  const newStatus = rawNewStatus.trim().toUpperCase() as OrderStatus;

  const existing = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true },
  });

  if (!existing) {
    return { ok: false as const, error: 'Order not found', status: 404 };
  }

  const currentStatus = existing.status.toUpperCase() as OrderStatus;

  // Same status -> no-op, send nothing
  if (currentStatus === newStatus && !options.forceResend) {
    return { ok: true as const, unchanged: true as const, status: currentStatus };
  }

  if (currentStatus !== newStatus && !isValidStatusTransition(currentStatus, newStatus)) {
    return {
      ok: false as const,
      error: `Invalid order status transition: ${currentStatus} -> ${newStatus}`,
      status: 400,
    };
  }

  // Write status update + audit history inside one transaction
  const updated = await prisma.$transaction(async (tx) => {
    const ord = await tx.order.update({
      where: { id: orderId },
      data: { status: newStatus },
      include: { items: true },
    });

    await (tx as any).orderStatusHistory.create({
      data: {
        orderId,
        fromStatus: currentStatus,
        toStatus: newStatus,
        actor: options.actor || 'admin',
        reason: options.reason || null,
        trackingCarrier: options.trackingCarrier || null,
        trackingNumber: options.trackingNumber || null,
        trackingUrl: options.trackingUrl || null,
      },
    });

    return ord;
  });

  // Dispatch CUSTOMER-ONLY email for all post-creation status changes
  // unless suppressed by a linked manual admin order update (prevents double emails).
  if (
    options.emailMode !== 'linked-update' &&
    newStatus !== 'PENDING' &&
    updated.customerEmail
  ) {
    const customerStatus = newStatus as CustomerOrderStatus;
    const html = await renderEmail(
      OrderStatusEmail({
        status: customerStatus,
        customerName: updated.customerName,
        orderId: updated.id,
        totalAmount: updated.totalAmount,
        shippingAddress: updated.shippingAddress,
        items: updated.items.map((i) => ({
          productName: i.productName,
          quantity: i.quantity,
          price: i.price,
        })),
        reason: options.reason,
        trackingCarrier: options.trackingCarrier,
        trackingNumber: options.trackingNumber,
        trackingUrl: options.trackingUrl,
        shopUrl: siteUrl('/shop'),
        contactUrl: siteUrl('/contact'),
      })
    );

    await sendIdempotentEmail({
      idempotencyKey: getCanonicalStatusEmailKey(updated.id, newStatus),
      orderId: updated.id,
      eventType: newStatus.toLowerCase(),
      recipientRole: 'customer',
      to: updated.customerEmail,
      from: FROM_ORDERS,
      replyTo: ORDER_EMAIL,
      template: `order_status_${newStatus.toLowerCase()}`,
      subject: getStatusEmailSubject(customerStatus, updated.id),
      html,
      forceResend: options.forceResend,
    });
  }

  return {
    ok: true as const,
    order: updated,
    status: newStatus,
    canonicalEmailKey: getCanonicalStatusEmailKey(updated.id, newStatus),
    automaticEmailSuppressed: options.emailMode === 'linked-update',
  };
}
