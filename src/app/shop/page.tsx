import type { Metadata } from 'next';
import { getPageMetadata } from '@/lib/metadata-utils';
export const revalidate = 3600;

import prisma from '@/lib/prisma';
import ShopFilters from './ShopFilters';
import Pagination from './Pagination';
import ProductCard from '@/components/ProductCard/ProductCard';
import ContactChannelIcons from '@/components/ContactChannels/ContactChannelIcons';
import { Product } from '@/types/product';
import styles from './shop.module.css';
import { Reveal } from '@/components/Reveal';
import RelatedLinksBand from '@/components/RelatedLinks/RelatedLinksBand';
import QuestionSection from '@/components/QuestionSeo/QuestionSection';
import QuickAnswer from '@/components/QuickAnswer/QuickAnswer';
import { STATIC_QUICK_ANSWERS } from '@/lib/quick-answer';
import { buildShopQuestions } from '@/lib/question-seo';
import Link from 'next/link';
import { CircleHelp, BookOpen, FlaskConical, Mail, ArrowRight } from 'lucide-react';
import { WHOLESALE_CONFIG } from '@/lib/wholesale';

export async function generateMetadata(): Promise<Metadata> {
  const fallback: Metadata = {
    title: 'Shop Official Fusion Shroom Bars | Authentic Mushroom Chocolate',
    description:
      'The official shop for Fusion Shroom Bars and Neau Tropics. Explore our full collection of authentic psilocybin-infused Belgian chocolate and gummies.',
  };
  return await getPageMetadata('/shop', fallback);
}

const CROSS_LINKS = [
  { href: '/faq', icon: CircleHelp, label: 'Knowledge base' },
  { href: '/about', icon: FlaskConical, label: 'Our process' },
  { href: '/blog', icon: BookOpen, label: 'Editorial journal' },
  { href: '/contact', icon: Mail, label: 'Contact us' },
];

export default async function Shop({
  searchParams,
}: {
  searchParams: Promise<{
    category?: string;
    sort?: string;
    page?: string;
    search?: string;
    min?: string;
    max?: string;
  }>;
}) {
  const params = await searchParams;
  const { category, sort, page, search, min, max } = params;
  const minPrice = min ? parseFloat(min) : undefined;
  const maxPrice = max ? parseFloat(max) : undefined;

  const currentPage = parseInt(page || '1', 10);
  const pageSize = 24;

  const where: any = { isActive: true };
  if (category && category !== 'All Products') {
    where.category = category;
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {};
    if (minPrice !== undefined) where.price.gte = minPrice;
    if (maxPrice !== undefined) where.price.lte = maxPrice;
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
    ];
  }

  let orderBy: any = { name: 'asc' };
  if (sort === 'price-low') orderBy = { price: 'asc' };
  if (sort === 'price-high') orderBy = { price: 'desc' };
  if (sort === 'newest') orderBy = { createdAt: 'desc' };

  let products: Product[] = [];
  let categories: string[] = [];
  let totalProducts = 0;
  let dbError = false;

  try {
    const skip = (currentPage - 1) * pageSize;

    const [fetchedProducts, totalCount] = await Promise.all([
      (prisma as any).product.findMany({
        where,
        orderBy,
        skip: skip >= 0 ? skip : 0,
        take: pageSize,
        include: {
          reviews: { select: { rating: true } },
          _count: { select: { reviews: true } },
        },
      }),
      (prisma as any).product.count({ where }),
    ]);

    products = fetchedProducts as Product[];
    totalProducts = totalCount;

    const catData = await (prisma as any).product.findMany({
      select: { category: true },
    });
    categories = Array.from(new Set(catData.map((p: any) => p.category as string)));
  } catch (error) {
    console.error('[Shop] Database error:', error);
    dbError = true;
  }

  const heroStats = [
    { value: String(totalProducts), label: 'Products' },
    { value: String(categories.length), label: 'Categories' },
    { value: '48h', label: 'Dispatch' },
  ];

  const shopPageJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': 'https://fusionmushroombarss.com/shop#webpage',
        url: 'https://fusionmushroombarss.com/shop',
        name: 'Shop Official Fusion Mushroom Bars',
        description:
          'Explore authentic lab-tested Fusion Mushroom Chocolate Bars, Neau Tropics, gummies, and vapes.',
        isPartOf: { '@id': 'https://fusionmushroombarss.com/#website' },
        about: { '@id': 'https://fusionmushroombarss.com/#store' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://fusionmushroombarss.com' },
          { '@type': 'ListItem', position: 2, name: 'Shop', item: 'https://fusionmushroombarss.com/shop' },
        ],
      },
    ],
  };

  return (
    <div className={styles.shopPage}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(shopPageJsonLd) }}
      />
      {/* Editorial Hero */}
      <section className={styles.editorialHero}>
        <div className={`grain-overlay ${styles.heroGrain}`} aria-hidden />
        <div className={styles.heroOrbit} aria-hidden />

        <div className={styles.heroInner}>
          <Reveal>
            <span className={styles.heroTag}>Collection</span>
            <h1 className={styles.heroTitle}>
              Shop Fusion<br /><em>mushroom bars</em>
            </h1>
          </Reveal>
          <Reveal delay={0.15}>
            <p className={styles.heroDesc}>
              Authentic Fusion chocolate bars, Neau Tropics, and precision-dosed gummies —
              lab-tested with discreet worldwide shipping.
            </p>
          </Reveal>
          <Reveal delay={0.25}>
            <div className={styles.heroStats}>
              {heroStats.map((stat) => (
                <div key={stat.label} className={styles.heroStat}>
                  <strong>{stat.value}</strong>
                  <span>{stat.label}</span>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal delay={0.35}>
            <p className={styles.heroIntro}>
              Welcome to the ultimate destination for premium psilocybin edibles. From signature{' '}
              <strong>Fusion Mushroom Bars</strong> and <strong>Fusion gummies</strong> to{' '}
              <strong>Fusion x Whole Melt disposables</strong>, every product is triple-verified for purity.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Marquee */}
      <div className={styles.marqueeContainer}>
        <div className={styles.marqueeContent}>
          <span>Lab tested</span> • <span>Belgian craft</span> • <span>Discreet shipping</span> • <span>Authentic source</span> •
          <span>Lab tested</span> • <span>Belgian craft</span> • <span>Discreet shipping</span> • <span>Authentic source</span> •
        </div>
      </div>

      {/* Shop content */}
      <QuickAnswer {...STATIC_QUICK_ANSWERS['/shop']} />
      <div className={styles.shopContainer} id="products">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            borderRadius: '10px',
            background: '#111315',
            color: '#ffffff',
          }}
        >
          <div style={{ fontSize: '0.9rem' }}>
            <strong style={{ color: 'var(--primary-light)' }}>Buying in bulk?</strong> Mix &amp;
            match {WHOLESALE_CONFIG.moq}+ units and save up to{' '}
            {WHOLESALE_CONFIG.topDiscountPercent}% per unit with instant proforma PDF invoices.
          </div>
          <Link
            href="/wholesale"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 1rem',
              background: 'var(--primary)',
              color: '#ffffff',
              borderRadius: '6px',
              fontSize: '0.78rem',
              fontWeight: 600,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              minHeight: '38px',
            }}
          >
            See wholesale pricing <ArrowRight size={14} />
          </Link>
        </div>

        <Reveal>
          <ShopFilters categories={categories as string[]} />
        </Reveal>

        {dbError ? (
          <div className={styles.errorState}>
            <h2>Store temporarily unavailable</h2>
            <p>We&apos;re having trouble loading products. Please refresh or try again shortly.</p>
          </div>
        ) : (
          <>
            <div className={styles.productGrid}>
              {products.map((product: any, index: number) => (
                <Reveal key={product.id} delay={0.03 * (index % 12)}>
                  <ProductCard product={product} index={index} />
                </Reveal>
              ))}
            </div>

            <Pagination totalItems={totalProducts} pageSize={pageSize} currentPage={currentPage} />

            {products.length === 0 && !dbError && (
              <div className={styles.noResults}>
                <h3>No products match your filters.</h3>
                <p>Try adjusting your category, price range, or sort options.</p>
                <Link href="/shop" className={styles.resetLink}>
                  View all products
                </Link>
                <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.25rem' }}>
                  <ContactChannelIcons
                    type="general"
                    location="empty_search"
                    pagePath="/shop"
                    pageTitle="Shop Search"
                    size="compact"
                    caption="Can't find what you need? Chat with us"
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Shop Q&A */}
      <QuestionSection
        eyebrow="Buying guide"
        heading={category && category !== 'All Products' ? `Questions about ${category}` : 'Common shopping questions'}
        items={buildShopQuestions(category)}
      />

      {/* Cross-links */}
      <RelatedLinksBand pagePath="/shop" />
      <section className={styles.ctaSection}>
        <div className={styles.ctaInner}>
          <Reveal>
            <h2 className={styles.ctaTitle}>Need guidance?</h2>
            <p className={styles.ctaDesc}>
              Explore our guides, FAQ, and support resources to find the right product for your journey.
            </p>
          </Reveal>
          <Reveal delay={0.2}>
            <div className={styles.crossLinks}>
              {CROSS_LINKS.map((link) => {
                const Icon = link.icon;
                return (
                  <Link key={link.href} href={link.href} className={styles.crossLink}>
                    <Icon size={16} />
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}
