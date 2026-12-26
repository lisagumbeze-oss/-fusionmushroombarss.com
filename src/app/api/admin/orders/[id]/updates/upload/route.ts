import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminPermission } from '@/lib/admin-auth';
import { generateOrderPdf } from '@/lib/order-pdf';
import { ATTACHMENT_LIMITS, saveTempAttachment } from '@/lib/order-updates';

export const dynamic = 'force-dynamic';

/**
 * Handles:
 * 1) JSON body `{ generate: 'invoice' | 'receipt' }` -> generates authoritative PDF from DB order
 * 2) Multipart form-data with `file` -> validates magic bytes (PDF/PNG/JPG) & 5MB limit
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
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, paymentMethod: true },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    const contentType = request.headers.get('content-type') || '';

    // Mode 1: Generated Invoice or Receipt PDF from DB order data
    if (contentType.includes('application/json')) {
      const body = await request.json();
      const kind = body?.generate === 'receipt' ? 'receipt' : body?.generate === 'invoice' ? 'invoice' : null;
      if (!kind) {
        return NextResponse.json(
          { error: 'Specify generate: "invoice" or "receipt".' },
          { status: 400 }
        );
      }

      const pdf = await generateOrderPdf(
        {
          id: order.id,
          customerName: order.customerName,
          customerEmail: order.customerEmail,
          customerPhone: order.customerPhone,
          shippingAddress: order.shippingAddress,
          shippingMethod: order.shippingMethod,
          shippingPrice: order.shippingPrice,
          totalAmount: order.totalAmount,
          status: order.status,
          paymentMethodName: order.paymentMethod?.name || 'Manual Payment',
          paymentReference: order.paymentReference,
          createdAt: order.createdAt,
          items: order.items.map((i) => ({
            productName: i.productName,
            quantity: i.quantity,
            price: i.price,
          })),
        },
        kind
      );

      const saved = await saveTempAttachment(pdf.buffer, pdf.filename, kind);
      if (!saved.ok) {
        return NextResponse.json({ error: saved.error }, { status: 400 });
      }

      return NextResponse.json({ attachment: saved.meta });
    }

    // Mode 2: Multipart file upload
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || !(file instanceof File)) {
        return NextResponse.json({ error: 'No file provided.' }, { status: 400 });
      }

      if (file.size > ATTACHMENT_LIMITS.maxFileBytes) {
        return NextResponse.json(
          { error: 'File exceeds 5 MB per-file limit.' },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const saved = await saveTempAttachment(buffer, file.name);
      if (!saved.ok) {
        return NextResponse.json({ error: saved.error }, { status: 400 });
      }

      return NextResponse.json({ attachment: saved.meta });
    }

    return NextResponse.json({ error: 'Unsupported Content-Type' }, { status: 415 });
  } catch (error) {
    console.error('[Admin OrderUpdates Upload] Error:', error);
    return NextResponse.json({ error: 'Failed to process attachment' }, { status: 500 });
  }
}
