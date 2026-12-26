import { NextResponse } from 'next/server';
import {
  FROM_ORDERS,
  FROM_SYSTEM,
  ORDER_EMAIL,
  escapeHtml,
  getAdminEmail,
  getResend,
  isDummyResendKey,
  siteUrl,
} from '@/lib/email';
import { WHOLESALE_CONFIG, formatUsd } from '@/lib/wholesale';
import { generateProformaPdf } from '@/lib/wholesale-pdf';
import {
  checkRateLimit,
  getClientIp,
  saveWholesaleInvoice,
  validateAndPriceSelection,
} from '@/lib/wholesale-server';

export const dynamic = 'force-dynamic';

const NOINDEX_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Honeypot spam trap
    if (body?.website) {
      return NextResponse.json({ success: true }, { headers: NOINDEX_HEADERS });
    }

    const rawEmail = String(body?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(rawEmail) || /[\r\n]/.test(rawEmail)) {
      return NextResponse.json(
        { error: 'Please enter a valid email address.' },
        { status: 400, headers: NOINDEX_HEADERS }
      );
    }

    const ip = getClientIp(request);
    const hourMs = 60 * 60 * 1000;
    if (
      !checkRateLimit(`invoice-email-ip:${ip}`, 3, hourMs) ||
      !checkRateLimit(`invoice-email-addr:${rawEmail}`, 3, hourMs)
    ) {
      return NextResponse.json(
        { error: 'Email rate limit reached (max 3 invoices per hour). Please try again later.' },
        { status: 429, headers: NOINDEX_HEADERS }
      );
    }

    const validation = await validateAndPriceSelection(body?.items, { enforceMoq: true });
    if ('error' in validation) {
      return NextResponse.json(
        { error: validation.error },
        { status: validation.status, headers: NOINDEX_HEADERS }
      );
    }

    const buyer = {
      name: String(body?.name || '').trim().slice(0, 120),
      company: String(body?.company || '').trim().slice(0, 120),
      email: rawEmail,
      phone: String(body?.phone || '').trim().slice(0, 40),
      notes: String(body?.notes || '').trim().slice(0, 500),
    };
    const notifyStore = Boolean(body?.notifyStore);

    const { record, issueDate, validUntil } = await saveWholesaleInvoice({
      summary: validation.summary,
      buyer,
      notifyStore,
      status: 'EMAILED',
    });

    const dateStr = issueDate.toISOString().slice(0, 10);
    const validStr = validUntil.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const resumeUrl = siteUrl(`/wholesale?invoice=${record.token}`);

    const pdfBytes = await generateProformaPdf({
      invoiceNumber: record.invoiceNumber,
      issueDate,
      validUntil,
      summary: validation.summary,
      buyer,
      resumeUrl,
    });

    const filename = `Invoice-FusionMushroomBars-${record.invoiceNumber}-${dateStr}.pdf`;

    const rowsHtml = validation.summary.lines
      .map(
        (l) => `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e2;color:#111315;font-size:13px;">
            <strong>${escapeHtml(l.name)}</strong><br/>
            <span style="color:#5c6370;font-size:11px;">SKU: ${escapeHtml(l.slug)}${l.weight ? ` · ${escapeHtml(l.weight)}` : ''}</span>
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e2;text-align:center;font-size:13px;">${l.quantity}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e2;text-align:right;font-size:13px;">${formatUsd(l.unitPrice)}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e5e2;text-align:right;font-weight:600;font-size:13px;">${formatUsd(l.lineTotal)}</td>
        </tr>`
      )
      .join('');

    const htmlBody = `
      <div style="font-family:'Plus Jakarta Sans',Arial,sans-serif;max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e2;border-radius:12px;overflow:hidden;">
        <div style="background:#111315;color:#ffffff;padding:28px 24px;">
          <p style="margin:0 0 6px;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#b68445;">PROFORMA INVOICE</p>
          <h1 style="margin:0;font-size:24px;font-weight:600;">${escapeHtml(record.invoiceNumber)}</h1>
          <p style="margin:8px 0 0;font-size:13px;color:rgba(255,255,255,0.75);">Valid until ${escapeHtml(validStr)} · ${validation.summary.totalUnits} units (${escapeHtml(validation.summary.appliedTier.name)})</p>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 16px;font-size:14px;color:#4b515c;">
            ${buyer.name ? `Hi ${escapeHtml(buyer.name)},` : 'Hello,'} your wholesale proforma invoice from ${escapeHtml(WHOLESALE_CONFIG.seller.brandName)} is attached as a PDF.
          </p>
          <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
            <thead>
              <tr style="background:#f7f7f5;text-align:left;font-size:11px;text-transform:uppercase;color:#5c6370;">
                <th style="padding:8px;">Product</th>
                <th style="padding:8px;text-align:center;">Qty</th>
                <th style="padding:8px;text-align:right;">Unit</th>
                <th style="padding:8px;text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div style="background:#f7f7f5;padding:16px;border-radius:8px;margin-bottom:20px;font-size:13px;color:#111315;">
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span>Retail Subtotal:</span><span>${formatUsd(validation.summary.retailSubtotal)}</span></div>
            <div style="display:flex;justify-content:space-between;margin-bottom:6px;color:#9a6b32;"><span>Wholesale Savings:</span><span>-${formatUsd(validation.summary.tierSavings)}</span></div>
            <div style="display:flex;justify-content:space-between;font-weight:700;font-size:15px;border-top:1px solid #e5e5e2;padding-top:8px;margin-top:8px;"><span>Grand Total (USD):</span><span>${formatUsd(validation.summary.grandTotal)}</span></div>
          </div>
          <p style="text-align:center;margin:24px 0;">
            <a href="${escapeHtml(resumeUrl)}" style="display:inline-block;background:#111315;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:600;font-size:13px;">Resume Your Order Online</a>
          </p>
          <p style="font-size:11px;color:#8b929e;margin:16px 0 0;">
            This proforma invoice is a quote and order summary, not a payment receipt. Stock and shipping are confirmed at checkout.
          </p>
        </div>
      </div>
    `;

    const resend = getResend();
    if (resend && !isDummyResendKey(process.env.RESEND_API_KEY)) {
      const { error } = await resend.emails.send({
        from: FROM_ORDERS,
        to: rawEmail,
        replyTo: ORDER_EMAIL,
        subject: `Your proforma invoice ${record.invoiceNumber} from ${WHOLESALE_CONFIG.seller.brandName}`,
        html: htmlBody,
        attachments: [
          {
            filename,
            content: Buffer.from(pdfBytes),
          },
        ],
      });
      if (error) {
        console.error('[Wholesale Invoice Email] Resend error:', error);
        return NextResponse.json(
          { error: 'Unable to send invoice email right now. Please download the PDF instead.' },
          { status: 502, headers: NOINDEX_HEADERS }
        );
      }

      if (notifyStore) {
        await resend.emails.send({
          from: FROM_SYSTEM,
          to: getAdminEmail(),
          replyTo: rawEmail,
          subject: `Wholesale Invoice Lead: ${record.invoiceNumber} (${formatUsd(validation.summary.grandTotal)})`,
          html: `<p>A buyer requested follow-up on wholesale proforma <strong>${escapeHtml(record.invoiceNumber)}</strong>.</p>
                 <p><strong>Email:</strong> ${escapeHtml(rawEmail)}<br/>
                 <strong>Name:</strong> ${escapeHtml(buyer.name || 'N/A')}<br/>
                 <strong>Units:</strong> ${validation.summary.totalUnits}<br/>
                 <strong>Total:</strong> ${formatUsd(validation.summary.grandTotal)}<br/>
                 <strong>Notes:</strong> ${escapeHtml(buyer.notes || 'None')}</p>`,
          attachments: [{ filename, content: Buffer.from(pdfBytes) }],
        });
      }
    }

    return NextResponse.json(
      {
        success: true,
        invoiceNumber: record.invoiceNumber,
        sentTo: rawEmail,
      },
      { headers: NOINDEX_HEADERS }
    );
  } catch (error) {
    console.error('[Wholesale Invoice Email] Error:', error);
    return NextResponse.json(
      { error: 'Failed to email proforma invoice. Please try again.' },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}
