import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
  isAdminOrderUpdatesEnabled,
  requireAdminPermission,
} from '@/lib/admin-auth';
import { getAllowedNextStatuses } from '@/lib/order-status';
import { CONFIGURED_CARRIERS } from '@/lib/order-updates';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminPermission('orders:email_customer', request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id: orderId } = await context.params;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        paymentMethod: true,
        updates: { orderBy: { createdAt: 'desc' }, take: 50 },
        shipments: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const [emailLogs, statusHistory, paymentMethods] = await Promise.all([
      (prisma as any).emailLog.findMany({
        where: { orderId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      (prisma as any).orderStatusHistory.findMany({
        where: { orderId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.manualPaymentMethod.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    // Merge manual OrderUpdates and automatic EmailLogs into one chronological timeline
    const manualResendIds = new Set(
      order.updates.map((u: any) => u.resendEmailId).filter(Boolean)
    );

    const timeline = [
      ...order.updates.map((u: any) => ({
        id: u.id,
        source: 'manual' as const,
        type: u.type,
        subtype: u.subtype,
        subject: u.subject,
        sender: u.isTest ? `${u.adminUserId} (Test)` : u.adminUserId,
        recipient: u.recipient,
        status: u.status,
        linkedStatusChange: u.linkedStatusChange,
        copyToAdmin: u.copyToAdmin,
        isTest: u.isTest,
        attachments: JSON.parse(u.attachments || '[]'),
        lastError: u.lastError,
        attempts: u.attempts,
        renderedHtml: u.renderedHtml,
        createdAt: u.createdAt,
      })),
      ...emailLogs
        .filter((log: any) => {
          // Avoid duplicating manual sends that already have an OrderUpdate row
          if (log.template?.startsWith('admin_order_update_')) return false;
          if (log.resendId && manualResendIds.has(log.resendId)) return false;
          return true;
        })
        .map((log: any) => ({
          id: log.id,
          source: 'automatic' as const,
          type: log.eventType,
          subtype: log.template,
          subject: log.subject,
          sender: 'Automatic',
          recipient: log.recipientMasked,
          recipientRole: log.recipientRole,
          status: log.status,
          linkedStatusChange: null,
          copyToAdmin: false,
          isTest: false,
          attachments: [],
          lastError: log.lastError,
          attempts: log.attempts,
          renderedHtml: null,
          createdAt: log.createdAt,
        })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return NextResponse.json({
      enabled: isAdminOrderUpdatesEnabled(),
      admin: {
        userId: auth.admin.userId,
        email: auth.admin.email,
        role: auth.admin.role,
        permissions: auth.admin.permissions,
      },
      order: {
        id: order.id,
        status: order.status,
        customerName: order.customerName,
        customerEmail: order.customerEmail,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress,
        shippingPrice: order.shippingPrice,
        totalAmount: order.totalAmount,
        paymentMethod: order.paymentMethod,
        paymentReference: order.paymentReference,
        paymentDueDate: order.paymentDueDate,
        paymentInstructionsSent: order.paymentInstructionsSent,
        awaitingCustomerNote: order.awaitingCustomerNote,
        emailBounced: order.emailBounced,
        emailBounceReason: order.emailBounceReason,
        items: order.items,
        shipments: order.shipments,
        createdAt: order.createdAt,
      },
      allowedNextStatuses: getAllowedNextStatuses(order.status),
      carriers: CONFIGURED_CARRIERS,
      paymentMethods,
      timeline,
      statusHistory,
    });
  } catch (error) {
    console.error('[Admin OrderUpdates GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load order communications' }, { status: 500 });
  }
}
