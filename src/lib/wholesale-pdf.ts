import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { WHOLESALE_CONFIG, WholesaleOrderSummary, formatUsd } from './wholesale';

export interface BuyerDetails {
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxId?: string;
  poNumber?: string;
  notes?: string;
}

export interface ProformaPdfInput {
  invoiceNumber: string;
  issueDate: Date;
  validUntil: Date;
  summary: WholesaleOrderSummary;
  buyer?: BuyerDetails;
  resumeUrl: string;
}

function sanitizePdfText(text: string): string {
  // Standard PDF WinAnsi fonts only support Latin-1; normalize smart quotes/dashes safely
  return String(text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitizePdfText(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length <= maxChars) {
      current = (current + ' ' + word).trim();
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateProformaPdf(input: ProformaPdfInput): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Proforma Invoice ${input.invoiceNumber}`);
  pdfDoc.setAuthor(WHOLESALE_CONFIG.seller.legalName);
  pdfDoc.setSubject('Wholesale Proforma Invoice');

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612; // US Letter
  const pageHeight = 792;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  const ink = rgb(17 / 255, 19 / 255, 21 / 255);
  const muted = rgb(92 / 255, 99 / 255, 112 / 255);
  const bronze = rgb(154 / 255, 107 / 255, 50 / 255);
  const border = rgb(225 / 255, 227 / 255, 230 / 255);
  const surface = rgb(247 / 255, 247 / 255, 245 / 255);

  const pages: Array<ReturnType<typeof pdfDoc.addPage>> = [];
  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  pages.push(page);
  let y = pageHeight - margin;

  const formatDate = (d: Date) =>
    d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

  const drawTableHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 22,
      width: contentWidth,
      height: 22,
      color: ink,
    });
    const cols = [
      { text: '#', x: margin + 6 },
      { text: 'PRODUCT & DETAILS', x: margin + 26 },
      { text: 'QTY', x: margin + 286 },
      { text: 'TIER', x: margin + 324 },
      { text: 'UNIT', x: margin + 392 },
      { text: 'SAVINGS', x: margin + 448 },
      { text: 'TOTAL', x: margin + 498 },
    ];
    for (const c of cols) {
      page.drawText(c.text, {
        x: c.x,
        y: y - 15,
        size: 7.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      });
    }
    y -= 28;
  };

  const ensureSpace = (needed: number, redrawHeader = true) => {
    if (y - needed < margin + 40) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      pages.push(page);
      y = pageHeight - margin;
      if (redrawHeader) drawTableHeader();
    }
  };

  // Header Banner
  page.drawText(sanitizePdfText(WHOLESALE_CONFIG.seller.legalName.toUpperCase()), {
    x: margin,
    y: y - 14,
    size: 14,
    font: fontBold,
    color: ink,
  });
  page.drawText('PROFORMA INVOICE', {
    x: pageWidth - margin - 152,
    y: y - 14,
    size: 14,
    font: fontBold,
    color: bronze,
  });

  y -= 28;
  page.drawText(sanitizePdfText(WHOLESALE_CONFIG.seller.address), {
    x: margin,
    y,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  page.drawText(`Invoice #: ${sanitizePdfText(input.invoiceNumber)}`, {
    x: pageWidth - margin - 152,
    y,
    size: 8.5,
    font: fontBold,
    color: ink,
  });

  y -= 13;
  page.drawText(
    sanitizePdfText(`${WHOLESALE_CONFIG.seller.email}  |  ${WHOLESALE_CONFIG.seller.website}`),
    { x: margin, y, size: 8.5, font: fontRegular, color: muted }
  );
  page.drawText(`Issued: ${formatDate(input.issueDate)}`, {
    x: pageWidth - margin - 152,
    y,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });

  y -= 13;
  page.drawText('Not a tax receipt. Valid quote for selected wholesale quantities.', {
    x: margin,
    y,
    size: 8,
    font: fontRegular,
    color: bronze,
  });
  page.drawText(`Valid Until: ${formatDate(input.validUntil)}`, {
    x: pageWidth - margin - 152,
    y,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });

  y -= 16;
  page.drawLine({
    start: { x: margin, y },
    end: { x: pageWidth - margin, y },
    thickness: 1,
    color: border,
  });
  y -= 16;

  // Buyer details box (only if provided)
  const b = input.buyer;
  const buyerLines: string[] = [];
  if (b?.name) buyerLines.push(`Name: ${b.name}`);
  if (b?.company) buyerLines.push(`Company: ${b.company}`);
  if (b?.email) buyerLines.push(`Email: ${b.email}`);
  if (b?.phone) buyerLines.push(`Phone: ${b.phone}`);
  if (b?.address) buyerLines.push(`Delivery Address: ${b.address}`);
  if (b?.taxId) buyerLines.push(`Tax / VAT ID: ${b.taxId}`);
  if (b?.poNumber) buyerLines.push(`PO Number: ${b.poNumber}`);
  if (b?.notes) buyerLines.push(`Notes: ${b.notes}`);

  if (buyerLines.length > 0) {
    const boxHeight = 20 + buyerLines.length * 12;
    page.drawRectangle({
      x: margin,
      y: y - boxHeight,
      width: contentWidth,
      height: boxHeight,
      color: surface,
      borderColor: border,
      borderWidth: 0.75,
    });
    page.drawText('PREPARED FOR', {
      x: margin + 10,
      y: y - 13,
      size: 7.5,
      font: fontBold,
      color: bronze,
    });
    let by = y - 26;
    for (const line of buyerLines) {
      page.drawText(sanitizePdfText(line).slice(0, 95), {
        x: margin + 10,
        y: by,
        size: 8.5,
        font: fontRegular,
        color: ink,
      });
      by -= 12;
    }
    y -= boxHeight + 14;
  }

  // Table header
  drawTableHeader();

  // Line items (selected products ONLY)
  input.summary.lines.forEach((line, idx) => {
    const nameLines = wrapText(line.name, 42);
    const metaParts = [
      `SKU: ${line.slug}`,
      line.category,
      line.weight ? `Size/Wt: ${line.weight}` : null,
      line.dosage ? `Dosage: ${line.dosage}` : null,
      line.stock > 0 ? 'In stock' : 'Backorder',
    ].filter(Boolean);
    const metaLines = wrapText(metaParts.join(' | '), 52);

    const rowHeight = Math.max(26, nameLines.length * 11 + metaLines.length * 9 + 10);
    ensureSpace(rowHeight + 6, true);

    if (idx % 2 === 1) {
      page.drawRectangle({
        x: margin,
        y: y - rowHeight + 6,
        width: contentWidth,
        height: rowHeight,
        color: surface,
      });
    }

    page.drawText(String(idx + 1), {
      x: margin + 6,
      y: y - 6,
      size: 8.5,
      font: fontRegular,
      color: muted,
    });

    let ty = y - 6;
    for (const nl of nameLines) {
      page.drawText(nl, { x: margin + 26, y: ty, size: 8.5, font: fontBold, color: ink });
      ty -= 11;
    }
    for (const ml of metaLines) {
      page.drawText(ml, { x: margin + 26, y: ty, size: 7.2, font: fontRegular, color: muted });
      ty -= 9;
    }

    page.drawText(String(line.quantity), {
      x: margin + 286,
      y: y - 6,
      size: 8.5,
      font: fontBold,
      color: ink,
    });

    const tierText =
      line.discountPercent > 0
        ? `${line.appliedTier.name} (-${line.discountPercent}%)`
        : 'Retail';
    page.drawText(sanitizePdfText(tierText), {
      x: margin + 324,
      y: y - 6,
      size: 7.8,
      font: fontRegular,
      color: bronze,
    });

    page.drawText(formatUsd(line.unitPrice), {
      x: margin + 392,
      y: y - 6,
      size: 8.5,
      font: fontRegular,
      color: ink,
    });

    page.drawText(line.lineSavings > 0 ? `-${formatUsd(line.lineSavings)}` : '$0.00', {
      x: margin + 448,
      y: y - 6,
      size: 8,
      font: fontRegular,
      color: muted,
    });

    page.drawText(formatUsd(line.lineTotal), {
      x: margin + 498,
      y: y - 6,
      size: 8.5,
      font: fontBold,
      color: ink,
    });

    y -= rowHeight;
    page.drawLine({
      start: { x: margin, y: y + 4 },
      end: { x: pageWidth - margin, y: y + 4 },
      thickness: 0.4,
      color: border,
    });
  });

  // Totals block
  ensureSpace(155, false);
  y -= 10;
  const totalsX = pageWidth - margin - 210;

  const drawTotalRow = (label: string, val: string, bold = false, color = ink) => {
    page.drawText(label, {
      x: totalsX,
      y,
      size: bold ? 10 : 8.5,
      font: bold ? fontBold : fontRegular,
      color: bold ? ink : muted,
    });
    page.drawText(val, {
      x: pageWidth - margin - 72,
      y,
      size: bold ? 10.5 : 8.5,
      font: bold ? fontBold : fontRegular,
      color,
    });
    y -= bold ? 18 : 14;
  };

  drawTotalRow('Total Units:', `${input.summary.totalUnits} units`);
  drawTotalRow('Retail Subtotal:', formatUsd(input.summary.retailSubtotal));
  drawTotalRow(
    `Wholesale Savings (${input.summary.appliedTier.name}):`,
    `-${formatUsd(input.summary.tierSavings)}`,
    false,
    bronze
  );
  drawTotalRow('Subtotal After Discount:', formatUsd(input.summary.netSubtotal));
  drawTotalRow(
    'Shipping:',
    input.summary.freeShippingUnlocked
      ? 'FREE'
      : input.summary.estimatedShipping != null
      ? `${formatUsd(input.summary.estimatedShipping)} (Est.)`
      : 'Calculated at checkout'
  );
  drawTotalRow('Taxes:', 'Calculated at checkout');

  page.drawLine({
    start: { x: totalsX, y: y + 6 },
    end: { x: pageWidth - margin, y: y + 6 },
    thickness: 1,
    color: ink,
  });
  y -= 6;
  drawTotalRow(`GRAND TOTAL (${input.summary.currency}):`, formatUsd(input.summary.grandTotal), true, ink);

  // Resume link & Terms
  ensureSpace(90, false);
  y -= 8;
  page.drawRectangle({
    x: margin,
    y: y - 56,
    width: contentWidth,
    height: 56,
    color: surface,
    borderColor: border,
    borderWidth: 0.75,
  });
  page.drawText('RESUME YOUR ORDER ONLINE', {
    x: margin + 10,
    y: y - 14,
    size: 7.5,
    font: fontBold,
    color: bronze,
  });
  page.drawText(sanitizePdfText(input.resumeUrl).slice(0, 96), {
    x: margin + 10,
    y: y - 27,
    size: 8,
    font: fontBold,
    color: ink,
  });
  page.drawText(
    'Terms: Proforma quote only (not a receipt). Valid 7 days. Stock & final shipping confirmed at checkout.',
    { x: margin + 10, y: y - 41, size: 7.3, font: fontRegular, color: muted }
  );
  page.drawText(
    'Accepted payments: Bitcoin, Zelle, CashApp, Apple Cash, Venmo, Chime (orders under $100: Bitcoin only).',
    { x: margin + 10, y: y - 51, size: 7.3, font: fontRegular, color: muted }
  );

  // Page numbers & footer on every page
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawText(
      sanitizePdfText(
        `${WHOLESALE_CONFIG.seller.legalName} | ${WHOLESALE_CONFIG.seller.email} | ${WHOLESALE_CONFIG.seller.website}`
      ),
      { x: margin, y: 20, size: 7.5, font: fontRegular, color: muted }
    );
    p.drawText(`Page ${idx + 1} of ${totalPages}`, {
      x: pageWidth - margin - 52,
      y: 20,
      size: 7.5,
      font: fontRegular,
      color: muted,
    });
  });

  return pdfDoc.save();
}

export function buildProformaCsv(invoiceNumber: string, summary: WholesaleOrderSummary): string {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = [
    'InvoiceNumber',
    'Line',
    'SKU',
    'ProductName',
    'Category',
    'Weight',
    'Dosage',
    'Quantity',
    'RetailUnitPrice',
    'Tier',
    'DiscountPercent',
    'WholesaleUnitPrice',
    'LineSavings',
    'LineTotal',
  ];
  const rows = [header.join(',')];
  summary.lines.forEach((l, i) => {
    rows.push(
      [
        invoiceNumber,
        i + 1,
        l.slug,
        l.name,
        l.category,
        l.weight || '',
        l.dosage || '',
        l.quantity,
        l.retailUnitPrice.toFixed(2),
        l.appliedTier.name,
        l.discountPercent,
        l.unitPrice.toFixed(2),
        l.lineSavings.toFixed(2),
        l.lineTotal.toFixed(2),
      ]
        .map(esc)
        .join(',')
    );
  });
  return rows.join('\n');
}
