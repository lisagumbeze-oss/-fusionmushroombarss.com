import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdminPermission } from '@/lib/admin-auth';
import {
  FROM_ORDERS,
  ORDER_EMAIL,
  renderEmail,
  sendEmail,
  sendIdempotentEmail,
  siteUrl,
} from '@/lib/email';
import {
  getCanonicalStatusEmailKey,
  updateOrderStatus,
} from '@/lib/order-status';
import {
  AttachmentMetadata,
  InfoRequestFields,
  PaymentFields,
  TrackingFields,
  buildCustomerOrderUrl,
  checkRateLimits,
  computeHtmlHash,
  deleteTempAttachments,
  evaluateOrderUpdateRules,
  loadTempAttachmentsForSend,
} from '@/lib/order-updates';
import { AdminOrderUpdateEmail } from '@/emails/admin-order-update-email';

export const dynamic = 'force-dynamic';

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
    const body = await request.json();
    const previewId = String(body?.previewId || '').trim();
    const sendTest = Boolean(body?.sendTest);
    const confirmPaymentDetailsChecked = Boolean(body?.confirmPaymentDetailsChecked);
    const overrideWarnings = Boolean(body?.overrideWarnings);

    if (!previewId) {
      return NextResponse.json(
        { error: 'A valid previewId is required. You must preview before sending.' },
        { status: 400 }
      );
    }

    const preview = await (prisma as any).orderUpdatePreview.findUnique({
      where: { id: previewId },
    });

    if (!preview || preview.orderId !== orderId) {
      return NextResponse.json({ error: 'Preview not found for this order.' }, { status: 404 });
    }

    if (new Date(preview.expiresAt).getTime() < Date.now()) {
      return NextResponse.json(
        { error: 'Preview has expired. Please preview again before sending.' },
        { status: 409 }
      );
    }

    if (!sendTest && preview.consumedAt) {
      const existingUpdate = await (prisma as any).orderUpdate.findUnique({
        where: { updateKey: preview.updateKey },
      });
      return NextResponse.json({
        success: true,
        duplicate: true,
        update: existingUpdate,
      });
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, paymentMethod: true },
    });

    if (!order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const storedPayload = JSON.parse(preview.payloadJson);
    const attachments: AttachmentMetadata[] = JSON.parse(preview.attachmentsJson || '[]');
    const effectiveRecipient: string = storedPayload.effectiveRecipient || order.customerEmail;

    // Preview-to-send integrity: re-render from stored payload & authoritative DB order data
    const orderDate = new Date(order.createdAt).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    const reRenderedHtml = await renderEmail(
      AdminOrderUpdateEmail({
        type: storedPayload.type,
        subtype: storedPayload.subtype,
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
        fields: storedPayload.fields,
        note: storedPayload.note,
        attachments,
        viewOrderUrl: buildCustomerOrderUrl(order.id, order.customerEmail),
        contactUrl: siteUrl('/contact'),
      })
    );

    const reRenderedHash = computeHtmlHash(reRenderedHtml);
    if (reRenderedHash !== preview.renderedHtmlHash) {
      return NextResponse.json(
        {
          error:
            'Order data or email content changed since preview. Please generate a fresh preview before sending.',
        },
        { status: 409 }
      );
    }

    // -----------------------------------------------------------------------
    // MODE A: SEND TEST TO ADMIN ONLY
    // -----------------------------------------------------------------------
    if (sendTest) {
      const testHtml = await renderEmail(
        AdminOrderUpdateEmail({
          type: storedPayload.type,
          subtype: storedPayload.subtype,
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
          fields: storedPayload.fields,
          note: storedPayload.note,
          attachments,
          viewOrderUrl: buildCustomerOrderUrl(order.id, order.customerEmail),
          contactUrl: siteUrl('/contact'),
          isTest: true,
        })
      );

      const testSubject = `[TEST] ${storedPayload.subject}`;
      const testUpdateKey = `test:${preview.updateKey}:${Date.now()}`;

      let loadedAttachments: Awaited<ReturnType<typeof loadTempAttachmentsForSend>> = [];
      if (attachments.length > 0) {
        loadedAttachments = await loadTempAttachmentsForSend(attachments);
      }

      let testStatus = 'SENT';
      let resendId: string | null = null;
      let lastError: string | null = null;

      try {
        const res = await sendEmail({
          from: FROM_ORDERS,
          to: auth.admin.email,
          replyTo: ORDER_EMAIL,
          subject: testSubject,
          html: testHtml,
          attachments: loadedAttachments.map((a) => ({
            filename: a.filename,
            content: a.content,
            contentType: a.contentType,
          })),
          idempotencyKey: testUpdateKey,
        });
        if ('skipped' in res && res.skipped) {
          testStatus = 'SKIPPED';
        } else if ('id' in res) {
          resendId = res.id || null;
        }
      } catch (err: any) {
        testStatus = 'FAILED';
        lastError = String(err?.message || err).slice(0, 500);
      }

      const testLog = await (prisma as any).orderUpdate.create({
        data: {
          updateKey: testUpdateKey,
          orderId: order.id,
          adminUserId: auth.admin.userId,
          type: storedPayload.type,
          subtype: storedPayload.subtype,
          structuredFields: JSON.stringify(storedPayload.fields || {}),
          note: storedPayload.note || null,
          subject: testSubject,
          recipient: auth.admin.email,
          attachments: JSON.stringify(attachments),
          copyToAdmin: false,
          isTest: true,
          renderedHtmlHash: computeHtmlHash(testHtml),
          renderedHtml: testHtml,
          status: testStatus,
          resendEmailId: resendId,
          lastError,
        },
      });

      return NextResponse.json({
        success: testStatus !== 'FAILED',
        isTest: true,
        sentTo: auth.admin.email,
        status: testStatus,
        error: lastError,
        update: testLog,
      });
    }

    // -----------------------------------------------------------------------
    // MODE B: REAL SEND TO CUSTOMER
    // -----------------------------------------------------------------------

    // 1. Idempotency check on updateKey (prevents double clicks, refreshes, retries)
    const existingByKey = await (prisma as any).orderUpdate.findUnique({
      where: { updateKey: preview.updateKey },
    });
    if (existingByKey) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        update: existingByKey,
      });
    }

    // 2. Rate limits
    const rateCheck = await checkRateLimits(order.id, auth.admin.userId);
    if (!rateCheck.ok) {
      return NextResponse.json({ error: rateCheck.error }, { status: 429 });
    }

    // 3. Re-evaluate blocks & warnings
    const rules = await evaluateOrderUpdateRules({
      order,
      payload: storedPayload,
      effectiveRecipient,
      recipientWasOverridden: Boolean(storedPayload.recipientWasOverridden),
    });

    if (rules.blocks.length > 0) {
      return NextResponse.json(
        { error: rules.blocks[0].message, blocks: rules.blocks },
        { status: 400 }
      );
    }

    if (rules.warnings.length > 0 && !overrideWarnings) {
      return NextResponse.json(
        {
          error: 'Please acknowledge the warnings before sending.',
          warnings: rules.warnings,
        },
        { status: 400 }
      );
    }

    if (storedPayload.type === 'payment' && !confirmPaymentDetailsChecked) {
      return NextResponse.json(
        {
          error:
            'You must confirm "I have checked the account details are correct" before sending a payment email.',
        },
        { status: 400 }
      );
    }

    // 4. Optional linked status change (BEFORE send; suppresses automatic status email)
    let canonicalStatusKey: string | null = null;
    if (storedPayload.linkedStatusChange) {
      const tf = storedPayload.type === 'tracking' ? (storedPayload.fields as TrackingFields) : null;
      const statusResult = await updateOrderStatus(order.id, storedPayload.linkedStatusChange, {
        actor: auth.admin.userId,
        reason: storedPayload.note || `Linked to admin ${storedPayload.type} update`,
        trackingCarrier: tf?.carrier === 'other' ? tf.customCarrierName : tf?.carrier,
        trackingNumber: tf?.trackingNumber,
        trackingUrl: tf?.trackingUrl,
        emailMode: 'linked-update',
        linkedUpdateId: preview.updateKey,
      });

      if (!statusResult.ok) {
        return NextResponse.json(
          { error: statusResult.error },
          { status: statusResult.status }
        );
      }

      canonicalStatusKey = getCanonicalStatusEmailKey(
        order.id,
        storedPayload.linkedStatusChange
      );
    }

    // 5. Write structured data back to the order (shipments, payment details, awaiting note)
    if (storedPayload.type === 'tracking') {
      const tf = storedPayload.fields as TrackingFields;
      const shippedItems = order.items.filter((i) =>
        !tf.includedItemIds?.length || tf.includedItemIds.includes(i.id)
      );
      await (prisma as any).orderShipment.create({
        data: {
          orderId: order.id,
          carrier: tf.carrier === 'other' ? tf.customCarrierName || 'Other' : tf.carrier || 'USPS',
          trackingNumber: tf.trackingNumber || null,
          trackingUrl: tf.trackingUrl || null,
          shippedAt: tf.shippedDate || new Date().toISOString().slice(0, 10),
          estimatedDelivery: tf.newEstimatedDelivery || tf.estimatedDelivery || null,
          itemsJson: JSON.stringify(
            shippedItems.map((i) => ({
              id: i.id,
              productName: i.productName,
              quantity: i.quantity,
            }))
          ),
          pickupLocation: tf.pickupLocation || null,
          pickupHours: tf.pickupHours || null,
          delayReason: tf.delayReason || null,
        },
      });
    } else if (storedPayload.type === 'payment') {
      const pf = storedPayload.fields as PaymentFields;
      await prisma.order.update({
        where: { id: order.id },
        data: {
          paymentReference: pf.paymentReference || `#${order.id.slice(-6).toUpperCase()}`,
          paymentDueDate: pf.dueDate || null,
          paymentInstructionsSent: JSON.stringify({
            method: pf.paymentMethodLabel,
            bankName: pf.bankName,
            accountName: pf.accountName,
            accountNumber: pf.accountNumber,
            sentAt: new Date().toISOString(),
          }),
        },
      });
    } else if (storedPayload.type === 'request') {
      const rf = storedPayload.fields as InfoRequestFields;
      if (rf.saveAwaitingNote) {
        await prisma.order.update({
          where: { id: order.id },
          data: {
            awaitingCustomerNote: `Awaiting customer confirmation (${rf.neededType || 'details'}): ${
              (rf.questionText || '').slice(0, 200)
            }`,
          },
        });
      }
    }

    // 6. Load attachments (verifying magic bytes & total size)
    let loadedAttachments: Awaited<ReturnType<typeof loadTempAttachmentsForSend>> = [];
    if (attachments.length > 0) {
      loadedAttachments = await loadTempAttachmentsForSend(attachments);
    }

    // 7. Create immutable OrderUpdate record
    const updateRow = await (prisma as any).orderUpdate.create({
      data: {
        updateKey: preview.updateKey,
        orderId: order.id,
        adminUserId: auth.admin.userId,
        type: storedPayload.type,
        subtype: storedPayload.subtype,
        structuredFields: JSON.stringify(storedPayload.fields || {}),
        note: storedPayload.note || null,
        subject: storedPayload.subject,
        recipient: effectiveRecipient,
        recipientChangedReason: storedPayload.recipientChangedReason || null,
        locale: 'en',
        attachments: JSON.stringify(attachments),
        linkedStatusChange: storedPayload.linkedStatusChange || null,
        copyToAdmin: Boolean(storedPayload.copyToAdmin),
        isTest: false,
        renderedHtmlHash: reRenderedHash,
        renderedHtml: reRenderedHtml,
        status: 'QUEUED',
      },
    });

    // 8. Send customer email via shared idempotent mail module
    //    If linked to a status change, write under the canonical status key so automatic
    //    webhooks/retries can never send a duplicate status email.
    const emailIdempotencyKey =
      canonicalStatusKey || `manual_update:${preview.updateKey}:customer`;

    const sendRes = await sendIdempotentEmail({
      idempotencyKey: emailIdempotencyKey,
      orderId: order.id,
      eventType: storedPayload.linkedStatusChange
        ? storedPayload.linkedStatusChange.toLowerCase()
        : `manual_${storedPayload.type}`,
      recipientRole: 'customer',
      to: effectiveRecipient,
      from: FROM_ORDERS,
      replyTo: ORDER_EMAIL,
      template: `admin_order_update_${storedPayload.type}`,
      subject: storedPayload.subject,
      html: reRenderedHtml,
      text: preview.renderedText,
      attachments: loadedAttachments.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType,
      })),
    });

    let finalStatus = 'SENT';
    let resendEmailId: string | null = null;
    let lastError: string | null = null;

    if ('failed' in sendRes && sendRes.failed) {
      finalStatus = 'FAILED';
      lastError = String(sendRes.error || 'Email send failed').slice(0, 500);
    } else if ('skipped' in sendRes && sendRes.skipped) {
      finalStatus = 'SKIPPED';
    } else if ('resendId' in sendRes) {
      resendEmailId = sendRes.resendId || null;
    }

    const updatedRecord = await (prisma as any).orderUpdate.update({
      where: { id: updateRow.id },
      data: {
        status: finalStatus,
        resendEmailId,
        lastError,
      },
    });

    // Mark preview consumed
    await (prisma as any).orderUpdatePreview.update({
      where: { id: preview.id },
      data: { consumedAt: new Date() },
    });

    // 9. Optional separate "[Copy]" email to logged-in admin (never CC/BCC on customer email)
    if (storedPayload.copyToAdmin && finalStatus !== 'FAILED') {
      try {
        const copyHtml = await renderEmail(
          AdminOrderUpdateEmail({
            type: storedPayload.type,
            subtype: storedPayload.subtype,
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
            fields: storedPayload.fields,
            note: storedPayload.note,
            attachments,
            viewOrderUrl: buildCustomerOrderUrl(order.id, order.customerEmail),
            contactUrl: siteUrl('/contact'),
            isAdminCopy: true,
          })
        );

        await sendIdempotentEmail({
          idempotencyKey: `manual_update:${preview.updateKey}:admin_copy`,
          orderId: order.id,
          eventType: `manual_${storedPayload.type}_copy`,
          recipientRole: 'admin',
          to: auth.admin.email,
          from: FROM_ORDERS,
          replyTo: ORDER_EMAIL,
          template: `admin_order_update_${storedPayload.type}_copy`,
          subject: `[Copy] ${storedPayload.subject}`,
          html: copyHtml,
        });
      } catch (copyErr) {
        console.error('[Admin OrderUpdates Copy] Failed to send admin copy:', copyErr);
      }
    }

    // 10. Clean up temp attachment files if send succeeded (keep on failure so retry can use them)
    if (finalStatus !== 'FAILED' && attachments.length > 0) {
      await deleteTempAttachments(attachments);
    }

    return NextResponse.json({
      success: finalStatus !== 'FAILED',
      status: finalStatus,
      error: lastError,
      linkedStatusChange: storedPayload.linkedStatusChange || null,
      update: updatedRecord,
    });
  } catch (error: any) {
    console.error('[Admin OrderUpdates Send] Error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to send order update' },
      { status: 500 }
    );
  }
}
