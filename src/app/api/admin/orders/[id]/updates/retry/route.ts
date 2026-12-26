import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminPermission } from '@/lib/admin-auth';
import { FROM_ORDERS, ORDER_EMAIL, sendIdempotentEmail } from '@/lib/email';
import {
  AttachmentMetadata,
  deleteTempAttachments,
  loadTempAttachmentsForSend,
} from '@/lib/order-updates';

export const dynamic = 'force-dynamic';

/**
 * Retries a FAILED OrderUpdate without re-running any status transition.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminPermission('orders:email_customer', request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const { id: orderId } = await context.params;
    const body = await request.json();
    const updateId = String(body?.updateId || '').trim();

    if (!updateId) {
      return NextResponse.json({ error: 'updateId is required' }, { status: 400 });
    }

    const existing = await (prisma as any).orderUpdate.findUnique({
      where: { id: updateId },
    });

    if (!existing || existing.orderId !== orderId) {
      return NextResponse.json({ error: 'Order update not found' }, { status: 404 });
    }

    if (existing.status !== 'FAILED') {
      return NextResponse.json(
        { error: `Only FAILED updates can be retried (current status: ${existing.status}).` },
        { status: 400 }
      );
    }

    const attachments: AttachmentMetadata[] = JSON.parse(existing.attachments || '[]');
    let loadedAttachments: Awaited<ReturnType<typeof loadTempAttachmentsForSend>> = [];
    if (attachments.length > 0) {
      try {
        loadedAttachments = await loadTempAttachmentsForSend(attachments);
      } catch {
        // Temp files may have expired; proceed without or surface clearly
      }
    }

    const retryKey = `manual_update:${existing.updateKey}:retry:${existing.attempts + 1}`;
    const sendRes = await sendIdempotentEmail({
      idempotencyKey: retryKey,
      orderId,
      eventType: `manual_${existing.type}`,
      recipientRole: 'customer',
      to: existing.recipient,
      from: FROM_ORDERS,
      replyTo: ORDER_EMAIL,
      template: `admin_order_update_${existing.type}`,
      subject: existing.subject,
      html: existing.renderedHtml,
      attachments: loadedAttachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    });

    let nextStatus = 'SENT';
    let resendEmailId: string | null = existing.resendEmailId;
    let lastError: string | null = null;

    if ('failed' in sendRes && sendRes.failed) {
      nextStatus = 'FAILED';
      lastError = String(sendRes.error || 'Retry failed').slice(0, 500);
    } else if ('skipped' in sendRes && sendRes.skipped) {
      nextStatus = 'SKIPPED';
    } else if ('resendId' in sendRes) {
      resendEmailId = sendRes.resendId || null;
    }

    const updated = await (prisma as any).orderUpdate.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        resendEmailId,
        lastError,
        attempts: existing.attempts + 1,
      },
    });

    if (nextStatus !== 'FAILED' && attachments.length > 0) {
      await deleteTempAttachments(attachments);
    }

    return NextResponse.json({
      success: nextStatus !== 'FAILED',
      update: updated,
    });
  } catch (error) {
    console.error('[Admin OrderUpdates Retry] Error:', error);
    return NextResponse.json({ error: 'Retry failed' }, { status: 500 });
  }
}
