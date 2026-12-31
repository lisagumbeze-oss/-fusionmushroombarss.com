'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { useContactChannels } from '@/context/ContactChannelsContext';
import ContactChannelIcons from '@/components/ContactChannels/ContactChannelIcons';
import ProductStockStatus from '@/components/ProductStockStatus/ProductStockStatus';
import {
    WHOLESALE_TIERS,
    formatUsd,
    getNextTier,
    getTierForQty,
    getUnitPrice,
} from '@/lib/wholesale';
import styles from './product.module.css';
export default function AddToCartSection({ product }: { product: any }) {
    const [quantity, setQuantity] = useState(1);
    const { addToCart } = useCart();
    const { showToast } = useToast();
    const { setPageContext } = useContactChannels();
    const [added, setAdded] = useState(false);

    const [isSubscribing, setIsSubscribing] = useState(false);

    useEffect(() => {
        setPageContext({
            type: 'product',
            product: product.slug || product.id,
            productName: product.name,
            category: product.category,
            variant: isSubscribing ? 'subscribe' : undefined,
            quantity,
        });
        return () => setPageContext(null);
    }, [setPageContext, product.slug, product.id, product.name, product.category, isSubscribing, quantity]);

    const handleAddToCart = () => {
        const finalProduct = isSubscribing ? { ...product, price: product.price * 0.85 } : product;
        addToCart(finalProduct, quantity);
        showToast(`${quantity}x ${product.name} ${isSubscribing ? '(Subscribed)' : ''} added to cart!`, 'success');
        setAdded(true);
        setTimeout(() => setAdded(false), 2000);
    };

    return (
        <div className={styles.purchaseFlow}>
            {product.isSubscribable && (
                <div className={styles.subOptions}>
                    <button
                        type="button"
                        className={`${styles.subOption} ${!isSubscribing ? styles.activeSub : ''}`}
                        onClick={() => setIsSubscribing(false)}
                    >
                        <div className={styles.radio} />
                        <div className={styles.subText}>
                            <span>One-time purchase</span>
                            <strong>${product.price.toFixed(2)}</strong>
                        </div>
                    </button>
                    <button
                        type="button"
                        className={`${styles.subOption} ${isSubscribing ? styles.activeSub : ''}`}
                        onClick={() => setIsSubscribing(true)}
                    >
                        <div className={styles.radio} />
                        <div className={styles.subText}>
                            <span>Subscribe & Save (15%)</span>
                            <strong>${(product.price * 0.85).toFixed(2)}</strong>
                        </div>
                    </button>
                </div>
            )}

            <ProductStockStatus stock={product.stock} align="left" className={styles.stockStatus} />

            {/* Live Bulk Tier Table */}
            {(() => {
                const activeTier = getTierForQty(quantity, product);
                const unitPrice = getUnitPrice(product, quantity);
                const nextTier = getNextTier(product, quantity);
                const lineTotal = unitPrice * quantity;
                const savings = Math.max(0, (product.price - unitPrice) * quantity);
                return (
                    <div
                        style={{
                            border: '1px solid var(--surface-border-strong)',
                            borderRadius: '10px',
                            padding: '1rem',
                            marginBottom: '1rem',
                            background: 'var(--surface)',
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: '0.65rem',
                            }}
                        >
                            <span
                                style={{
                                    fontFamily: 'var(--font-label)',
                                    fontSize: '0.6875rem',
                                    letterSpacing: '0.14em',
                                    textTransform: 'uppercase',
                                    color: 'var(--primary)',
                                }}
                            >
                                Bulk tier pricing (mix &amp; match)
                            </span>
                            <Link
                                href="/wholesale"
                                style={{
                                    fontSize: '0.75rem',
                                    color: 'var(--primary-dark)',
                                    textDecoration: 'underline',
                                    minHeight: 'auto',
                                    minWidth: 'auto',
                                }}
                            >
                                Full bulk builder
                            </Link>
                        </div>

                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(3, 1fr)',
                                gap: '0.45rem',
                                marginBottom: '0.75rem',
                            }}
                        >
                            {WHOLESALE_TIERS.filter((t) => t.discountPercent > 0).map((t) => {
                                const isActive = activeTier.id === t.id;
                                const tUnit = getUnitPrice(product, t.minQty);
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setQuantity(t.minQty)}
                                        style={{
                                            padding: '0.5rem 0.45rem',
                                            borderRadius: '6px',
                                            border: isActive
                                                ? '1.5px solid var(--primary)'
                                                : '1px solid var(--surface-border)',
                                            background: isActive ? '#111315' : '#ffffff',
                                            color: isActive ? '#ffffff' : 'var(--foreground)',
                                            textAlign: 'left',
                                            minHeight: '44px',
                                        }}
                                    >
                                        <div style={{ fontSize: '0.7rem', opacity: 0.78 }}>
                                            {t.minQty}+ units · -{t.discountPercent}%
                                        </div>
                                        <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                                            {formatUsd(tUnit)}/ea
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontSize: '0.82rem',
                                color: 'var(--foreground-muted)',
                            }}
                            aria-live="polite"
                        >
                            <span>
                                {nextTier
                                    ? `Add ${nextTier.unitsNeeded} more to unlock ${nextTier.tier.discountPercent}% off`
                                    : 'Maximum 30% bulk tier active'}
                            </span>
                            <strong style={{ color: 'var(--foreground)' }}>
                                {formatUsd(lineTotal)}
                                {savings > 0 ? ` (Save ${formatUsd(savings)})` : ''}
                            </strong>
                        </div>
                    </div>
                );
            })()}

            <div className={styles.quantity}>
                <button type="button" onClick={() => setQuantity(Math.max(1, quantity - 1))}>-</button>
                <input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
                    min={1}
                />
                <button type="button" onClick={() => setQuantity(quantity + 1)}>+</button>
            </div>

            <div className={styles.ctaRow} style={{ gridTemplateColumns: '1fr' }}>
                <button
                    type="button"
                    className={`${styles.addToCartBtn} btn-shine ${added ? styles.added : ''}`}
                    onClick={handleAddToCart}
                >
                    {added ? 'Added to cart ✓' : 'Add to cart'}
                </button>
            </div>

            <div style={{ marginTop: '0.75rem' }}>
                <ContactChannelIcons
                    type="product"
                    location="product_page"
                    productSlug={product.slug || product.id}
                    productName={product.name}
                    category={product.category}
                    variant={isSubscribing ? 'subscribe' : undefined}
                    quantity={quantity}
                    size="detail"
                    caption="Ask about this product"
                />
            </div>

            <div style={{ marginTop: '0.75rem', textAlign: 'center' }}>
                <Link
                    href="/wholesale#large-order-inquiry"
                    style={{
                        fontSize: '0.8rem',
                        color: 'var(--text-muted)',
                        textDecoration: 'underline',
                        minHeight: 'auto',
                        minWidth: 'auto',
                    }}
                >
                    Ordering 500+ units? Request a custom wholesale quote
                </Link>
            </div>
        </div>
    );
}
