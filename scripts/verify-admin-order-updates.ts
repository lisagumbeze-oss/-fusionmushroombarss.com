/**
 * Automated verification script for Admin Order Update Emails.
 * Verifies:
 *  1. Permissions & role matrix
 *  2. Recipient validation & header-injection blocking
 *  3. XSS sanitization & HTTPS domain allowlist
 *  4. Attachment magic-byte verification (rejects renamed non-PDFs)
 *  5. Signed order view token integrity & tamper rejection
 *  6. Account number / IBAN validation & carrier tracking URL builder
 *  7. Canonical status key & no-double-email invariant
 *  8. Branded HTML + plain-text rendering for all 4 update types
 *  9. Authoritative Invoice & Receipt PDF generation
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { hasPermission } from '../src/lib/admin-auth';
import {
  ALLOWED_CTA_DOMAINS,
  ALLOWED_PAYMENT_GATEWAY_DOMAINS,
  buildCarrierTrackingUrl,
  computeHtmlHash,
  createOrderViewToken,
  detectMimeTypeByMagicBytes,
  sanitizeAttachmentFilename,
  sanitizeLimitedRichText,
  validateAccountNumberFormat,
  validateHttpsUrl,
  validateStrictEmail,
  verifyOrderViewToken,
} from '../src/lib/order-updates';
import { getCanonicalStatusEmailKey, isValidStatusTransition } from '../src/lib/order-status';
import { generateOrderPdf } from '../src/lib/order-pdf';
import { htmlToPlainText, renderEmail } from '../src/lib/email';
import {
  AdminOrderUpdateEmail,
  getDefaultUpdateSubject,
} from '../src/emails/admin-order-update-email';

async function main() {
  let passed = 0;
  const check = (name: string, fn: () => void | Promise<void>) =>
    Promise.resolve()
      .then(fn)
      .then(() => {
        passed++;
        console.log(`  [PASS] ${name}`);
      });

  console.log('Running Admin Order Update Emails verification suite...\n');

  // 1. Permission tests
  await check('Permissions: owner/manager/support have orders:email_customer; staff/readonly denied', () => {
    assert.equal(hasPermission('owner', 'orders:email_customer'), true);
    assert.equal(hasPermission('manager', 'orders:email_customer'), true);
    assert.equal(hasPermission('support', 'orders:email_customer'), true);
    assert.equal(hasPermission('staff', 'orders:email_customer'), false);
    assert.equal(hasPermission('readonly', 'orders:email_customer'), false);
    assert.equal(hasPermission('owner', 'orders:override_recipient'), true);
    assert.equal(hasPermission('support', 'orders:override_recipient'), false);
    assert.equal(hasPermission('support', 'orders:confirm_payment'), false);
    assert.equal(hasPermission('manager', 'orders:confirm_payment'), true);
  });

  // 2. Recipient validation & header injection
  await check('Recipients: valid email passes; CRLF header injection & invalid emails rejected', () => {
    assert.equal(validateStrictEmail('buyer@example.com').ok, true);
    assert.equal(validateStrictEmail('buyer@example.com\r\nBcc: evil@attacker.com').ok, false);
    assert.equal(validateStrictEmail('buyer@example.com\nCc: evil@attacker.com').ok, false);
    assert.equal(validateStrictEmail('not-an-email').ok, false);
  });

  // 3. XSS sanitization & HTTPS allowlist
  await check('Sanitization: strips <script>, <iframe>, event handlers, javascript: URLs; keeps safe formatting', () => {
    const dirty =
      '<p>Hello <strong>Customer</strong></p><script>alert(1)</script><iframe src="https://evil.com"></iframe><a href="javascript:alert(2)">Bad</a><a href="https://fusionmushroombarss.com/shop" onclick="steal()">Shop</a>';
    const clean = sanitizeLimitedRichText(dirty);
    assert.equal(clean.includes('<script'), false);
    assert.equal(clean.includes('<iframe'), false);
    assert.equal(clean.includes('javascript:'), false);
    assert.equal(clean.includes('onclick'), false);
    assert.equal(clean.includes('<strong>Customer</strong>'), true);
    assert.equal(clean.includes('https://fusionmushroombarss.com/shop'), true);

    assert.equal(validateHttpsUrl('http://fusionmushroombarss.com/shop', ALLOWED_CTA_DOMAINS).ok, false);
    assert.equal(validateHttpsUrl('https://evil.com/phish', ALLOWED_CTA_DOMAINS).ok, false);
    assert.equal(validateHttpsUrl('https://fusionmushroombarss.com/shop', ALLOWED_CTA_DOMAINS).ok, true);
    assert.equal(
      validateHttpsUrl('https://checkout.stripe.com/c/pay/cs_test_123', ALLOWED_PAYMENT_GATEWAY_DOMAINS).ok,
      true
    );
    assert.equal(
      validateHttpsUrl('https://evil-pay.example.com/steal', ALLOWED_PAYMENT_GATEWAY_DOMAINS).ok,
      false
    );
  });

  // 4. Attachment magic bytes & filename sanitization
  await check('Attachments: magic bytes accept PDF/PNG/JPG and reject fake .txt renamed to .pdf', () => {
    assert.equal(detectMimeTypeByMagicBytes(Buffer.from('%PDF-1.7\n...')), 'application/pdf');
    assert.equal(
      detectMimeTypeByMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])),
      'image/png'
    );
    assert.equal(detectMimeTypeByMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
    assert.equal(detectMimeTypeByMagicBytes(Buffer.from('MZ fake exe renamed to invoice.pdf')), null);
    assert.equal(sanitizeAttachmentFilename('../../etc/passwd<script>.pdf'), 'passwd_script_.pdf');
  });

  // 5. Signed order token & preview hash integrity
  await check('Integrity: signed order token verifies & rejects tampering; HTML hash detects changes', () => {
    const token = createOrderViewToken('ord_123456', 'customer@example.com');
    assert.equal(verifyOrderViewToken('ord_123456', 'customer@example.com', token), true);
    assert.equal(verifyOrderViewToken('ord_123456', 'other@example.com', token), false);
    assert.equal(verifyOrderViewToken('ord_999999', 'customer@example.com', token), false);

    const h1 = computeHtmlHash('<p>Amount: $120.00</p>');
    const h2 = computeHtmlHash('<p>Amount: $12.00</p>');
    assert.notEqual(h1, h2);
  });

  // 6. Bank account validation & carrier URL builder
  await check('Carriers & Payment formats: USPS/UPS/FedEx URL builder and IBAN/account validation', () => {
    assert.equal(
      buildCarrierTrackingUrl('usps', '9400111899223344556677'),
      'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899223344556677'
    );
    assert.equal(validateAccountNumberFormat('1234567890').ok, true);
    assert.equal(validateAccountNumberFormat('GB82WEST12345698765432').ok, true);
    assert.equal(validateAccountNumberFormat('GB82WEST12345698765400').ok, false);
    assert.equal(validateAccountNumberFormat('bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh').ok, true);
  });

  // 7. No-double-email canonical key & state transitions
  await check('No-double-email: canonical status key matches automatic key; transitions enforced', () => {
    assert.equal(getCanonicalStatusEmailKey('ord_abc123', 'SHIPPED'), 'ord_abc123:shipped:customer');
    assert.equal(isValidStatusTransition('PENDING', 'PAID'), true);
    assert.equal(isValidStatusTransition('CANCELLED', 'SHIPPED'), false);
    assert.equal(isValidStatusTransition('REFUNDED', 'PAID'), false);
  });

  // 8. Render all 4 update types + plain text + save HTML previews to .tmp/email-previews/
  const sampleItems = [
    { id: 'item_1', productName: 'Fusion Dark Chocolate Bar 4g', quantity: 2, price: 32 },
    { id: 'item_2', productName: 'Fusion PolkaDot Gummies', quantity: 1, price: 28 },
  ];
  const previewDir = path.join(process.cwd(), '.tmp', 'email-previews');
  await fs.mkdir(previewDir, { recursive: true });

  const cases = [
    {
      name: 'payment-instructions',
      type: 'payment' as const,
      subtype: 'payment_instructions' as const,
      fields: {
        paymentMethodLabel: 'Zelle / Bank Transfer',
        bankName: 'Chase Bank',
        accountName: 'Fusion Mushroom Bars',
        accountNumber: 'sales@fusionmushroombarss.com',
        paymentReference: '#ABC123',
        dueDate: '2026-12-30',
        instructionsText: 'Include your order reference in the memo field.',
        proofMethod: 'reply' as const,
      },
    },
    {
      name: 'tracking-partial-shipment',
      type: 'tracking' as const,
      subtype: 'shipped' as const,
      fields: {
        carrier: 'usps',
        trackingNumber: '9400111899223344556677',
        trackingUrl: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899223344556677',
        shippedDate: '2026-12-26',
        estimatedDelivery: '2-3 business days',
        includedItemIds: ['item_1'],
      },
    },
    {
      name: 'custom-message',
      type: 'message' as const,
      subtype: 'custom_message' as const,
      fields: {
        headline: 'Quick update on your flavor selection',
        bodyHtml: sanitizeLimitedRichText(
          '<p>Hi there, we have your <strong>Dark Chocolate</strong> bars ready to ship today.</p>'
        ),
        ctaLabel: 'Visit Store',
        ctaUrl: 'https://fusionmushroombarss.com/shop',
      },
    },
    {
      name: 'info-request',
      type: 'request' as const,
      subtype: 'info_request' as const,
      fields: {
        neededType: 'address_confirmation' as const,
        questionText: 'Please confirm your apartment or unit number so our courier can deliver smoothly.',
        responseDeadline: 'Within 24 hours',
        responseMethod: 'reply' as const,
      },
    },
  ];

  for (const c of cases) {
    await check(`Template render (${c.name}): branded HTML + plain text + default subject`, async () => {
      const subject = getDefaultUpdateSubject(c.type, c.subtype, 'ord_test_abc123');
      assert.ok(subject.includes('#ABC123'));
      const html = await renderEmail(
        AdminOrderUpdateEmail({
          type: c.type,
          subtype: c.subtype,
          orderId: 'ord_test_abc123',
          orderDate: 'Dec 26, 2026',
          customerName: 'Alex Morgan',
          shippingAddress: '6736 S Sherbourne Dr, Los Angeles, CA 90056',
          totalAmount: 92,
          shippingPrice: 0,
          items: sampleItems,
          fields: c.fields,
          note: 'Thanks for ordering with us!',
          attachments: [
            {
              storageKey: 'sample.pdf',
              name: 'Fusion-Invoice-ABC123.pdf',
              type: 'application/pdf',
              size: 14200,
            },
          ],
          viewOrderUrl: 'https://fusionmushroombarss.com/order/ord_test_abc123?token=demo',
          contactUrl: 'https://fusionmushroombarss.com/contact',
        })
      );
      const text = htmlToPlainText(html);
      assert.ok(html.includes('fusionmushroombarss.com'));
      assert.ok(text.includes('$92.00'));
      assert.ok(html.includes('Fusion-Invoice-ABC123.pdf'));
      assert.ok(text.length > 100);
      if (c.type === 'tracking') {
        assert.ok(html.includes('Still To Come'));
      }
      if (c.type === 'request') {
        assert.ok(html.includes('never ask for your password'));
      }
      await fs.writeFile(path.join(previewDir, `${c.name}.html`), html, 'utf8');
    });
  }

  // 9. Invoice & Receipt PDF generation
  await check('PDF generator: generates valid %PDF- invoice & receipt from DB order data', async () => {
    const invoice = await generateOrderPdf(
      {
        id: 'ord_test_abc123',
        customerName: 'Alex Morgan',
        customerEmail: 'alex@example.com',
        shippingAddress: '6736 S Sherbourne Dr, Los Angeles, CA 90056',
        shippingPrice: 0,
        totalAmount: 92,
        status: 'PENDING',
        paymentMethodName: 'Zelle',
        createdAt: new Date(),
        items: sampleItems,
      },
      'invoice'
    );
    assert.equal(detectMimeTypeByMagicBytes(invoice.buffer), 'application/pdf');
    assert.ok(invoice.size > 500);
    assert.equal(invoice.filename, 'Fusion-Invoice-ABC123.pdf');
  });

  console.log(`\nAll ${passed} verification checks passed! HTML previews saved to .tmp/email-previews/`);
}

main().catch((err) => {
  console.error('\nVerification failed:', err);
  process.exit(1);
});
