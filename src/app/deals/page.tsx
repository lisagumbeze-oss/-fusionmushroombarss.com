import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import prisma from '@/lib/prisma';
import { ACTIVE_SEASONAL_PROMO, isSeasonalPromoActive } from '@/lib/promo';
import ProductCard from '@/components/ProductCard/ProductCard';
import { FAQAccordion } from '@/components/FAQAccordion';
import NewsletterForm from '@/components/NewsletterForm';
import RelatedLinksBand from '@/components/RelatedLinks/RelatedLinksBand';
import QuickAnswer from '@/components/QuickAnswer/QuickAnswer';
import { STATIC_QUICK_ANSWERS } from '@/lib/quick-answer';
import PromoCountdown from './PromoCountdown';
import styles from './deals.module.css';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: `${ACTIVE_SEASONAL_PROMO.name} Deals | Fusion Mushroom Bars`,
  description: ACTIVE_SEASONAL_PROMO.tagline,
  alternates: {
    canonical: 'https://fusionmushroombarss.com/deals',
  },
  openGraph: {
    title: `${ACTIVE_SEASONAL_PROMO.name} | Fusion Mushroom Bars`,
    description: ACTIVE_SEASONAL_PROMO.tagline,
    url: 'https://fusionmushroombarss.com/deals',
    images: ['/images/hero-fusion-luxury.jpg'],
  },
};

const DEALS_FAQS = [
  {
    question: 'Do I need a promo code for the New Year Wellness Reset offer?',
    answer:
      'No code is required. When your cart subtotal reaches $120+, $15 is deducted automatically. At $220+, $35 is deducted automatically, and orders over $200 qualify for free priority shipping.',
  },
  {
    question: 'When does this seasonal promotion end?',
    answer:
      'The New Year Wellness Reset runs from December 26, 2026 through January 7, 2027 at 11:59 PM PST. All banners and automatic cart discounts expire automatically at that time.',
  },
  {
    question: 'Can this seasonal discount stack with wholesale bulk tiers or coupon codes?',
    answer:
      'To keep pricing transparent and fair, our cart automatically applies whichever single discount saves you more (Seasonal Spend & Save vs. Wholesale Bulk Tiers). Free shipping at $200+ combines with either discount.',
  },
  {
    question: 'Which products are eligible?',
    answer:
      'All active retail products across Chocolate Bars, Mushroom Gummies, and Disposables are eligible while in stock.',
  },
];

export default async function DealsPage() {
  const active = isSeasonalPromoActive();

  let featuredProducts: any[] = [];
  try {
    featuredProducts = await prisma.product.findMany({
      where: { isActive: true, category: { not: 'Wholesale' } },
      take: 6,
      orderBy: { createdAt: 'desc' },
      include: {
        reviews: { select: { rating: true } },
        _count: { select: { reviews: true } },
      },
    });
  } catch (err) {
    console.error('[Deals] Failed to load featured products:', err);
  }

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: DEALS_FAQS.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://fusionmushroombarss.com' },
      { '@type': 'ListItem', position: 2, name: 'Seasonal Deals', item: 'https://fusionmushroombarss.com/deals' },
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/* Hero */}
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div>
            <span className={styles.eyebrow}>
              {active ? ACTIVE_SEASONAL_PROMO.occasion : 'Seasonal Offers'}
            </span>
            <h1 className={styles.heroTitle}>
              {active ? ACTIVE_SEASONAL_PROMO.name : 'Seasonal Event Concluded'}
            </h1>
            <p className={styles.heroDesc}>
              {active
                ? ACTIVE_SEASONAL_PROMO.tagline
                : `Our recent seasonal event has ended. Join the list below for early access to our next event: ${ACTIVE_SEASONAL_PROMO.nextOccasionTeaser}.`}
            </p>
            <div className={styles.heroActions}>
              <Link href="/shop" className={styles.primaryBtn}>
                Shop eligible products <ArrowRight size={16} />
              </Link>
              <Link href="/wholesale" className={styles.secondaryBtn}>
                Bulk tiers (up to 30% off)
              </Link>
            </div>
          </div>

          {active && (
            <PromoCountdown
              endIso={ACTIVE_SEASONAL_PROMO.endIso}
              timezoneLabel={ACTIVE_SEASONAL_PROMO.timezoneLabel}
            />
          )}
        </div>
      </section>

      <QuickAnswer {...STATIC_QUICK_ANSWERS['/deals']} />

      <section className={styles.section}>
        {active ? (
          <>
            <div className={styles.quickAnswer}>
              <h2>Quick Answer: How the {ACTIVE_SEASONAL_PROMO.name} Works</h2>
              <p>
                Shop any combination of authentic Fusion Mushroom Bars, gummies, or disposables
                between Dec 26, 2026 and Jan 7, 2027 (PST). Orders of <strong>$120+</strong>{' '}
                automatically save <strong>$15</strong>, orders of <strong>$220+</strong>{' '}
                automatically save <strong>$35</strong>, and orders of <strong>$200+</strong>{' '}
                unlock <strong>free discreet priority shipping</strong>—no promo code needed.
              </p>
            </div>

            <div className={styles.offerGrid}>
              <div className={styles.offerCard}>
                <span className={styles.offerTag}>Tier 01 · Automatic</span>
                <div className={styles.offerValue}>Save $15</div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  On any order of $120 or more. Applied automatically in your cart.
                </p>
              </div>
              <div className={`${styles.offerCard} ${styles.offerCardHighlight}`}>
                <span className={styles.offerTag}>Tier 02 · Best Retail Offer</span>
                <div className={styles.offerValue}>Save $35</div>
                <p style={{ fontSize: '0.9rem' }}>
                  On any order of $220 or more — plus automatic free priority shipping.
                </p>
              </div>
              <div className={styles.offerCard}>
                <span className={styles.offerTag}>Supporting Offer</span>
                <div className={styles.offerValue}>Free Shipping</div>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Lowered from $300 to $200+ during the Winter Reset window.
                </p>
              </div>
            </div>
          </>
        ) : (
          <div style={{ maxWidth: '36rem', margin: '0 auto', textAlign: 'center' }}>
            <h2 style={{ marginBottom: '0.75rem' }}>Get notified for the next seasonal drop</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>
              Next up: {ACTIVE_SEASONAL_PROMO.nextOccasionTeaser}.
            </p>
            <NewsletterForm />
          </div>
        )}
      </section>

      {/* Curated Eligible Bestsellers */}
      <div className={styles.sectionAlt}>
        <section className={styles.section}>
          <div style={{ marginBottom: '2rem' }}>
            <span className={styles.eyebrow}>Curated for the season</span>
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-h2)' }}>
              Eligible best sellers
            </h2>
          </div>
          <div className={styles.productGrid}>
            {featuredProducts.map((product: any, i: number) => (
              <ProductCard key={product.id} product={product} index={i} />
            ))}
          </div>
        </section>
      </div>

      {/* Terms & FAQ */}
      <section className={styles.section}>
        <div className={styles.termsBox} style={{ marginBottom: '2.5rem' }}>
          <strong style={{ color: 'var(--foreground)' }}>Promotion Terms &amp; Conditions</strong>
          <ul>
            <li>Promoter: Official Fusion Mushroom Bars (fusionmushroombarss.com).</li>
            <li>Valid Dec 26, 2026 12:00 AM PST through Jan 7, 2027 11:59 PM PST.</li>
            <li>Automatic Spend &amp; Save tiers ($15 off $120+, $35 off $220+) apply on retail subtotal before shipping.</li>
            <li>Best-of rule: cannot stack with Wholesale Bulk Tiers or coupon codes; cart automatically applies the higher saving.</li>
            <li>Winter Free Shipping ($200+) combines with either Seasonal Spend &amp; Save or Wholesale Tiers.</li>
          </ul>
        </div>

        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-h2)', marginBottom: '1.25rem' }}>
          Frequently asked questions
        </h2>
        <div className={styles.faqList}>
          {DEALS_FAQS.map((f) => (
            <FAQAccordion key={f.question} question={f.question} answer={f.answer} />
          ))}
        </div>
      </section>

      <RelatedLinksBand pagePath="/deals" />
    </div>
  );
}
