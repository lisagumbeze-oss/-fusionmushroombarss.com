export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import prisma from '@/lib/prisma';
import { verifyOrderViewToken } from '@/lib/order-updates';
import { signOrderToken, isWhatsAppEnabled, isTelegramEnabled } from '@/lib/contact-channels-server';
import ContactChannelIcons from '@/components/ContactChannels/ContactChannelIcons';

export const metadata: Metadata = {
  title: 'Order Status | Official Fusion Mushroom Bars',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CustomerOrderViewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { id } = await params;
  const { token } = await searchParams;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: true,
      paymentMethod: true,
      shipments: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!order || !token || !verifyOrderViewToken(order.id, order.customerEmail, token)) {
    return (
      <main style={{ maxWidth: 640, margin: '80px auto', padding: '0 20px', textAlign: 'center' }}>
        <h1 style={{ fontFamily: 'var(--font-serif, Georgia, serif)', fontSize: '2rem', marginBottom: 12 }}>
          Order Link Invalid or Expired
        </h1>
        <p style={{ color: '#4b515c', marginBottom: 24 }}>
          We could not verify this order link. Please check the link in your email or contact our support team.
        </p>
        <Link
          href="/contact"
          style={{
            display: 'inline-block',
            background: '#111315',
            color: '#fff',
            padding: '12px 24px',
            borderRadius: 999,
            textDecoration: 'none',
            fontWeight: 600,
          }}
        >
          Contact Support
        </Link>
      </main>
    );
  }

  const shortId = order.id.slice(-6).toUpperCase();
  const orderToken = signOrderToken(order.id);
  const waEnabled = isWhatsAppEnabled();
  const tgEnabled = isTelegramEnabled();

  return (
    <main style={{ maxWidth: 760, margin: '60px auto', padding: '0 20px 80px' }}>
      <div style={{ marginBottom: 28 }}>
        <p style={{ textTransform: 'uppercase', letterSpacing: '0.12em', fontSize: 12, color: '#9a6b32', fontWeight: 700, margin: '0 0 8px' }}>
          Official Order Status
        </p>
        <h1 style={{ fontFamily: 'var(--font-serif, Georgia, serif)', fontSize: '2.25rem', margin: '0 0 8px', color: '#111315' }}>
          Order #{shortId}
        </h1>
        <p style={{ color: '#4b515c', margin: 0 }}>
          Placed on {new Date(order.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })} · Status:{' '}
          <strong style={{ color: '#111315' }}>{order.status}</strong>
        </p>
      </div>

      {order.shipments.length > 0 && (
        <section style={{ background: '#f7f7f5', border: '1px solid #e5e5e2', borderRadius: 12, padding: 20, marginBottom: 24 }}>
          <h2 style={{ fontSize: '1.1rem', margin: '0 0 12px', color: '#111315' }}>Shipment & Tracking</h2>
          {order.shipments.map((s: any) => (
            <div key={s.id} style={{ padding: '12px 0', borderTop: '1px solid #e5e5e2' }}>
              <p style={{ margin: '0 0 4px', fontWeight: 600, color: '#111315' }}>
                {s.carrier} {s.trackingNumber ? `— ${s.trackingNumber}` : ''}
              </p>
              {s.estimatedDelivery && (
                <p style={{ margin: '0 0 6px', fontSize: 14, color: '#4b515c' }}>
                  Estimated delivery: {s.estimatedDelivery}
                </p>
              )}
              {s.trackingUrl && (
                <a
                  href={s.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#9a6b32', fontWeight: 600, textDecoration: 'underline', fontSize: 14 }}
                >
                  Track Package →
                </a>
              )}
            </div>
          ))}
        </section>
      )}

      <section style={{ background: '#fff', border: '1px solid #e5e5e2', borderRadius: 12, padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontSize: '1.1rem', margin: '0 0 12px', color: '#111315' }}>Order Summary</h2>
        {order.items.map((item) => (
          <div
            key={item.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              padding: '8px 0',
              borderBottom: '1px solid #f0f0ed',
              fontSize: 15,
            }}
          >
            <span>{item.quantity}× {item.productName}</span>
            <span>${(item.price * item.quantity).toFixed(2)}</span>
          </div>
        ))}
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 14, fontWeight: 700, fontSize: 16 }}>
          <span>Total</span>
          <span>${order.totalAmount.toFixed(2)} USD</span>
        </div>
      </section>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          padding: '1rem 1.25rem',
          borderRadius: 12,
          background: '#f7f7f5',
          border: '1px solid #e5e5e2',
        }}
      >
        <p style={{ fontSize: 14, color: '#4b515c', margin: 0 }}>
          Need help with your order? Reply to any order email, visit our{' '}
          <Link href="/contact" style={{ color: '#9a6b32', textDecoration: 'underline' }}>
            support page
          </Link>
          , or chat with us directly:
        </p>
        <ContactChannelIcons
          type="order"
          location="order"
          orderToken={orderToken}
          size="compact"
          whatsappEnabledOverride={waEnabled}
          telegramEnabledOverride={tgEnabled}
        />
      </div>
    </main>
  );
}
