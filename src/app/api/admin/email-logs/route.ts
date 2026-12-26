import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import prisma from '@/lib/prisma';
import { updateOrderStatus } from '@/lib/order-status';

export const dynamic = 'force-dynamic';

async function isAdminAuthenticated() {
  const cookieStore = await cookies();
  return Boolean(cookieStore.get('admin_session'));
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get('orderId');

    const logs = await (prisma as any).emailLog.findMany({
      where: orderId ? { orderId } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return NextResponse.json({ logs });
  } catch (error) {
    console.error('[Admin EmailLogs GET] Error:', error);
    return NextResponse.json({ error: 'Failed to load email logs' }, { status: 500 });
  }
}

/**
 * Explicit, audited admin override to resend the customer status email for an order.
 */
export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const orderId = String(body?.orderId || '').trim();
    if (!orderId) {
      return NextResponse.json({ error: 'orderId is required' }, { status: 400 });
    }

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const result = await updateOrderStatus(order.id, order.status, {
      actor: 'admin_manual_resend',
      reason: body?.reason ? String(body.reason).slice(0, 300) : undefined,
      trackingCarrier: body?.trackingCarrier ? String(body.trackingCarrier).slice(0, 80) : undefined,
      trackingNumber: body?.trackingNumber ? String(body.trackingNumber).slice(0, 120) : undefined,
      trackingUrl: body?.trackingUrl ? String(body.trackingUrl).slice(0, 300) : undefined,
      forceResend: true,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ success: true, status: result.status });
  } catch (error) {
    console.error('[Admin EmailLogs POST] Error:', error);
    return NextResponse.json({ error: 'Failed to resend email' }, { status: 500 });
  }
}
