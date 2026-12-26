import { NextResponse } from 'next/server';
import { updateOrderStatus } from '@/lib/order-status';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    // Route through the single order-status choke point:
    // enforces valid state transition, logs OrderStatusHistory, and emails CUSTOMER ONLY.
    const result = await updateOrderStatus(id, 'PROCESSING', {
      actor: 'customer_payment_submitted',
      reason: 'Customer confirmed payment submission',
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      success: true,
      status: result.status,
      alreadySubmitted: 'unchanged' in result ? Boolean(result.unchanged) : false,
    });
  } catch (error) {
    console.error('[MarkPaid] Error:', error);
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
