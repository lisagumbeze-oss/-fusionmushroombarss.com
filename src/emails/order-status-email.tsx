import { Text } from '@react-email/components';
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
import { emailTheme as t } from './theme';

export type CustomerOrderStatus =
  | 'PAID'
  | 'PROCESSING'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED';

export interface OrderStatusItem {
  productName: string;
  quantity: number;
  price: number;
}

export interface OrderStatusEmailProps {
  status: CustomerOrderStatus;
  customerName: string;
  orderId: string;
  totalAmount: number;
  shippingAddress: string;
  items: OrderStatusItem[];
  reason?: string | null;
  trackingCarrier?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  shopUrl: string;
  contactUrl: string;
}

const STATUS_COPY: Record<
  CustomerOrderStatus,
  { eyebrow: string; title: string; subjectPrefix: string; body: string }
> = {
  PAID: {
    eyebrow: 'Payment Confirmed',
    title: 'Payment Received',
    subjectPrefix: 'Payment confirmed for order',
    body: 'We have verified your payment. This email serves as your payment confirmation while our team prepares your order for discreet dispatch.',
  },
  PROCESSING: {
    eyebrow: 'Order In Preparation',
    title: 'Your Order Is Being Prepared',
    subjectPrefix: 'Your order is being prepared',
    body: 'Our fulfillment team is carefully packing your order in temperature-conscious, discreet packaging. You will receive tracking details as soon as it ships.',
  },
  SHIPPED: {
    eyebrow: 'Order Dispatched',
    title: 'Your Order Has Shipped',
    subjectPrefix: 'Your order has shipped',
    body: 'Your package is on its way. Use the tracking details below to follow delivery progress.',
  },
  DELIVERED: {
    eyebrow: 'Order Delivered',
    title: 'Your Order Was Delivered',
    subjectPrefix: 'Your order was delivered',
    body: 'Your order has been marked as delivered. If anything arrived damaged or you have questions about your products, reply to this email within 24 hours.',
  },
  COMPLETED: {
    eyebrow: 'Order Completed',
    title: 'Your Order Is Complete',
    subjectPrefix: 'Your order is complete',
    body: 'Thank you for ordering from Official Fusion Mushroom Bars. If you need anything else, our support team is always here to help.',
  },
  CANCELLED: {
    eyebrow: 'Order Cancelled',
    title: 'Your Order Was Cancelled',
    subjectPrefix: 'Your order was cancelled',
    body: 'Your order has been cancelled. If a payment was already submitted, our team will follow up regarding your refund.',
  },
  REFUNDED: {
    eyebrow: 'Refund Issued',
    title: 'Your Refund Has Been Processed',
    subjectPrefix: 'Refund issued for order',
    body: 'A full refund has been issued for your order. Please allow standard network or payment provider processing times for funds to appear.',
  },
  PARTIALLY_REFUNDED: {
    eyebrow: 'Partial Refund Issued',
    title: 'Partial Refund Processed',
    subjectPrefix: 'Partial refund issued for order',
    body: 'A partial refund has been processed for your order. Contact support if you have any questions about the adjustment.',
  },
};

export function getStatusEmailSubject(status: CustomerOrderStatus, orderId: string): string {
  const shortId = orderId.slice(-6).toUpperCase();
  const cfg = STATUS_COPY[status];
  return `${cfg.subjectPrefix} #${shortId} — Fusion Mushroom Bars`;
}

export function OrderStatusEmail({
  status,
  customerName,
  orderId,
  totalAmount,
  shippingAddress,
  items,
  reason,
  trackingCarrier,
  trackingNumber,
  trackingUrl,
  shopUrl,
  contactUrl,
}: OrderStatusEmailProps) {
  const shortId = orderId.slice(-6).toUpperCase();
  const cfg = STATUS_COPY[status];

  return (
    <EmailLayout
      preview={`${cfg.subjectPrefix} #${shortId}.`}
      eyebrow={cfg.eyebrow}
      title={cfg.title}
    >
      <EmailParagraph>Hi {customerName},</EmailParagraph>
      <EmailParagraph>{cfg.body}</EmailParagraph>

      {reason ? (
        <EmailCard>
          <EmailLabel>Note</EmailLabel>
          <EmailValue>{reason}</EmailValue>
        </EmailCard>
      ) : null}

      {(trackingNumber || trackingCarrier || trackingUrl) ? (
        <EmailCard>
          <EmailLabel>Tracking Information</EmailLabel>
          {trackingCarrier ? <EmailValue>Carrier: {trackingCarrier}</EmailValue> : null}
          {trackingNumber ? <EmailValue>Tracking #: {trackingNumber}</EmailValue> : null}
          {trackingUrl ? (
            <EmailButton href={trackingUrl}>Track Your Package</EmailButton>
          ) : null}
        </EmailCard>
      ) : null}

      <EmailCard>
        <EmailLabel>Order Summary — #{shortId}</EmailLabel>
        {items.map((item, idx) => (
          <Text
            key={`${item.productName}-${idx}`}
            style={{
              color: t.ink,
              fontSize: '14px',
              margin: '0 0 6px',
            }}
          >
            {item.quantity}× {item.productName} — ${(item.price * item.quantity).toFixed(2)}
          </Text>
        ))}
        <Text
          style={{
            color: t.primary,
            fontSize: '20px',
            fontWeight: 700,
            margin: '12px 0 0',
          }}
        >
          Total: ${totalAmount.toFixed(2)} USD
        </Text>
      </EmailCard>

      <EmailLabel>Shipping Destination</EmailLabel>
      <EmailValue>{shippingAddress}</EmailValue>

      <EmailButtonRow>
        <EmailButton href={contactUrl}>Contact Support</EmailButton>
        {'  '}
        <EmailButton href={shopUrl} variant="secondary">
          Visit Store
        </EmailButton>
      </EmailButtonRow>
    </EmailLayout>
  );
}
