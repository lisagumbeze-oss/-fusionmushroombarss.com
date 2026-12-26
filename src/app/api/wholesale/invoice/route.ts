import { NextResponse } from 'next/server';
import { siteUrl } from '@/lib/email';
import { buildProformaCsv, generateProformaPdf } from '@/lib/wholesale-pdf';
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

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkRateLimit(`invoice-dl:${ip}`, 20, 60 * 60 * 1000)) {
      return NextResponse.json(
        { error: 'Too many invoice requests. Please try again shortly.' },
        { status: 429, headers: NOINDEX_HEADERS }
      );
    }

    const body = await request.json();
    const format = body?.format === 'csv' ? 'csv' : 'pdf';
    const validation = await validateAndPriceSelection(body?.items, { enforceMoq: true });

    if ('error' in validation) {
      return NextResponse.json(
        { error: validation.error },
        { status: validation.status, headers: NOINDEX_HEADERS }
      );
    }

    const { record, issueDate, validUntil } = await saveWholesaleInvoice({
      summary: validation.summary,
      buyer: body?.buyer,
      status: 'GENERATED',
    });

    const dateStr = issueDate.toISOString().slice(0, 10);
    const resumeUrl = siteUrl(`/wholesale?invoice=${record.token}`);

    if (format === 'csv') {
      const csv = buildProformaCsv(record.invoiceNumber, validation.summary);
      const filename = `Invoice-FusionMushroomBars-${record.invoiceNumber}-${dateStr}.csv`;
      return new Response(csv, {
        status: 200,
        headers: {
          ...NOINDEX_HEADERS,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const pdfBytes = await generateProformaPdf({
      invoiceNumber: record.invoiceNumber,
      issueDate,
      validUntil,
      summary: validation.summary,
      buyer: body?.buyer,
      resumeUrl,
    });

    const filename = `Invoice-FusionMushroomBars-${record.invoiceNumber}-${dateStr}.pdf`;
    return new Response(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        ...NOINDEX_HEADERS,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Invoice-Number': record.invoiceNumber,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[Wholesale Invoice PDF] Error:', error);
    return NextResponse.json(
      { error: 'Failed to generate proforma invoice. Please try again.' },
      { status: 500, headers: NOINDEX_HEADERS }
    );
  }
}
