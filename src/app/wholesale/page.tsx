import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight } from 'lucide-react';
import prisma from '@/lib/prisma';
import {
  WHOLESALE_CONFIG,
  WHOLESALE_TIERS,
  formatUsd,
} from '@/lib/wholesale';
import { FAQAccordion } from '@/components/FAQAccordion';
import WholesaleBuilder from './WholesaleBuilder';
import WholesaleInquiryForm from './WholesaleInquiryForm';
import RelatedLinksBand from '@/components/RelatedLinks/RelatedLinksBand';
import QuickAnswer from '@/components/QuickAnswer/QuickAnswer';
import { STATIC_QUICK_ANSWERS } from '@/lib/quick-answer';
import styles from './wholesale.module.css';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Wholesale & Bulk Orders | Save up to 30% | Fusion Mushroom Bars',
  description:
    'Order authentic Fusion Mushroom Bars, gummies, and vapes in bulk. Mix-and-match wholesale tiers starting at 6 units with up to 30% off and instant proforma PDF invoices.',
  alternates: {
    canonical: 'https://fusionmushroombarss.com/wholesale',
  },
  openGraph: {
    title: 'Wholesale & Bulk Orders | Fusion Mushroom Bars',
    description:
      'Transparent public wholesale tier pricing starting at 6 units. Save up to 30% per unit and download or email a proforma invoice before checkout.',
    url: 'https://fusionmushroombarss.com/wholesale',
    images: ['/images/hero-fusion.png'],
  },
};

const WHOLESALE_FAQS = [
  {
    question: 'What is the minimum order quantity (MOQ) for wholesale pricing?',
    answer: `Wholesale tier discounts begin at just ${WHOLESALE_CONFIG.moq} total units. You can mix and match any products across chocolate bars, gummies, vapes, and wholesale packs to reach each tier.`,
  },
  {
    question: 'Can I get an invoice before I pay?',
    answer:
      'Yes. Select your products and quantities in the Bulk Order Builder above, then click "Download your invoice" for an instant PDF proforma invoice or "Send invoice by email" to receive it in your inbox with a direct link to resume your order.',
  },
  {
    question: 'How do quantity tiers and mix-and-match discounts work?',
    answer:
      'All eligible units in your order count together toward your tier: 6–11 units save 10%, 12–24 save 15%, 25–49 save 20%, 50–99 save 25%, and 100+ units save 30% off retail. Discounts are recalculated and verified on our server at checkout.',
  },
  {
    question: 'Do bulk orders qualify for free shipping?',
    answer: `Yes. Orders of ${WHOLESALE_CONFIG.freeShippingMinUnits}+ units (Bulk 3 and above) or orders over $${WHOLESALE_CONFIG.freeShippingRetailThreshold} qualify for free discreet priority shipping.`,
  },
  {
    question: 'What payment methods are accepted for wholesale orders?',
    answer:
      'Wholesale orders use our standard secure checkout supporting Bitcoin, Zelle, CashApp, Apple Cash, Venmo, and Chime. Orders under $100 checkout with Bitcoin only.',
  },
  {
    question: 'How quickly do wholesale orders dispatch?',
    answer:
      'Most in-stock bulk orders dispatch within 24–48 hours in discreet, temperature-conscious packaging with tracking.',
  },
];

export default async function WholesalePage() {
  let products: any[] = [];
  let categories: string[] = [];

  try {
    products = await prisma.product.findMany({
      where: { isActive: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        slug: true,
        name: true,
        price: true,
        regularPrice: true,
        category: true,
        weight: true,
        dosage: true,
        stock: true,
        image: true,
        isActive: true,
      },
    });
    categories = Array.from(new Set(products.map((p) => p.category)));
  } catch (err) {
    console.error('[Wholesale] Failed to load products:', err);
  }

  const exampleRetail = products.find((p) => p.category === 'Chocolate Bars')?.price || 24.99;

  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: WHOLESALE_FAQS.map((f) => ({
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
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Wholesale & Bulk Orders',
        item: 'https://fusionmushroombarss.com/wholesale',
      },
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

      {/* 1. Hero */}
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <div>
            <span className={styles.eyebrow}>Public wholesale pricing · No approval required</span>
            <h1 className={styles.heroTitle}>Wholesale &amp; Bulk Orders</h1>
            <p className={styles.heroDesc}>
              Save up to {WHOLESALE_CONFIG.topDiscountPercent}% per unit with transparent
              mix-and-match quantity tiers starting at just {WHOLESALE_CONFIG.moq} units. Build
              your order below, download or email an official proforma PDF invoice, and check out
              in seconds.
            </p>
            <div className={styles.heroActions}>
              <a href="#bulk-builder" className={styles.primaryBtn}>
                Shop wholesale products
                <ArrowRight size={16} />
              </a>
              <a href="#large-order-inquiry" className={styles.secondaryBtn}>
                Ask about large orders
              </a>
            </div>
          </div>

          <div className={styles.heroStatsCard}>
            <div className={styles.heroStat}>
              <strong>{WHOLESALE_CONFIG.moq} units</strong>
              <span>Minimum bulk qty</span>
            </div>
            <div className={styles.heroStat}>
              <strong>Up to {WHOLESALE_CONFIG.topDiscountPercent}%</strong>
              <span>Off retail price</span>
            </div>
            <div className={styles.heroStat}>
              <strong>Mix &amp; Match</strong>
              <span>Across all products</span>
            </div>
            <div className={styles.heroStat}>
              <strong>Instant PDF</strong>
              <span>Proforma invoice</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Tier Pricing Table */}
      <QuickAnswer {...STATIC_QUICK_ANSWERS['/wholesale']} />
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.eyebrow}>Transparent volume ladder</span>
          <h2 className={styles.sectionTitle}>Bulk tier pricing</h2>
          <p className={styles.sectionDesc}>
            Every eligible unit in your order counts together. Example unit prices below are based
            on a {formatUsd(exampleRetail)} retail bar.
          </p>
        </div>

        <div className={styles.tierGrid}>
          {WHOLESALE_TIERS.map((tier) => {
            const unitEx = Number((exampleRetail * (1 - tier.discountPercent / 100)).toFixed(2));
            const saveEx = Number(((exampleRetail - unitEx) * tier.minQty).toFixed(2));
            const isBest = tier.badge === 'best';
            const isPopular = tier.badge === 'popular';

            return (
              <div
                key={tier.id}
                className={`${styles.tierCard} ${isPopular ? styles.tierCardHighlight : ''} ${
                  isBest ? styles.tierCardBest : ''
                }`}
              >
                {isPopular && <span className={styles.tierBadge}>Most popular</span>}
                {isBest && <span className={styles.tierBadge}>Best value</span>}
                <span className={styles.tierName}>{tier.name}</span>
                <div className={styles.tierDiscount}>
                  {tier.discountPercent > 0 ? `${tier.discountPercent}% off` : 'Standard'}
                </div>
                <div className={styles.tierQty}>
                  {tier.maxQty ? `${tier.minQty} – ${tier.maxQty} units` : `${tier.minQty}+ units`}
                </div>
                <div className={styles.tierMeta}>Example: {formatUsd(unitEx)} / unit</div>
                {tier.discountPercent > 0 && (
                  <div className={styles.tierSave}>
                    Save {formatUsd(saveEx)}+ at {tier.minQty} units
                  </div>
                )}
                {tier.perks && <div className={styles.tierMeta}>{tier.perks}</div>}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. How It Works */}
      <div className={styles.sectionAlt}>
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.eyebrow}>Simple workflow</span>
            <h2 className={styles.sectionTitle}>How wholesale ordering works</h2>
          </div>
          <div className={styles.stepsGrid}>
            <div className={styles.stepCard}>
              <span className={styles.stepNum}>01 / SELECT</span>
              <h3>Choose products</h3>
              <p>Mix and match across chocolate bars, gummies, vapes, and boxes in one order.</p>
            </div>
            <div className={styles.stepCard}>
              <span className={styles.stepNum}>02 / QUANTITIES</span>
              <h3>Unlock deeper tiers</h3>
              <p>Unit prices drop automatically at 6, 12, 25, 50, and 100+ combined units.</p>
            </div>
            <div className={styles.stepCard}>
              <span className={styles.stepNum}>03 / INVOICE OR PAY</span>
              <h3>Download invoice or checkout</h3>
              <p>Generate a PDF proforma invoice for approval, email it, or go straight to checkout.</p>
            </div>
            <div className={styles.stepCard}>
              <span className={styles.stepNum}>04 / DISPATCH</span>
              <h3>Fast discreet delivery</h3>
              <p>In-stock bulk orders ship within 48 hours with tracking and free priority shipping at 25+ units.</p>
            </div>
          </div>
        </section>
      </div>

      {/* 4. Bulk Order Builder */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.eyebrow}>Interactive calculator</span>
          <h2 className={styles.sectionTitle}>Bulk order builder</h2>
          <p className={styles.sectionDesc}>
            Enter quantities below to see live tier pricing. Download or email a proforma invoice
            of your selected products before checkout, or proceed directly to payment.
          </p>
        </div>

        <Suspense fallback={<p>Loading wholesale catalog...</p>}>
          <WholesaleBuilder products={products} categories={categories} />
        </Suspense>
      </section>

      {/* 5. Large-Order Inquiry */}
      <div className={styles.sectionAlt}>
        <section className={styles.section}>
          <WholesaleInquiryForm />
        </section>
      </div>

      {/* 6. FAQ */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <span className={styles.eyebrow}>Answers</span>
          <h2 className={styles.sectionTitle}>Wholesale FAQ</h2>
        </div>
        <div className={styles.faqList}>
          {WHOLESALE_FAQS.map((item) => (
            <FAQAccordion key={item.question} question={item.question} answer={item.answer} />
          ))}
        </div>
      </section>

      {/* 7. Editorial Overview & Final CTA */}
      <div className={styles.sectionAlt}>
        <section className={styles.section}>
          <div className={styles.seoCopy}>
            <h2 className={styles.sectionTitle}>Direct wholesale supply from Fusion Mushroom Bars</h2>
            <p>
              Whether you are stocking a wellness collective, organizing a group purchase, or
              sourcing recurring inventory, buying direct from Official Fusion Mushroom Bars gives
              you lab-tested consistency and transparent volume pricing without gatekeeping or
              long approval queues.
            </p>
            <p>
              Our public quantity ladder rewards every step up in order size—starting at just 6
              units for 10% off and scaling to 30% off at 100+ units—with full mix-and-match
              flexibility across our entire catalog of Belgian chocolate bars, precision-dosed
              gummies, and disposables. Need internal sign-off before paying? Generate a timestamped
              PDF proforma invoice directly from the order builder and resume your exact cart later
              with one click.
            </p>
          </div>
          <div style={{ marginTop: '1.75rem', display: 'flex', gap: '0.85rem', flexWrap: 'wrap' }}>
            <a href="#bulk-builder" className={styles.primaryBtn}>
              Start your bulk order <ArrowRight size={16} />
            </a>
            <Link href="/shop" className={styles.secondaryBtn}>
              Browse retail shop
            </Link>
          </div>
        </section>
      </div>

      <RelatedLinksBand pagePath="/wholesale" />
    </div>
  );
}
