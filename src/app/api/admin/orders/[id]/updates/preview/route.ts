import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { hasPermission, requireAdminPermission } from '@/lib/admin-auth';
import { htmlToPlainText, maskEmail, renderEmail, siteUrl } from '@/lib/email';
import { isValidStatusTransition } from '@/lib/order-status';
import {
  ALLOWED_CTA_DOMAINS,
  ALLOWED_PAYMENT_GATEWAY_DOMAINS,
  ATTACHMENT_LIMITS,
  AttachmentMetadata,
  CustomMessageFields,
  InfoRequestFields,
  OrderUpdatePayload,
  OrderUpdateSubtype,
  OrderUpdateType,
  PaymentFields,
  TrackingFields,
  buildCarrierTrackingUrl,
  buildCustomerOrderUrl,
  computeHtmlHash,
  containsHeaderInjection,
  evaluateOrderUpdateRules,
  sanitizeLimitedRichText,
  validateHttpsUrl,
  validateStrictEmail,
} from '@/lib/order-updates';
import {
  AdminOrderUpdateEmail,
  getDefaultUpdateSubject,
} from '@/emails/admin-order-update-email';

export const dynamic = 'force-dynamic';

const VALID_TYPES: OrderUpdateType[] = ['payment', 'tracking', 'message', 'request'];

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

    const body = (await request.json()) as Partial<OrderUpdatePayload>;
    const type = body.type as OrderUpdateType;
    const subtype = (body.subtype || 'custom_message') as OrderUpdateSubtype;
    const updateKey = String(body.updateKey || '').trim();

    if (!VALID_TYPES.includes(type)) {
      return NextResponse.json({ error: 'Invalid update type.' }, { status: 400 });
    }
    if (!updateKey || updateKey.length < 8 || updateKey.length > 120) {
      return NextResponse.json({ error: 'Valid updateKey is required.' }, { status: 400 });
    }

    // Personal note limit: 1,000 chars plain text
    const note = body.note ? String(body.note).slice(0, 1000) : '';
    if (body.note && String(body.note).length > 1000) {
      return NextResponse.json(
        { error: 'Personal note cannot exceed 1,000 characters.' },
        { status: 400 }
      );
    }

    // Subject validation & header-injection check
    const rawSubject = (
      body.subject?.trim() || getDefaultUpdateSubject(type, subtype, order.id)
    ).slice(0, 160);
    if (containsHeaderInjection(rawSubject)) {
      return NextResponse.json(
        { error: 'Subject contains illegal header characters.' },
        { status: 400 }
      );
    }

    // Recipient lock enforcement
    let effectiveRecipient = order.customerEmail;
    let recipientWasOverridden = false;
    let recipientChangedReason: string | undefined;

    if (
      body.recipientOverride &&
      body.recipientOverride.trim().toLowerCase() !== order.customerEmail.trim().toLowerCase()
    ) {
      if (!hasPermission(auth.admin.role, 'orders:override_recipient')) {
        return NextResponse.json(
          { error: 'Forbidden: you do not have permission to change the customer recipient.' },
          { status: 403 }
        );
      }
      const emailCheck = validateStrictEmail(body.recipientOverride);
      if (!emailCheck.ok) {
        return NextResponse.json({ error: emailCheck.error }, { status: 400 });
      }
      const reason = String(body.recipientChangedReason || '').trim();
      if (reason.length < 5) {
        return NextResponse.json(
          { error: 'A reason (at least 5 characters) is required when changing the recipient.' },
          { status: 400 }
        );
      }
      effectiveRecipient = emailCheck.value;
      recipientWasOverridden = true;
      recipientChangedReason = reason.slice(0, 300);
    } else {
      const emailCheck = validateStrictEmail(effectiveRecipient);
      if (!emailCheck.ok) {
        return NextResponse.json({ error: emailCheck.error }, { status: 400 });
      }
      effectiveRecipient = emailCheck.value;
    }

    // Linked status change validation
    let linkedStatusChange: string | null = null;
    if (body.linkedStatusChange) {
      const targetStatus = String(body.linkedStatusChange).trim().toUpperCase();
      if (
        targetStatus === 'PAID' &&
        !hasPermission(auth.admin.role, 'orders:confirm_payment')
      ) {
        return NextResponse.json(
          { error: 'Forbidden: you do not have permission to mark orders as PAID.' },
          { status: 403 }
        );
      }
      if (!isValidStatusTransition(order.status, targetStatus)) {
        return NextResponse.json(
          {
            error: `Invalid linked status transition: ${order.status} -> ${targetStatus}.`,
          },
          { status: 400 }
        );
      }
      linkedStatusChange = targetStatus;
    }

    // Validate & normalize structured fields per update type
    const rawFields = (body.fields || {}) as Record<string, any>;
    let normalizedFields:
      | PaymentFields
      | TrackingFields
      | CustomMessageFields
      | InfoRequestFields;

    if (type === 'payment') {
      const pf: PaymentFields = {
        paymentMethodLabel: String(rawFields.paymentMethodLabel || order.paymentMethod?.name || '').trim().slice(0, 80),
        bankName: String(rawFields.bankName || '').trim().slice(0, 120),
        accountName: String(rawFields.accountName || '').trim().slice(0, 120),
        accountNumber: String(rawFields.accountNumber || '').trim().slice(0, 160),
        ibanOrRouting: String(rawFields.ibanOrRouting || '').trim().slice(0, 80),
        paymentReference: String(rawFields.paymentReference || `#${order.id.slice(-6).toUpperCase()}`).trim().slice(0, 80),
        dueDate: String(rawFields.dueDate || '').trim().slice(0, 60),
        instructionsText: String(rawFields.instructionsText || '').trim().slice(0, 1000),
        proofMethod: rawFields.proofMethod === 'link' ? 'link' : 'reply',
      };

      if (pf.proofMethod === 'link' && rawFields.proofLink) {
        const urlCheck = validateHttpsUrl(rawFields.proofLink, ALLOWED_CTA_DOMAINS);
        if (!urlCheck.ok) {
          return NextResponse.json({ error: `Proof link: ${urlCheck.error}` }, { status: 400 });
        }
        pf.proofLink = urlCheck.url;
      }

      if (subtype === 'payment_link' || rawFields.paymentLinkUrl) {
        const linkCheck = validateHttpsUrl(
          String(rawFields.paymentLinkUrl || ''),
          ALLOWED_PAYMENT_GATEWAY_DOMAINS
        );
        if (!linkCheck.ok) {
          return NextResponse.json(
            { error: `Payment link must be HTTPS on an approved gateway domain: ${linkCheck.error}` },
            { status: 400 }
          );
        }
        pf.paymentLinkUrl = linkCheck.url;
      }
      normalizedFields = pf;
    } else if (type === 'tracking') {
      const carrier = String(rawFields.carrier || 'usps').trim().toLowerCase().slice(0, 40);
      const trackingNumber = String(rawFields.trackingNumber || '').trim().slice(0, 120);
      let trackingUrl = String(rawFields.trackingUrl || '').trim();
      if (!trackingUrl && trackingNumber) {
        trackingUrl = buildCarrierTrackingUrl(carrier, trackingNumber) || '';
      }
      if (trackingUrl) {
        const urlCheck = validateHttpsUrl(trackingUrl);
        if (!urlCheck.ok) {
          return NextResponse.json({ error: `Tracking URL: ${urlCheck.error}` }, { status: 400 });
        }
        trackingUrl = urlCheck.url;
      }

      const validItemIds = new Set(order.items.map((i) => i.id));
      const includedItemIds = Array.isArray(rawFields.includedItemIds)
        ? rawFields.includedItemIds.filter((id: any) => validItemIds.has(String(id)))
        : order.items.map((i) => i.id);

      const tf: TrackingFields = {
        carrier,
        customCarrierName: String(rawFields.customCarrierName || '').trim().slice(0, 80),
        trackingNumber,
        trackingUrl,
        shippedDate: String(rawFields.shippedDate || '').trim().slice(0, 40),
        estimatedDelivery: String(rawFields.estimatedDelivery || '').trim().slice(0, 80),
        includedItemIds,
        pickupLocation: String(rawFields.pickupLocation || '').trim().slice(0, 200),
        pickupHours: String(rawFields.pickupHours || '').trim().slice(0, 120),
        delayReason: String(rawFields.delayReason || '').trim().slice(0, 300),
        newEstimatedDelivery: String(rawFields.newEstimatedDelivery || '').trim().slice(0, 80),
      };
      normalizedFields = tf;
    } else if (type === 'message') {
      const rawBody = String(rawFields.bodyHtml || '').trim();
      if (!rawBody) {
        return NextResponse.json({ error: 'Message body is required.' }, { status: 400 });
      }
      const sanitizedBody = sanitizeLimitedRichText(rawBody);
      const mf: CustomMessageFields = {
        headline: String(rawFields.headline || '').trim().slice(0, 140),
        bodyHtml: sanitizedBody,
        ctaLabel: String(rawFields.ctaLabel || '').trim().slice(0, 60),
      };
      if (rawFields.ctaUrl) {
        const ctaCheck = validateHttpsUrl(String(rawFields.ctaUrl), ALLOWED_CTA_DOMAINS);
        if (!ctaCheck.ok) {
          return NextResponse.json(
            { error: `CTA link must be HTTPS on an allowed store domain: ${ctaCheck.error}` },
            { status: 400 }
          );
        }
        mf.ctaUrl = ctaCheck.url;
      }
      normalizedFields = mf;
    } else {
      const questionText = String(rawFields.questionText || '').trim().slice(0, 1200);
      if (!questionText) {
        return NextResponse.json({ error: 'Question / request text is required.' }, { status: 400 });
      }
      const rf: InfoRequestFields = {
        neededType: rawFields.neededType || 'other',
        questionText,
        responseDeadline: String(rawFields.responseDeadline || '').trim().slice(0, 80),
        responseMethod: rawFields.responseMethod === 'signed_link' ? 'signed_link' : 'reply',
        saveAwaitingNote: Boolean(rawFields.saveAwaitingNote),
      };
      normalizedFields = rf;
    }

    // Attachments validation (metadata check; magic bytes verified on upload & re-verified on send)
    const attachments: AttachmentMetadata[] = Array.isArray(body.attachments)
      ? body.attachments.slice(0, ATTACHMENT_LIMITS.maxFiles).map((a) => ({
          storageKey: String(a.storageKey || ''),
          name: String(a.name || 'attachment').slice(0, 120),
          type: String(a.type || 'application/pdf'),
          size: Number(a.size || 0),
          generatedKind: a.generatedKind,
        }))
      : [];

    const totalAttachmentBytes = attachments.reduce((acc, a) => acc + a.size, 0);
    if (totalAttachmentBytes > ATTACHMENT_LIMITS.maxTotalBytes) {
      return NextResponse.json(
        { error: 'Total attachments exceed the 10 MB limit.' },
        { status: 400 }
      );
    }

    const normalizedPayload: OrderUpdatePayload = {
      updateKey,
      type,
      subtype,
      subject: rawSubject,
      note,
      recipientOverride: recipientWasOverridden ? effectiveRecipient : undefined,
      recipientChangedReason,
      linkedStatusChange,
      copyToAdmin: Boolean(body.copyToAdmin),
      attachments,
      fields: normalizedFields,
    };

    // Business rules, bounce check, duplicate check, bank-detail fraud detection
    const { warnings, blocks, detailsDifferFromUsual } = await evaluateOrderUpdateRules({
      order,
      payload: normalizedPayload,
      effectiveRecipient,
      recipientWasOverridden,
    });

    // Render exact branded HTML & plain-text from authoritative DB order data
    const orderDate = new Date(order.createdAt).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    const renderedHtml = await renderEmail(
      AdminOrderUpdateEmail({
        type,
        subtype,
        orderId: order.id,
        orderDate,
        customerName: order.customerName,
        shippingAddress: order.shippingAddress,
        currency: 'USD',
        totalAmount: order.totalAmount,
        shippingPrice: order.shippingPrice,
        items: order.items.map((i) => ({
          id: i.id,
          productName: i.productName,
          quantity: i.quantity,
          price: i.price,
        })),
        fields: normalizedFields,
        note,
        attachments,
        viewOrderUrl: buildCustomerOrderUrl(order.id, order.customerEmail),
        contactUrl: siteUrl('/contact'),
      })
    );

    const renderedText = htmlToPlainText(renderedHtml);
    const renderedHtmlHash = computeHtmlHash(renderedHtml);

    // Store short-lived preview (15 min) bound to exact payload & hash
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const preview = await (prisma as any).orderUpdatePreview.create({
      data: {
        orderId: order.id,
        updateKey,
        adminUserId: auth.admin.userId,
        type,
        subtype,
        payloadJson: JSON.stringify({
          ...normalizedPayload,
          effectiveRecipient,
          recipientWasOverridden,
          detailsDifferFromUsual,
        }),
        renderedHtml,
        renderedText,
        renderedHtmlHash,
        attachmentsJson: JSON.stringify(attachments),
        expiresAt,
      },
    });

    return NextResponse.json({
      previewId: preview.id,
      renderedHtmlHash,
      expiresAt: preview.expiresAt,
      subject: rawSubject,
      recipient: effectiveRecipient,
      recipientMasked: maskEmail(effectiveRecipient),
      customerName: order.customerName,
      orderShortId: order.id.slice(-6).toUpperCase(),
      html: renderedHtml,
      text: renderedText,
      attachments,
      warnings,
      blocks,
      detailsDifferFromUsual,
      linkedStatusChange,
      copyToAdmin: normalizedPayload.copyToAdmin,
    });
  } catch (error) {
    console.error('[Admin OrderUpdates Preview] Error:', error);
    return NextResponse.json({ error: 'Failed to generate preview' }, { status: 500 });
  }
}
