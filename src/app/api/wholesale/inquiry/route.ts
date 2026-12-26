import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import {
  FROM_CONTACT,
  FROM_ORDERS,
  ORDER_EMAIL,
  escapeHtml,
  getAdminEmail,
  sendEmail,
} from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/wholesale-server';

export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Honeypot
    if (body?.website) {
      return NextResponse.json({ success: true });
    }

    const ip = getClientIp(request);
    if (!checkRateLimit(`wholesale-inquiry:${ip}`, 5, 60 * 60 * 1000)) {
      return NextResponse.json(
        { error: 'Too many inquiries submitted. Please try again later.' },
        { status: 429 }
      );
    }

    const name = String(body?.name || '').trim().slice(0, 120);
    const email = String(body?.email || '').trim().toLowerCase().slice(0, 160);
    const phone = String(body?.phone || '').trim().slice(0, 40);
    const company = String(body?.company || '').trim().slice(0, 120);
    const productInterest = String(body?.productInterest || '').trim().slice(0, 200);
    const estimatedQuantity = String(body?.estimatedQuantity || '').trim().slice(0, 80);
    const message = String(body?.message || '').trim().slice(0, 2000);

    if (!name || !EMAIL_RE.test(email) || !message) {
      return NextResponse.json(
        { error: 'Please fill in your name, a valid email address, and your inquiry message.' },
        { status: 400 }
      );
    }

    const inquiry = await (prisma as any).wholesaleInquiry.create({
      data: {
        name,
        email,
        phone: phone || null,
        company: company || null,
        productInterest: productInterest || null,
        estimatedQuantity: estimatedQuantity || null,
        message,
      },
    });

    try {
      await sendEmail({
        from: FROM_CONTACT,
        to: getAdminEmail(),
        replyTo: email,
        subject: `New Wholesale Inquiry from ${name}${estimatedQuantity ? ` (${estimatedQuantity})` : ''}`,
        html: `
          <h2>New Large-Order Wholesale Inquiry</h2>
          <p><strong>Name:</strong> ${escapeHtml(name)}<br/>
          <strong>Email:</strong> ${escapeHtml(email)}<br/>
          <strong>Phone:</strong> ${escapeHtml(phone || 'Not provided')}<br/>
          <strong>Company:</strong> ${escapeHtml(company || 'Not provided')}<br/>
          <strong>Products:</strong> ${escapeHtml(productInterest || 'Not specified')}<br/>
          <strong>Est. Quantity:</strong> ${escapeHtml(estimatedQuantity || 'Not specified')}</p>
          <p><strong>Message:</strong><br/>${escapeHtml(message).replace(/\n/g, '<br/>')}</p>
        `,
      });

      await sendEmail({
        from: FROM_ORDERS,
        to: email,
        replyTo: ORDER_EMAIL,
        subject: 'We received your wholesale inquiry - Fusion Mushroom Bars',
        html: `
          <p>Hi ${escapeHtml(name)},</p>
          <p>Thank you for reaching out about a large wholesale order. Our wholesale team has received your inquiry and will reply within 24 hours.</p>
          <p>Reference ID: <strong>${escapeHtml(inquiry.id)}</strong></p>
        `,
      });
    } catch (emailErr) {
      console.error('[Wholesale Inquiry] Email notification error:', emailErr);
    }

    return NextResponse.json({ success: true, id: inquiry.id }, { status: 201 });
  } catch (error) {
    console.error('[Wholesale Inquiry] Error:', error);
    return NextResponse.json({ error: 'Failed to submit inquiry.' }, { status: 500 });
  }
}
