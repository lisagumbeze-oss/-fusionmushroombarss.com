import { Hr, Link, Section, Text } from '@react-email/components';
import * as React from 'react';
import {
  EmailButton,
  EmailButtonRow,
  EmailCard,
  EmailLabel,
  EmailParagraph,
  EmailValue,
} from './components/EmailBlocks';
import { EmailLayout } from './components/EmailLayout';
import { emailBrandConfig } from './brand.config';
import { emailTheme as t } from './theme';
import type {
  AttachmentMetadata,
  CustomMessageFields,
  InfoRequestFields,
  OrderUpdateSubtype,
  OrderUpdateType,
  PaymentFields,
  TrackingFields,
} from '@/lib/order-updates';

export interface OrderUpdateEmailItem {
  id: string;
  productName: string;
  quantity: number;
  price: number;
}

export interface AdminOrderUpdateEmailProps {
  type: OrderUpdateType;
  subtype: OrderUpdateSubtype;
  orderId: string;
  orderDate: string;
  customerName: string;
  shippingAddress: string;
  currency?: string;
  totalAmount: number;
  shippingPrice: number;
  items: OrderUpdateEmailItem[];
  fields: PaymentFields | TrackingFields | CustomMessageFields | InfoRequestFields;
  note?: string | null;
  attachments?: AttachmentMetadata[];
  viewOrderUrl: string;
  contactUrl: string;
  isTest?: boolean;
  isAdminCopy?: boolean;
}

export function getDefaultUpdateSubject(
  type: OrderUpdateType,
  subtype: OrderUpdateSubtype,
  orderId: string
): string {
  const shortId = orderId.slice(-6).toUpperCase();
  if (type === 'payment') {
    if (subtype === 'payment_received') {
      return `Payment received for your order #${shortId}`;
    }
    if (subtype === 'payment_reminder') {
      return `Payment reminder for your order #${shortId}`;
    }
    return `Payment details for your order #${shortId}`;
  }
  if (type === 'tracking') {
    if (subtype === 'out_for_delivery') {
      return `Your order #${shortId} is out for delivery`;
    }
    if (subtype === 'pickup_ready') {
      return `Your order #${shortId} is ready for pickup`;
    }
    if (subtype === 'delivery_delay') {
      return `Delivery update for your order #${shortId}`;
    }
    if (subtype === 'delivered_with_proof') {
      return `Your order #${shortId} has been delivered`;
    }
    return `Your order #${shortId} has shipped: tracking inside`;
  }
  if (type === 'request') {
    return `Action needed: please confirm your details for order #${shortId}`;
  }
  return `An update on your order #${shortId}`;
}

function getHeaderMeta(
  type: OrderUpdateType,
  subtype: OrderUpdateSubtype,
  fields: any
): { eyebrow: string; title: string } {
  if (type === 'payment') {
    switch (subtype) {
      case 'payment_reminder':
        return { eyebrow: 'Payment Reminder', title: 'Complete Your Order Payment' };
      case 'payment_link':
        return { eyebrow: 'Secure Payment Link', title: 'Complete Payment Online' };
      case 'payment_received':
        return { eyebrow: 'Payment Confirmed', title: 'We Received Your Payment' };
      default:
        return { eyebrow: 'Payment Details', title: 'Payment Instructions' };
    }
  }
  if (type === 'tracking') {
    switch (subtype) {
      case 'out_for_delivery':
        return { eyebrow: 'Out For Delivery', title: 'Arriving Soon' };
      case 'pickup_ready':
        return { eyebrow: 'Ready For Pickup', title: 'Your Order Is Ready' };
      case 'delivery_delay':
        return { eyebrow: 'Delivery Notice', title: 'Updated Delivery Estimate' };
      case 'delivered_with_proof':
        return { eyebrow: 'Delivery Confirmed', title: 'Your Order Was Delivered' };
      default:
        return { eyebrow: 'Order Dispatched', title: 'Your Order Has Shipped' };
    }
  }
  if (type === 'request') {
    return { eyebrow: 'Action Required', title: 'Please Confirm Your Order Details' };
  }
  return {
    eyebrow: 'Order Update',
    title: fields?.headline?.trim() || 'An Update On Your Order',
  };
}

const NEEDED_LABELS: Record<string, string> = {
  address_confirmation: 'Shipping address confirmation',
  phone_number: 'Delivery phone number',
  variant_choice: 'Product / flavor selection',
  document_verification: 'Verification details',
  option_decision: 'Order preference decision',
  other: 'Additional information',
};

export function AdminOrderUpdateEmail({
  type,
  subtype,
  orderId,
  orderDate,
  customerName,
  shippingAddress,
  currency = 'USD',
  totalAmount,
  shippingPrice,
  items,
  fields,
  note,
  attachments = [],
  viewOrderUrl,
  contactUrl,
  isTest = false,
  isAdminCopy = false,
}: AdminOrderUpdateEmailProps) {
  const shortId = orderId.slice(-6).toUpperCase();
  const { eyebrow, title } = getHeaderMeta(type, subtype, fields);

  const paymentFields = type === 'payment' ? (fields as PaymentFields) : null;
  const trackingFields = type === 'tracking' ? (fields as TrackingFields) : null;
  const messageFields = type === 'message' ? (fields as CustomMessageFields) : null;
  const requestFields = type === 'request' ? (fields as InfoRequestFields) : null;

  // Partial shipment split for tracking emails
  const includedIds = trackingFields?.includedItemIds || [];
  const hasPartialSplit =
    type === 'tracking' && includedIds.length > 0 && includedIds.length < items.length;
  const shippedItems = hasPartialSplit
    ? items.filter((i) => includedIds.includes(i.id))
    : items;
  const remainingItems = hasPartialSplit
    ? items.filter((i) => !includedIds.includes(i.id))
    : [];

  return (
    <EmailLayout
      preview={`${title} — Order #${shortId}`}
      eyebrow={isTest ? `TEST PREVIEW · ${eyebrow}` : isAdminCopy ? `ADMIN COPY · ${eyebrow}` : eyebrow}
      title={title}
    >
      {isTest ? (
        <Section
          style={{
            backgroundColor: '#fef3c7',
            border: '1px solid #f59e0b',
            borderRadius: '8px',
            padding: '10px 14px',
            marginBottom: '18px',
          }}
        >
          <Text style={{ color: '#92400e', fontSize: '12px', fontWeight: 700, margin: 0 }}>
            TEST EMAIL — Sent to admin for verification. Not delivered to the customer.
          </Text>
        </Section>
      ) : null}

      <EmailParagraph>Hi {customerName},</EmailParagraph>

      {/* TYPE A: PAYMENT DETAILS */}
      {paymentFields ? (
        <>
          <EmailParagraph>
            {subtype === 'payment_received'
              ? `Thank you — we have confirmed receipt of your payment for order #${shortId}. Our team is preparing your order for discreet dispatch.`
              : subtype === 'payment_reminder'
              ? `This is a friendly reminder regarding the outstanding balance for your order #${shortId}. Please use the verified payment details below so we can proceed with fulfillment.`
              : `Here are the official payment details for your order #${shortId}. Please include your order reference when submitting payment so we can match it quickly.`}
          </EmailParagraph>

          <EmailCard>
            <EmailLabel>
              {subtype === 'payment_received' ? 'Payment Confirmation' : 'Payment Details (Authoritative Order Total)'}
            </EmailLabel>
            <EmailValue>
              {`Amount ${subtype === 'payment_received' ? 'Paid' : 'Due'}: $${totalAmount.toFixed(2)} ${currency}`}
            </EmailValue>
            {paymentFields.paymentMethodLabel ? (
              <EmailValue>Method: {paymentFields.paymentMethodLabel}</EmailValue>
            ) : null}
            {paymentFields.bankName ? (
              <EmailValue>Institution / Network: {paymentFields.bankName}</EmailValue>
            ) : null}
            {paymentFields.accountName ? (
              <EmailValue>Account Name: {paymentFields.accountName}</EmailValue>
            ) : null}
            {paymentFields.accountNumber ? (
              <EmailValue>Account / Wallet / Tag: {paymentFields.accountNumber}</EmailValue>
            ) : null}
            {paymentFields.ibanOrRouting ? (
              <EmailValue>IBAN / Routing / SWIFT: {paymentFields.ibanOrRouting}</EmailValue>
            ) : null}
            <EmailValue>
              Payment Reference: {paymentFields.paymentReference || `#${shortId}`}
            </EmailValue>
            {paymentFields.dueDate ? (
              <EmailValue>Due Date: {paymentFields.dueDate}</EmailValue>
            ) : null}
            {paymentFields.instructionsText ? (
              <Text style={{ color: t.inkMuted, fontSize: '13px', lineHeight: '1.6', margin: '10px 0 0' }}>
                {paymentFields.instructionsText}
              </Text>
            ) : null}
            {paymentFields.paymentLinkUrl ? (
              <EmailButtonRow>
                <EmailButton href={paymentFields.paymentLinkUrl}>
                  Pay ${totalAmount.toFixed(2)} Now
                </EmailButton>
              </EmailButtonRow>
            ) : null}
          </EmailCard>

          {subtype !== 'payment_received' ? (
            <EmailParagraph>
              {paymentFields.proofMethod === 'link' && paymentFields.proofLink ? (
                <>
                  Once paid, please submit your payment confirmation here:{' '}
                  <Link href={paymentFields.proofLink} style={{ color: t.primary, textDecoration: 'underline' }}>
                    Submit Proof of Payment
                  </Link>
                  .
                </>
              ) : (
                'Once paid, simply reply directly to this email with your payment screenshot or transaction reference.'
              )}
            </EmailParagraph>
          ) : null}
        </>
      ) : null}

      {/* TYPE B: TRACKING & DELIVERY */}
      {trackingFields ? (
        <>
          <EmailParagraph>
            {subtype === 'out_for_delivery'
              ? `Your package for order #${shortId} is out for delivery today.`
              : subtype === 'pickup_ready'
              ? `Your order #${shortId} is ready for pickup. See the pickup location and hours below.`
              : subtype === 'delivery_delay'
              ? `We wanted to let you know about a delivery schedule update for your order #${shortId}.`
              : subtype === 'delivered_with_proof'
              ? `Your order #${shortId} has been marked as delivered. If anything arrived damaged or is missing, reply to this email within 24 hours.`
              : `Your order #${shortId} is on its way. Use the tracking details below to follow its progress.`}
          </EmailParagraph>

          <EmailCard>
            <EmailLabel>Shipment & Delivery Details</EmailLabel>
            {trackingFields.carrier ? (
              <EmailValue>
                Carrier:{' '}
                {trackingFields.carrier === 'other'
                  ? trackingFields.customCarrierName || 'Courier'
                  : trackingFields.carrier.toUpperCase()}
              </EmailValue>
            ) : null}
            {trackingFields.trackingNumber ? (
              <EmailValue>Tracking Number: {trackingFields.trackingNumber}</EmailValue>
            ) : null}
            {trackingFields.shippedDate ? (
              <EmailValue>Shipped Date: {trackingFields.shippedDate}</EmailValue>
            ) : null}
            {trackingFields.estimatedDelivery ? (
              <EmailValue>Estimated Delivery: {trackingFields.estimatedDelivery}</EmailValue>
            ) : null}
            {trackingFields.pickupLocation ? (
              <EmailValue>Pickup Location: {trackingFields.pickupLocation}</EmailValue>
            ) : null}
            {trackingFields.pickupHours ? (
              <EmailValue>Pickup Hours: {trackingFields.pickupHours}</EmailValue>
            ) : null}
            {trackingFields.delayReason ? (
              <EmailValue>Delay Reason: {trackingFields.delayReason}</EmailValue>
            ) : null}
            {trackingFields.newEstimatedDelivery ? (
              <EmailValue>Updated Estimate: {trackingFields.newEstimatedDelivery}</EmailValue>
            ) : null}
            <Text style={{ color: t.inkMuted, fontSize: '13px', margin: '8px 0 0' }}>
              Shipping to: {shippingAddress}
            </Text>
            {trackingFields.trackingUrl ? (
              <EmailButtonRow>
                <EmailButton href={trackingFields.trackingUrl}>Track Your Package</EmailButton>
              </EmailButtonRow>
            ) : null}
          </EmailCard>

          {hasPartialSplit ? (
            <EmailCard>
              <EmailLabel>Items Included In This Shipment</EmailLabel>
              {shippedItems.map((item) => (
                <Text key={item.id} style={{ color: t.ink, fontSize: '13.5px', margin: '0 0 4px' }}>
                  • {item.quantity}× {item.productName}
                </Text>
              ))}
              {remainingItems.length > 0 ? (
                <>
                  <Hr style={{ borderColor: t.border, margin: '10px 0' }} />
                  <EmailLabel>Still To Come (Separate Shipment)</EmailLabel>
                  {remainingItems.map((item) => (
                    <Text key={item.id} style={{ color: t.inkMuted, fontSize: '13px', margin: '0 0 4px' }}>
                      • {item.quantity}× {item.productName}
                    </Text>
                  ))}
                </>
              ) : null}
            </EmailCard>
          ) : null}
        </>
      ) : null}

      {/* TYPE C: CUSTOM MESSAGE */}
      {messageFields ? (
        <>
          <div
            style={{
              color: t.ink,
              fontSize: '15px',
              lineHeight: '1.65',
              marginBottom: '16px',
            }}
            dangerouslySetInnerHTML={{ __html: messageFields.bodyHtml || '' }}
          />
          {messageFields.ctaLabel && messageFields.ctaUrl ? (
            <EmailButtonRow>
              <EmailButton href={messageFields.ctaUrl}>{messageFields.ctaLabel}</EmailButton>
            </EmailButtonRow>
          ) : null}
        </>
      ) : null}

      {/* TYPE D: REQUEST FOR INFORMATION OR CONFIRMATION */}
      {requestFields ? (
        <>
          <EmailParagraph>
            Before we continue processing your order #{shortId}, we need a quick confirmation from you.
          </EmailParagraph>
          <EmailCard>
            <EmailLabel>
              Information Requested — {NEEDED_LABELS[requestFields.neededType || 'other'] || 'Order Confirmation'}
            </EmailLabel>
            <Text style={{ color: t.ink, fontSize: '14.5px', lineHeight: '1.6', margin: '6px 0 8px' }}>
              {requestFields.questionText}
            </Text>
            {requestFields.responseDeadline ? (
              <Text style={{ color: emailBrandConfig.colors.primaryDark, fontSize: '13px', fontWeight: 600, margin: '4px 0 0' }}>
                Please respond by: {requestFields.responseDeadline}
              </Text>
            ) : null}
          </EmailCard>
          <EmailParagraph>
            {requestFields.responseMethod === 'signed_link'
              ? 'Use the secure order link below to review your order details, or reply directly to this email with your confirmation.'
              : 'Please reply directly to this email with your confirmation so our fulfillment team can proceed right away.'}
          </EmailParagraph>
          <Section
            style={{
              backgroundColor: '#f7f7f5',
              borderLeft: `3px solid ${t.primary}`,
              padding: '10px 14px',
              marginBottom: '16px',
            }}
          >
            <Text style={{ color: t.inkMuted, fontSize: '12.5px', margin: 0 }}>
              Security reminder: {emailBrandConfig.brandName} will never ask for your password or full payment card number by email.
            </Text>
          </Section>
        </>
      ) : null}

      {/* OPTIONAL PERSONAL NOTE */}
      {note && note.trim() ? (
        <EmailCard>
          <EmailLabel>Personal Note From Our Team</EmailLabel>
          <Text style={{ color: t.ink, fontSize: '14px', lineHeight: '1.6', margin: 0, whiteSpace: 'pre-line' }}>
            {note.trim()}
          </Text>
        </EmailCard>
      ) : null}

      {/* ATTACHMENTS MENTION */}
      {attachments.length > 0 ? (
        <EmailCard>
          <EmailLabel>Attached Documents</EmailLabel>
          {attachments.map((att) => (
            <Text key={att.storageKey} style={{ color: t.ink, fontSize: '13.5px', margin: '0 0 4px' }}>
              • {att.name} ({Math.max(1, Math.round(att.size / 1024))} KB)
            </Text>
          ))}
        </EmailCard>
      ) : null}

      {/* COMPACT LOCKED ORDER SUMMARY */}
      <EmailCard>
        <EmailLabel>
          Order Summary — #{shortId} · {orderDate}
        </EmailLabel>
        {items.map((item) => (
          <Text key={item.id} style={{ color: t.ink, fontSize: '13.5px', margin: '0 0 5px' }}>
            {item.quantity}× {item.productName} — ${(item.price * item.quantity).toFixed(2)}
          </Text>
        ))}
        <Hr style={{ borderColor: t.border, margin: '10px 0' }} />
        {shippingPrice > 0 ? (
          <Text style={{ color: t.inkMuted, fontSize: '13px', margin: '0 0 4px' }}>
            Shipping: ${shippingPrice.toFixed(2)}
          </Text>
        ) : null}
        <Text style={{ color: t.ink, fontSize: '14.5px', fontWeight: 700, margin: 0 }}>
          {`Total: $${totalAmount.toFixed(2)} ${currency}`}
        </Text>
      </EmailCard>

      <EmailButtonRow>
        <EmailButton href={viewOrderUrl}>View Your Order</EmailButton>
        {'  '}
        <EmailButton href={contactUrl} variant="secondary">
          Contact Support
        </EmailButton>
      </EmailButtonRow>
    </EmailLayout>
  );
}
