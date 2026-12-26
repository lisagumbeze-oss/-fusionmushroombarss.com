import type { Metadata } from 'next';
import { getPageMetadata } from '@/lib/metadata-utils';
import Image from 'next/image';
import styles from './page.module.css';
import { ArrowRight, ShieldCheck, FlaskConical, Truck, Layers } from 'lucide-react';
export const revalidate = 3600;

import Link from 'next/link';
import prisma from '@/lib/prisma';
import { Reveal } from '@/components/Reveal';
import ProductCard from '@/components/ProductCard/ProductCard';
import DosageConcierge from '@/components/DosageConcierge/DosageConcierge';
import BentoGrid from '@/components/BentoGrid/BentoGrid';
import RelatedLinksBand from '@/components/RelatedLinks/RelatedLinksBand';
import QuickAnswer from '@/components/QuickAnswer/QuickAnswer';
import { STATIC_QUICK_ANSWERS } from '@/lib/quick-answer';
import { WHOLESALE_CONFIG } from '@/lib/wholesale';

export async function generateMetadata(): Promise<Metadata> {
    const fallback: Metadata = {
        title: {
            absolute: "Fusion Mushroom Bars | Official Lab-Tested Chocolate Bars",
        },
        description:
            "Shop authentic Fusion Mushroom Bars—triple lab-tested Belgian chocolate bars, gummies & wholesale tiers. Automatic 10% Bitcoin discount & 48h discreet shipping.",
        openGraph: {
            title: "Fusion Mushroom Bars | Official Lab-Tested Chocolate Bars",
            description:
                "Shop authentic Fusion Mushroom Bars—triple lab-tested Belgian chocolate bars, gummies & wholesale tiers. Automatic 10% Bitcoin discount & 48h discreet shipping.",
            url: "https://fusionmushroombarss.com",
            images: ["/og-image.jpg"],
        },
        twitter: {
            card: "summary_large_image",
            title: "Fusion Mushroom Bars | Official Lab-Tested Chocolate Bars",
            description:
                "Shop authentic Fusion Mushroom Bars—triple lab-tested Belgian chocolate bars, gummies & wholesale tiers. 48h discreet shipping.",
            images: ["/og-image.jpg"],
        },
    };
    return await getPageMetadata("/", fallback);
}

const HERO_STATS = [
    { value: '3×', label: 'Lab tested' },
    { value: '48h', label: 'Fast dispatch' },
    { value: '100%', label: 'Authentic source' },
];

export default async function Home() {
    let bestsellers = [];
    try {
        const products = await (prisma as any).product.findMany({
            where: { isActive: true },
            take: 3,
            orderBy: { createdAt: 'desc' },
            include: {
                reviews: {
                    select: { rating: true }
                },
                _count: {
                    select: { reviews: true }
                }
            }
        });
        bestsellers = products;
    } catch (error) {
        console.error('[Home] Failed to fetch bestsellers:', error);
    }

    return (
        <div className={styles.home}>
            <section className={styles.editorialHero}>
                <div className={styles.heroLeft}>
                    <div className={styles.mobileHeroTextOverlay}>
                        <span className={styles.heroTag}>Clinical precision · Belgian craft</span>
                        <h1 className={styles.heroTitle}>
                            Fusion<br /><em>Mushroom</em><br />Bars
                        </h1>
                    </div>
                    <div className={styles.mobileHeroContentBottom}>
                        <Reveal delay={0.08}>
                            <p className={styles.heroDesc}>
                                Triple lab-tested psilocybin Belgian chocolate, precision-dosed
                                gummies, and direct wholesale formulations — engineered for
                                clarity, calm, and consistent potency.
                            </p>
                        </Reveal>
                        <Reveal delay={0.16}>
                            <div className={styles.heroStats}>
                                {HERO_STATS.map((stat) => (
                                    <div key={stat.label} className={styles.heroStat}>
                                        <strong>{stat.value}</strong>
                                        <span>{stat.label}</span>
                                    </div>
                                ))}
                            </div>
                        </Reveal>
                        <Reveal delay={0.24}>
                            <div className={styles.heroActions}>
                                <Link href="/shop" className={`${styles.heroCta} btn-shine`}>
                                    Explore collection
                                    <ArrowRight size={16} />
                                </Link>
                                <Link href="/wholesale" className={styles.heroSecondary}>
                                    Wholesale orders (up to {WHOLESALE_CONFIG.topDiscountPercent}% off)
                                </Link>
                            </div>
                        </Reveal>
                    </div>
                </div>

                <div className={styles.heroRight}>
                    <div className={styles.heroFrame}>
                        <Image
                            src="/images/hero-fusion-luxury.jpg"
                            alt="Fusion Mushroom Bars artisanal dark Belgian chocolate on honed stone"
                            fill
                            className={styles.heroImage}
                            priority
                        />
                        <div className={styles.heroSpecCard}>
                            <span>Batch Verified</span>
                            <strong>Triple Lab-Tested · Belgian Couverture</strong>
                        </div>
                    </div>
                </div>
            </section>

            {/* Architectural 4-Pillar Clinical Trust Bar */}
            <QuickAnswer {...STATIC_QUICK_ANSWERS['/']} includeSchema />
            <section className={styles.trustBar}>
                <div className={styles.trustInner}>
                    <div className={styles.trustItem}>
                        <FlaskConical size={18} />
                        <div>
                            <strong>Triple Lab-Tested</strong>
                            <span>Verified potency &amp; purity</span>
                        </div>
                    </div>
                    <div className={styles.trustItem}>
                        <ShieldCheck size={18} />
                        <div>
                            <strong>Authentic Direct Source</strong>
                            <span>Official Fusion formulations</span>
                        </div>
                    </div>
                    <div className={styles.trustItem}>
                        <Truck size={18} />
                        <div>
                            <strong>48h Discreet Dispatch</strong>
                            <span>Temperature-safe packaging</span>
                        </div>
                    </div>
                    <div className={styles.trustItem}>
                        <Layers size={18} />
                        <div>
                            <strong>Public Wholesale Tiers</strong>
                            <span>6+ units save up to {WHOLESALE_CONFIG.topDiscountPercent}%</span>
                        </div>
                    </div>
                </div>
            </section>

            {/* Architectural Category Showcase */}
            <section className={styles.categorySection}>
                <div className="container">
                    <div className={styles.categoryGrid}>
                        <Link href="/shop?category=Chocolate%20Bars" className={styles.categoryCard}>
                            <span>01 / SIGNATURE</span>
                            <h3>Chocolate Bars</h3>
                            <p>Precision-scored Belgian couverture bars in 40+ flavors.</p>
                        </Link>
                        <Link href="/shop?category=Gummies" className={styles.categoryCard}>
                            <span>02 / FRUIT INFUSIONS</span>
                            <h3>Mushroom Gummies</h3>
                            <p>Consistent botanical gummies crafted for smooth onset.</p>
                        </Link>
                        <Link href="/shop?category=Vapes" className={styles.categoryCard}>
                            <span>03 / DISPOSABLES</span>
                            <h3>Fusion Disposables</h3>
                            <p>Small-batch Fusion x Whole Melt formulations.</p>
                        </Link>
                        <Link href="/wholesale" className={`${styles.categoryCard} ${styles.categoryCardDark}`}>
                            <span>04 / VOLUME PRICING</span>
                            <h3>Wholesale &amp; Bulk</h3>
                            <p>Mix &amp; match 6+ units. Instant PDF proforma invoices.</p>
                        </Link>
                    </div>
                </div>
            </section>

            <div className={styles.marqueeContainer}>
                <div className={styles.marqueeContent}>
                    <span>Elevated wellness</span> • <span>Artisanal mastery</span> • <span>Purest psilocybin</span> • <span>Clinical precision</span> •
                    <span>Elevated wellness</span> • <span>Artisanal mastery</span> • <span>Purest psilocybin</span> • <span>Clinical precision</span> •
                </div>
            </div>

            <section className={styles.collectionSection}>
                <div className="container">
                    <Reveal>
                        <div className={styles.sectionHeader}>
                            <span className={styles.sectionLabel}>Curated</span>
                            <h2 className={styles.sectionTitle}>Best sellers</h2>
                            <p className={styles.sectionDesc}>
                                Our most sought-after formulations — meticulously crafted for
                                consistency, potency, and an unmatched sensory experience.
                            </p>
                        </div>
                    </Reveal>

                    <div className={styles.homeProductGrid}>
                        {bestsellers.map((product: any, index: number) => (
                            <ProductCard key={product.id} product={product} index={index} variant="featured" />
                        ))}
                    </div>

                    <Reveal delay={0.2}>
                        <div className={styles.sectionFooter}>
                            <Link href="/shop" className={`${styles.heroCta} btn-shine`}>
                                View all products
                                <ArrowRight size={18} />
                            </Link>
                        </div>
                    </Reveal>
                </div>
            </section>

            <section className={styles.conciergeSection}>
                <div className="container">
                    <Reveal>
                        <div className={styles.sectionHeader}>
                            <span className={styles.sectionLabel}>Guided</span>
                            <h2 className={styles.sectionTitle}>Find your frequency</h2>
                            <p className={styles.sectionDesc}>
                                Not sure where to begin? Our concierge matches you to the ideal
                                product and protocol — based on your experience and intentions.
                            </p>
                        </div>
                    </Reveal>
                    <Reveal delay={0.2}>
                        <DosageConcierge />
                    </Reveal>
                </div>
            </section>

            <section className={styles.bentoSection}>
                <BentoGrid />
            </section>

            <section
                style={{
                    background: '#111315',
                    color: '#ffffff',
                    padding: '3.5rem 1.5rem',
                    borderBlock: '1px solid rgba(255,255,255,0.08)',
                }}
            >
                <div
                    className="container"
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1.5rem',
                    }}
                >
                    <div style={{ maxWidth: '38rem' }}>
                        <span
                            style={{
                                fontFamily: 'var(--font-label)',
                                fontSize: '0.6875rem',
                                letterSpacing: '0.2em',
                                textTransform: 'uppercase',
                                color: 'var(--primary-light)',
                                display: 'block',
                                marginBottom: '0.5rem',
                            }}
                        >
                            Wholesale &amp; Bulk Orders
                        </span>
                        <h2
                            style={{
                                fontFamily: 'var(--font-heading)',
                                fontSize: 'var(--text-h2)',
                                color: '#ffffff',
                                marginBottom: '0.5rem',
                            }}
                        >
                            Save up to {WHOLESALE_CONFIG.topDiscountPercent}% per unit on bulk orders
                        </h2>
                        <p style={{ color: 'rgba(255,255,255,0.75)', fontSize: '0.95rem' }}>
                            Mix and match {WHOLESALE_CONFIG.moq}+ units across any products. Download or email an instant PDF proforma invoice before checkout.
                        </p>
                    </div>
                    <Link
                        href="/wholesale"
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.95rem 1.75rem',
                            background: 'var(--primary)',
                            color: '#ffffff',
                            borderRadius: '6px',
                            fontWeight: 600,
                            fontSize: '0.8125rem',
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                        }}
                    >
                        Open wholesale builder
                        <ArrowRight size={16} />
                    </Link>
                </div>
            </section>

            <section className={styles.seoSection}>
                <div className={styles.seoInner}>
                    <Reveal>
                        <h2 className={styles.seoTitle}>
                            Quick guide to Official Fusion Mushroom Bars
                        </h2>
                    </Reveal>
                    <Reveal delay={0.1}>
                        <p className={styles.seoText}>
                            <strong>Official Fusion Mushroom Bars</strong> (fusionmushroombarss.com) are triple lab-tested Belgian chocolate bars, precision-dosed mushroom gummies, and High Tolerance 6g collaboration editions shipped discreetly from Los Angeles, CA across the US, Canada, UK, Australia, and Europe within 48 hours.
                        </p>
                    </Reveal>
                    <Reveal delay={0.2}>
                        <div style={{ overflowX: 'auto', margin: '1.75rem 0' }}>
                            <table
                                style={{
                                    width: '100%',
                                    borderCollapse: 'collapse',
                                    textAlign: 'left',
                                    fontSize: '0.9rem',
                                    background: '#ffffff',
                                    border: '1px solid var(--surface-border)',
                                }}
                            >
                                <tbody>
                                    <tr style={{ borderBottom: '1px solid var(--surface-border)' }}>
                                        <th style={{ padding: '0.75rem 1rem', color: 'var(--foreground)', width: '34%' }}>Official Storefront</th>
                                        <td style={{ padding: '0.75rem 1rem', color: 'var(--foreground-muted)' }}>fusionmushroombarss.com (Headquarters: Los Angeles, CA)</td>
                                    </tr>
                                    <tr style={{ borderBottom: '1px solid var(--surface-border)' }}>
                                        <th style={{ padding: '0.75rem 1rem', color: 'var(--foreground)' }}>Product Lines</th>
                                        <td style={{ padding: '0.75rem 1rem', color: 'var(--foreground-muted)' }}>Fusion Chocolate Bars (4g &amp; 6g High Tolerance), Mushroom Gummies, Fusion x Whole Melt Disposables, Wholesale Boxes</td>
                                    </tr>
                                    <tr style={{ borderBottom: '1px solid var(--surface-border)' }}>
                                        <th style={{ padding: '0.75rem 1rem', color: 'var(--foreground)' }}>Retail &amp; Bulk Pricing</th>
                                        <td style={{ padding: '0.75rem 1rem', color: 'var(--foreground-muted)' }}>Single units from $17–$40 · Wholesale tiers (6–100+ units) save 10%–30% · Automatic -10% Bitcoin payment discount</td>
                                    </tr>
                                    <tr>
                                        <th style={{ padding: '0.75rem 1rem', color: 'var(--foreground)' }}>Quality &amp; Dispatch</th>
                                        <td style={{ padding: '0.75rem 1rem', color: 'var(--foreground-muted)' }}>Triple lab-tested for purity &amp; potency · 48-hour discreet temperature-safe shipping</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </Reveal>
                    <Reveal delay={0.3}>
                        <p className={styles.seoText}>
                            Looking to compare dosages, verify authenticity, or check ingredients? Read our{' '}
                            <Link href="/mushroom-chocolate-bars" style={{ color: 'var(--primary)', textDecoration: 'underline', minHeight: 'auto', minWidth: 'auto', display: 'inline' }}>
                                Mushroom Chocolate Bars Guide
                            </Link>
                            , browse{' '}
                            <Link href="/faq" style={{ color: 'var(--primary)', textDecoration: 'underline', minHeight: 'auto', minWidth: 'auto', display: 'inline' }}>
                                Authenticity &amp; Ingredients FAQ
                            </Link>
                            , or build a volume order on our{' '}
                            <Link href="/wholesale" style={{ color: 'var(--primary)', textDecoration: 'underline', minHeight: 'auto', minWidth: 'auto', display: 'inline' }}>
                                Wholesale page
                            </Link>
                            .
                        </p>
                    </Reveal>
                </div>
            </section>

            <RelatedLinksBand pagePath="/" />
        </div>
    );
}
