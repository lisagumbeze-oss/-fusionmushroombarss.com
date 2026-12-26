import crypto from 'crypto';
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

function verifySvixSignature(
  payload: string,
  headers: Headers,
  secret: string
): boolean {
  const svixId = headers.get('svix-id');
  const svixTimestamp = headers.get('svix-timestamp');
  const svixSignature = headers.get('svix-signature');
  if (!svixId || !svixTimestamp || !svixSignature) return false;

  // Reject stale timestamps (> 5 minutes)
  const ts = parseInt(svixTimestamp, 10);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) {
    return false;
  }

  const secretKey = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  const keyBytes = Buffer.from(secretKey, 'base64');
  const signedContent = `${svixId}.${svixTimestamp}.${payload}`;
  const expected = crypto
    .createHmac('sha256', keyBytes)
    .update(signedContent)
    .digest('base64');

  const signatures = svixSignature.split(' ').map((part) => part.split(',')[1]);
  return signatures.some((sig) => {
    if (!sig) return false;
    try {
      return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
    } catch {
      return false;
    }
  });
}

const EVENT_TO_STATUS: Record<string, string> = {
  'email.sent': 'SENT',
  'email.delivered': 'DELIVERED',
  'email.bounced': 'BOUNCED',
  'email.complained': 'COMPLAINED',
  'email.delivery_delayed': 'DELAYED',
  'email.failed': 'FAILED',
};

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const secret = process.env.RESEND_WEBHOOK_SECRET;

    if (secret) {
      const valid = verifySvixSignature(rawBody, request.headers, secret);
      if (!valid) {
        return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
      }
    }

    const event = JSON.parse(rawBody);
    const type: string = event?.type || '';
    const resendId: string | undefined = event?.data?.email_id;
    const mappedStatus = EVENT_TO_STATUS[type];

    if (resendId && mappedStatus) {
      const bounceMessage =
        mappedStatus === 'BOUNCED' || mappedStatus === 'FAILED'
          ? String(event?.data?.bounce?.message || type).slice(0, 500)
          : undefined;

      await Promise.all([
        (prisma as any).emailLog.updateMany({
          where: { resendId },
          data: {
            status: mappedStatus,
            lastError: bounceMessage,
          },
        }),
        (prisma as any).orderUpdate.updateMany({
          where: { resendEmailId: resendId },
          data: {
            status: mappedStatus,
            lastError: bounceMessage,
          },
        }),
      ]);

      // On hard bounce, flag the order's email so admins are alerted before emailing again
      if (mappedStatus === 'BOUNCED') {
        const [matchingLog, matchingUpdate] = await Promise.all([
          (prisma as any).emailLog.findFirst({
            where: { resendId, recipientRole: 'customer' },
            select: { orderId: true },
          }),
          (prisma as any).orderUpdate.findFirst({
            where: { resendEmailId: resendId, isTest: false },
            select: { orderId: true },
          }),
        ]);
        const targetOrderId = matchingUpdate?.orderId || matchingLog?.orderId;
        if (targetOrderId) {
          await prisma.order.update({
            where: { id: targetOrderId },
            data: {
              emailBounced: true,
              emailBounceReason: bounceMessage || 'Hard bounce reported by mail provider',
            },
          });
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[Resend Webhook] Error:', error);
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 400 });
  }
}
