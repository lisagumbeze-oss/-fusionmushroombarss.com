import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { calculateWholesaleOrder } from '@/lib/wholesale';

export const dynamic = 'force-dynamic';

const NOINDEX_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;
    if (!token || token.length < 16) {
      return NextResponse.json(
        { error: 'Invalid invoice token.' },
        { status: 400, headers: NOINDEX_HEADERS }
      );
    }

    const invoice = await (prisma as any).wholesaleInvoice.findUnique({
      where: { token },
    });

    if (!invoice) {
      return NextResponse.json(
        { error: 'This proforma invoice link could not be found.' },
        { status: 404, headers: NOINDEX_HEADERS }
      );
    }

    const isExpired = new Date(invoice.validUntil).getTime() < Date.now();
    const savedLines: Array<{ productId: string; quantity: number; unitPrice: number }> =
      JSON.parse(invoice.itemsJson || '[]');

    const productIds = savedLines.map((l) => l.productId);
    const liveProducts = await prisma.product.findMany({
      where: { id: { in: productIds }, isActive: true },
    });
    const liveMap = new Map(liveProducts.map((p) => [p.id, p]));

    const restoredItems: Array<{ productId: string; quantity: number }> = [];
    let stockAdjusted = false;

    for (const line of savedLines) {
      const prod = liveMap.get(line.productId);
      if (!prod || prod.stock <= 0) {
        stockAdjusted = true;
        continue;
      }
      const safeQty = Math.min(line.quantity, prod.stock);
      if (safeQty !== line.quantity) stockAdjusted = true;
      restoredItems.push({ productId: prod.id, quantity: safeQty });
    }

    const liveSummary = calculateWholesaleOrder(
      restoredItems.map((i) => ({ product: liveMap.get(i.productId)!, quantity: i.quantity }))
    );

    const priceChanged = Math.abs(liveSummary.grandTotal - invoice.grandTotal) > 0.01;

    // Never expose buyer PII on resume endpoint
    return NextResponse.json(
      {
        invoiceNumber: invoice.invoiceNumber,
        isExpired,
        priceChanged,
        stockAdjusted,
        items: restoredItems,
      },
      { headers: NOINDEX_HEADERS }
    );
  } catch (error) {
    console.error('[Wholesale Invoice Resume] Error:', error);
    return NextResponse.json(
      { error: 'Failed to restore invoice selection.' },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}
