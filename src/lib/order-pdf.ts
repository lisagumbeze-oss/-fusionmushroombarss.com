import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { emailBrandConfig } from '@/emails/brand.config';

export interface OrderPdfData {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  shippingAddress: string;
  shippingMethod?: string | null;
  shippingPrice: number;
  totalAmount: number;
  status: string;
  paymentMethodName: string;
  paymentReference?: string | null;
  createdAt: Date | string;
  items: Array<{
    productName: string;
    quantity: number;
    price: number;
  }>;
}

/**
 * Generates an authoritative PDF Invoice or Receipt directly from database order figures.
 * Figures are never taken from user input.
 */
export async function generateOrderPdf(
  order: OrderPdfData,
  kind: 'invoice' | 'receipt'
): Promise<{ filename: string; buffer: Buffer; mimeType: string; size: number }> {
  const shortId = order.id.slice(-6).toUpperCase();
  const docTitle = kind === 'receipt' ? 'PAYMENT RECEIPT' : 'ORDER INVOICE';
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]); // US Letter
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const ink = rgb(0.07, 0.08, 0.09);
  const muted = rgb(0.35, 0.38, 0.43);
  const bronze = rgb(0.6, 0.42, 0.2);
  const border = rgb(0.88, 0.88, 0.86);
  const bgLight = rgb(0.97, 0.97, 0.96);

  let y = height - 54;

  // Header
  page.drawText(emailBrandConfig.brandName.toUpperCase(), {
    x: 48,
    y,
    size: 16,
    font: fontBold,
    color: ink,
  });
  page.drawText(docTitle, {
    x: width - 190,
    y,
    size: 14,
    font: fontBold,
    color: bronze,
  });

  y -= 18;
  page.drawText(emailBrandConfig.address, {
    x: 48,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });
  page.drawText(`Order #${shortId}`, {
    x: width - 190,
    y,
    size: 10,
    font: fontBold,
    color: ink,
  });

  y -= 14;
  page.drawText(`${emailBrandConfig.website}  |  ${emailBrandConfig.supportEmail}`, {
    x: 48,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });
  const dateStr = new Date(order.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  page.drawText(`Date: ${dateStr}`, {
    x: width - 190,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  y -= 18;
  page.drawLine({
    start: { x: 48, y },
    end: { x: width - 48, y },
    thickness: 1,
    color: border,
  });

  // Customer & Order Meta Box
  y -= 24;
  page.drawRectangle({
    x: 48,
    y: y - 76,
    width: width - 96,
    height: 86,
    color: bgLight,
    borderColor: border,
    borderWidth: 1,
  });

  page.drawText('BILL / SHIP TO', { x: 62, y: y - 10, size: 8, font: fontBold, color: bronze });
  page.drawText(order.customerName.slice(0, 60), { x: 62, y: y - 26, size: 10, font: fontBold, color: ink });
  page.drawText(order.customerEmail.slice(0, 60), { x: 62, y: y - 40, size: 9, font: fontRegular, color: muted });
  page.drawText(order.shippingAddress.replace(/\r?\n/g, ', ').slice(0, 72), {
    x: 62,
    y: y - 54,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  const rightX = width / 2 + 24;
  page.drawText('PAYMENT & STATUS', { x: rightX, y: y - 10, size: 8, font: fontBold, color: bronze });
  page.drawText(`Method: ${order.paymentMethodName}`, { x: rightX, y: y - 26, size: 9, font: fontRegular, color: ink });
  page.drawText(`Status: ${order.status}`, { x: rightX, y: y - 40, size: 9, font: fontBold, color: ink });
  page.drawText(`Ref: ${order.paymentReference || `#${shortId}`}`, {
    x: rightX,
    y: y - 54,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  // Table header
  y -= 106;
  page.drawText('ITEM', { x: 48, y, size: 8, font: fontBold, color: muted });
  page.drawText('QTY', { x: 370, y, size: 8, font: fontBold, color: muted });
  page.drawText('UNIT', { x: 425, y, size: 8, font: fontBold, color: muted });
  page.drawText('LINE TOTAL', { x: 495, y, size: 8, font: fontBold, color: muted });

  y -= 8;
  page.drawLine({
    start: { x: 48, y },
    end: { x: width - 48, y },
    thickness: 1,
    color: border,
  });

  let subtotal = 0;
  for (const item of order.items) {
    y -= 20;
    if (y < 140) break;
    const lineTotal = item.price * item.quantity;
    subtotal += lineTotal;
    page.drawText(item.productName.slice(0, 52), { x: 48, y, size: 9.5, font: fontRegular, color: ink });
    page.drawText(String(item.quantity), { x: 374, y, size: 9.5, font: fontRegular, color: ink });
    page.drawText(`$${item.price.toFixed(2)}`, { x: 425, y, size: 9.5, font: fontRegular, color: ink });
    page.drawText(`$${lineTotal.toFixed(2)}`, { x: 495, y, size: 9.5, font: fontBold, color: ink });
  }

  y -= 16;
  page.drawLine({
    start: { x: 340, y },
    end: { x: width - 48, y },
    thickness: 1,
    color: border,
  });

  y -= 18;
  page.drawText('Items Subtotal:', { x: 360, y, size: 9.5, font: fontRegular, color: muted });
  page.drawText(`$${subtotal.toFixed(2)}`, { x: 495, y, size: 9.5, font: fontRegular, color: ink });

  y -= 16;
  page.drawText('Shipping:', { x: 360, y, size: 9.5, font: fontRegular, color: muted });
  page.drawText(
    order.shippingPrice > 0 ? `$${order.shippingPrice.toFixed(2)}` : 'Free',
    { x: 495, y, size: 9.5, font: fontRegular, color: ink }
  );

  y -= 20;
  page.drawText(kind === 'receipt' ? 'TOTAL PAID:' : 'TOTAL AMOUNT:', {
    x: 360,
    y,
    size: 11,
    font: fontBold,
    color: ink,
  });
  page.drawText(`$${order.totalAmount.toFixed(2)} USD`, {
    x: 478,
    y,
    size: 11,
    font: fontBold,
    color: bronze,
  });

  // Footer
  page.drawLine({
    start: { x: 48, y: 74 },
    end: { x: width - 48, y: 74 },
    thickness: 0.75,
    color: border,
  });
  page.drawText(
    `Generated automatically from official order records by ${emailBrandConfig.legalName}. Questions? ${emailBrandConfig.supportEmail}`,
    { x: 48, y: 56, size: 8, font: fontRegular, color: muted }
  );

  const bytes = await pdfDoc.save();
  const buffer = Buffer.from(bytes);
  const filename = `Fusion-${kind === 'receipt' ? 'Receipt' : 'Invoice'}-${shortId}.pdf`;
  return { filename, buffer, mimeType: 'application/pdf', size: buffer.length };
}
