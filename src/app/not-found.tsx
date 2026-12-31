import type { Metadata } from 'next';
import Link from 'next/link';
import ContactChannelIcons from '@/components/ContactChannels/ContactChannelIcons';

export const metadata: Metadata = {
  title: 'Page Not Found (404) | Official Fusion Mushroom Bars',
  description: 'The page you requested could not be found. Explore authentic Fusion Mushroom Chocolate Bars, gummies, wholesale bulk tiers, and dosing guides.',
  robots: {
    index: false,
    follow: true,
  },
};

export default function NotFound() {
  return (
    <main
      style={{
        maxWidth: 720,
        margin: '0 auto',
        padding: '96px 24px 120px',
        textAlign: 'center',
        color: '#111315',
      }}
    >
      <p
        style={{
          fontSize: '0.78rem',
          fontWeight: 700,
          letterSpacing: '0.16em',
          textTransform: 'uppercase',
          color: '#9a6b32',
          marginBottom: '12px',
        }}
      >
        404 · Page Not Found
      </p>
      <h1
        style={{
          fontFamily: 'var(--font-serif, Georgia, serif)',
          fontSize: 'clamp(2rem, 5vw, 3rem)',
          fontWeight: 600,
          lineHeight: 1.15,
          margin: '0 0 16px',
        }}
      >
        We couldn&apos;t find that page.
      </h1>
      <p
        style={{
          fontSize: '1rem',
          lineHeight: 1.65,
          color: '#4b515c',
          maxWidth: 520,
          margin: '0 auto 36px',
        }}
      >
        The link may have moved or been updated. Use the verified destinations below to browse our
        lab-tested collection, wholesale pricing, or dosage guides.
      </p>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '12px',
          marginBottom: '36px',
        }}
      >
        <Link
          href="/shop"
          style={{
            padding: '12px 24px',
            borderRadius: 999,
            background: '#111315',
            color: '#ffffff',
            fontWeight: 600,
            fontSize: '0.9rem',
            textDecoration: 'none',
          }}
        >
          Shop Collection
        </Link>
        <Link
          href="/wholesale"
          style={{
            padding: '12px 24px',
            borderRadius: 999,
            border: '1px solid #d6d3cd',
            color: '#111315',
            fontWeight: 600,
            fontSize: '0.9rem',
            textDecoration: 'none',
          }}
        >
          Wholesale Tiers
        </Link>
        <Link
          href="/deals"
          style={{
            padding: '12px 24px',
            borderRadius: 999,
            border: '1px solid #d6d3cd',
            color: '#111315',
            fontWeight: 600,
            fontSize: '0.9rem',
            textDecoration: 'none',
          }}
        >
          Seasonal Deals
        </Link>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '28px' }}>
        <ContactChannelIcons
          type="general"
          location="not_found"
          pagePath="/404"
          pageTitle="Page Not Found"
          size="compact"
          caption="Need help finding a product?"
        />
      </div>

      <nav
        aria-label="Helpful links"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: '20px',
          fontSize: '0.88rem',
        }}
      >
        <Link href="/" style={{ color: '#9a6b32', textDecoration: 'underline' }}>
          Home
        </Link>
        <Link href="/faq" style={{ color: '#9a6b32', textDecoration: 'underline' }}>
          FAQ &amp; Authenticity
        </Link>
        <Link href="/blog" style={{ color: '#9a6b32', textDecoration: 'underline' }}>
          Editorial Journal
        </Link>
        <Link href="/contact" style={{ color: '#9a6b32', textDecoration: 'underline' }}>
          Contact Support
        </Link>
      </nav>
    </main>
  );
}
