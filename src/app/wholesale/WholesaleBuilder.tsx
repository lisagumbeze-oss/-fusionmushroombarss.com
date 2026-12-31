'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  Download,
  Mail,
  ShoppingCart,
  FileSpreadsheet,
  X,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { useContactChannels } from '@/context/ContactChannelsContext';
import ContactChannelIcons from '@/components/ContactChannels/ContactChannelIcons';
import {
  WHOLESALE_CONFIG,
  WholesaleProductInput,
  calculateWholesaleOrder,
  formatUsd,
  getTierForQty,
  getUnitPrice,
} from '@/lib/wholesale';
import styles from './wholesale.module.css';

interface WholesaleBuilderProps {
  products: WholesaleProductInput[];
  categories: string[];
}

export default function WholesaleBuilder({ products, categories }: WholesaleBuilderProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const { setPageContext } = useContactChannels();

  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [onlySelected, setOnlySelected] = useState(false);
  const [resumeNotice, setResumeNotice] = useState<string | null>(null);

  // Optional buyer details for Proforma PDF
  const [showBuyerFields, setShowBuyerFields] = useState(false);
  const [buyerName, setBuyerName] = useState('');
  const [buyerCompany, setBuyerCompany] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerPo, setBuyerPo] = useState('');

  // Download & Email state
  const [isDownloading, setIsDownloading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailTo, setEmailTo] = useState('');
  const [emailName, setEmailName] = useState('');
  const [emailNotes, setEmailNotes] = useState('');
  const [notifyStore, setNotifyStore] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSentResult, setEmailSentResult] = useState<string | null>(null);

  // Restore selection from /wholesale?invoice={token}
  useEffect(() => {
    const token = searchParams.get('invoice');
    if (!token) return;

    fetch(`/api/wholesale/invoice/${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setResumeNotice(data.error);
          return;
        }
        const restored: Record<string, number> = {};
        for (const item of data.items || []) {
          restored[item.productId] = item.quantity;
        }
        setQuantities(restored);
        const notes: string[] = [`Restored selection from proforma invoice ${data.invoiceNumber}.`];
        if (data.isExpired) notes.push('This quote has expired; live prices are shown.');
        if (data.priceChanged) notes.push('Prices have been recalculated to current rates.');
        if (data.stockAdjusted) notes.push('Some quantities were adjusted to available stock.');
        setResumeNotice(notes.join(' '));
      })
      .catch(() => setResumeNotice('Could not restore invoice selection.'));
  }, [searchParams]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (onlySelected && !(quantities[p.id] > 0)) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          (p.slug || '').toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [products, selectedCategory, search, onlySelected, quantities]);

  const summary = useMemo(() => {
    const entries = products
      .filter((p) => (quantities[p.id] || 0) > 0)
      .map((p) => ({ product: p, quantity: quantities[p.id] }));
    return calculateWholesaleOrder(entries);
  }, [products, quantities]);

  const wholesaleItems = useMemo(
    () =>
      products
        .filter((p) => (quantities[p.id] || 0) > 0)
        .map((p) => ({
          slug: p.slug,
          id: p.id,
          quantity: quantities[p.id],
        })),
    [products, quantities]
  );

  useEffect(() => {
    setPageContext({
      type: 'wholesale',
      cartItems: wholesaleItems.length > 0 ? wholesaleItems : undefined,
      category:
        wholesaleItems.length === 0 && selectedCategory !== 'All'
          ? selectedCategory
          : undefined,
      pagePath: '/wholesale',
      pageTitle: 'Wholesale & Bulk Orders',
    });
    return () => setPageContext(null);
  }, [setPageContext, wholesaleItems, selectedCategory]);

  const setProductQty = (product: WholesaleProductInput, nextRaw: number) => {
    const maxStock = product.stock ?? 999;
    const clamped = Math.max(0, Math.min(maxStock, Math.floor(nextRaw || 0)));
    if (nextRaw > maxStock) {
      showToast(`Only ${maxStock} units of ${product.name} in stock.`, 'error');
    }
    setQuantities((prev) => {
      const next = { ...prev };
      if (clamped <= 0) delete next[product.id];
      else next[product.id] = clamped;
      return next;
    });
  };

  const selectedPayload = summary.lines.map((l) => ({
    productId: l.productId,
    quantity: l.quantity,
  }));

  const isSelectionValid = summary.lines.length > 0 && summary.meetsMoq;

  const pushSelectionToCart = () => {
    for (const line of summary.lines) {
      const prod = products.find((p) => p.id === line.productId);
      if (prod) {
        addToCart(prod as any, line.quantity);
      }
    }
  };

  const handleCheckout = () => {
    if (!isSelectionValid) return;
    pushSelectionToCart();
    router.push('/checkout');
  };

  const handleAddAllToCart = () => {
    if (summary.lines.length === 0) return;
    pushSelectionToCart();
    showToast(`Added ${summary.totalUnits} units to your cart.`, 'success');
  };

  const handleDownloadInvoice = async (format: 'pdf' | 'csv' = 'pdf') => {
    if (!isSelectionValid) return;
    setIsDownloading(true);
    setStatusMessage(`Generating proforma ${format.toUpperCase()}...`);
    try {
      const res = await fetch('/api/wholesale/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format,
          items: selectedPayload,
          buyer: {
            name: buyerName,
            company: buyerCompany,
            address: buyerAddress,
            poNumber: buyerPo,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to generate invoice');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const disp = res.headers.get('Content-Disposition') || '';
      const match = disp.match(/filename="([^"]+)"/);
      const filename = match?.[1] || `Proforma-Invoice.${format}`;

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);

      setStatusMessage(`Downloaded ${filename}`);
      showToast('Proforma invoice downloaded.', 'success');
    } catch (e: any) {
      setStatusMessage(e.message || 'Download failed.');
      showToast(e.message || 'Failed to download invoice.', 'error');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSendInvoiceEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSelectionValid || !emailTo.trim()) return;
    setIsSendingEmail(true);
    setEmailSentResult(null);
    try {
      const res = await fetch('/api/wholesale/invoice/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: emailTo.trim(),
          name: emailName.trim(),
          notes: emailNotes.trim(),
          notifyStore,
          website: honeypot,
          items: selectedPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send invoice email.');
      }
      const msg = `Invoice ${data.invoiceNumber} sent to ${data.sentTo}`;
      setEmailSentResult(msg);
      setStatusMessage(msg);
      showToast(msg, 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not email invoice.', 'error');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const progressFraction = summary.nextTier
    ? Math.min(1, summary.totalUnits / summary.nextTier.tier.minQty)
    : 1;

  return (
    <div id="bulk-builder">
      {resumeNotice && (
        <div className={styles.noticeBanner} role="status">
          {resumeNotice}
        </div>
      )}

      <div className={styles.builderLayout}>
        <div>
          <div className={styles.controlsRow}>
            <input
              type="search"
              className={styles.searchInput}
              placeholder="Search products, flavors, or SKUs..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search wholesale products"
            />
            <select
              className={styles.selectInput}
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Filter by category"
            >
              <option value="All">All categories ({products.length})</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => setOnlySelected((v) => !v)}
            >
              {onlySelected ? 'Show all' : `Selected (${summary.lines.length})`}
            </button>
          </div>

          <div className={styles.productTableWrap}>
            {filteredProducts.length === 0 ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                No matching products found.
              </div>
            ) : (
              filteredProducts.map((product) => {
                const qty = quantities[product.id] || 0;
                const effectiveCount = Math.max(summary.totalUnits, qty);
                const unitPrice = getUnitPrice(product, effectiveCount);
                const appliedTier = getTierForQty(effectiveCount, product);
                const lineTotal = unitPrice * qty;

                return (
                  <div
                    key={product.id}
                    className={`${styles.productRow} ${qty > 0 ? styles.productRowSelected : ''}`}
                  >
                    <img
                      src={product.image || '/images/hero-fusion.png'}
                      alt={product.name}
                      width={52}
                      height={52}
                      loading="lazy"
                      className={styles.productThumb}
                    />
                    <div>
                      <div className={styles.productTitle}>{product.name}</div>
                      <div className={styles.productMeta}>
                        {product.category}
                        {product.weight ? ` · ${product.weight}` : ''}
                        {product.stock != null ? ` · ${product.stock} in stock` : ''}
                      </div>
                    </div>
                    <div className={styles.priceCol}>
                      <span className={styles.unitPrice}>{formatUsd(unitPrice)}</span>
                      {appliedTier.discountPercent > 0 && (
                        <span className={styles.retailStrike}>{formatUsd(product.price)}</span>
                      )}
                    </div>
                    <div className={styles.qtyStepper}>
                      <button
                        type="button"
                        className={styles.qtyBtn}
                        aria-label={`Decrease quantity for ${product.name}`}
                        onClick={() => setProductQty(product, qty - 1)}
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={product.stock ?? 999}
                        value={qty}
                        onChange={(e) => setProductQty(product, parseInt(e.target.value, 10) || 0)}
                        className={styles.qtyInput}
                        aria-label={`Quantity for ${product.name}`}
                      />
                      <button
                        type="button"
                        className={styles.qtyBtn}
                        aria-label={`Increase quantity for ${product.name}`}
                        onClick={() => setProductQty(product, qty + 1)}
                      >
                        +
                      </button>
                    </div>
                    <div className={styles.lineTotal}>
                      {qty > 0 ? formatUsd(lineTotal) : '—'}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sticky Order Summary */}
        <aside className={styles.summaryCard} aria-live="polite">
          <h3 className={styles.summaryTitle}>Bulk order summary</h3>

          <div className={styles.nudgeBox}>
            {summary.totalUnits === 0 ? (
              <span>
                Select at least <strong>{WHOLESALE_CONFIG.moq} units</strong> (mix &amp; match any
                products) to unlock <strong>10%–{WHOLESALE_CONFIG.topDiscountPercent}% off</strong>.
              </span>
            ) : summary.nextTier ? (
              <span>
                Add <strong>{summary.nextTier.unitsNeeded} more unit{summary.nextTier.unitsNeeded === 1 ? '' : 's'}</strong>{' '}
                to unlock <strong>{summary.nextTier.tier.name} ({summary.nextTier.tier.discountPercent}% off)</strong>.
              </span>
            ) : (
              <span>
                <strong>Top tier unlocked!</strong> You are receiving our maximum{' '}
                <strong>{WHOLESALE_CONFIG.topDiscountPercent}%</strong> bulk discount + free shipping.
              </span>
            )}
            <div className={styles.progressTrack}>
              <div
                className={styles.progressFill}
                style={{ transform: `scaleX(${progressFraction})` }}
              />
            </div>
          </div>

          <div className={styles.summaryRow}>
            <span>Selected units</span>
            <strong>
              {summary.totalUnits} ({summary.appliedTier.name})
            </strong>
          </div>
          <div className={styles.summaryRow}>
            <span>Retail subtotal</span>
            <span>{formatUsd(summary.retailSubtotal)}</span>
          </div>
          <div className={`${styles.summaryRow} ${styles.summarySavings}`}>
            <span>Wholesale savings</span>
            <span>−{formatUsd(summary.tierSavings)}</span>
          </div>
          <div className={styles.summaryRow}>
            <span>Estimated shipping</span>
            <span>
              {summary.totalUnits === 0
                ? '—'
                : summary.freeShippingUnlocked
                ? 'FREE'
                : formatUsd(summary.estimatedShipping || 15)}
            </span>
          </div>

          <div className={styles.summaryTotal}>
            <span>Estimated total</span>
            <span>{formatUsd(summary.grandTotal)}</span>
          </div>

          <button
            type="button"
            className={styles.buyerToggle}
            onClick={() => setShowBuyerFields((v) => !v)}
          >
            {showBuyerFields ? 'Hide invoice buyer details' : '+ Add company / PO details to invoice'}
          </button>

          {showBuyerFields && (
            <div className={styles.buyerFields}>
              <input
                type="text"
                placeholder="Buyer name (optional)"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
              />
              <input
                type="text"
                placeholder="Company name (optional)"
                value={buyerCompany}
                onChange={(e) => setBuyerCompany(e.target.value)}
              />
              <input
                type="text"
                placeholder="Delivery address (optional)"
                value={buyerAddress}
                onChange={(e) => setBuyerAddress(e.target.value)}
              />
              <input
                type="text"
                placeholder="Purchase Order # (optional)"
                value={buyerPo}
                onChange={(e) => setBuyerPo(e.target.value)}
              />
            </div>
          )}

          {!isSelectionValid && (
            <p style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
              Select at least {WHOLESALE_CONFIG.moq} units to checkout or create your proforma invoice.
            </p>
          )}

          <div className={styles.summaryActions}>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={!isSelectionValid}
              onClick={handleCheckout}
            >
              Checkout
              <ArrowRight size={16} />
            </button>

            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!isSelectionValid || isDownloading}
              onClick={() => handleDownloadInvoice('pdf')}
            >
              {isDownloading ? <Loader2 size={16} /> : <Download size={16} />}
              Download your invoice
            </button>

            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!isSelectionValid}
              onClick={() => {
                setEmailSentResult(null);
                setEmailModalOpen(true);
              }}
            >
              <Mail size={16} />
              Send invoice by email
            </button>

            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={summary.lines.length === 0}
              onClick={handleAddAllToCart}
            >
              <ShoppingCart size={16} />
              Add all to cart
            </button>

            {isSelectionValid && (
              <button
                type="button"
                className={styles.csvLinkBtn}
                disabled={isDownloading}
                onClick={() => handleDownloadInvoice('csv')}
              >
                <FileSpreadsheet size={14} style={{ display: 'inline', marginRight: 4 }} />
                Export items as Excel / CSV
              </button>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.65rem',
                marginTop: '0.5rem',
                paddingTop: '0.75rem',
                borderTop: '1px solid var(--surface-border)',
              }}
            >
              <span style={{ fontSize: '0.8rem', color: 'var(--foreground-muted)' }}>
                Ask about this bulk quote
              </span>
              <ContactChannelIcons
                type="wholesale"
                location="wholesale"
                cartItems={wholesaleItems.length > 0 ? wholesaleItems : undefined}
                category={
                  wholesaleItems.length === 0 && selectedCategory !== 'All'
                    ? selectedCategory
                    : undefined
                }
                size="compact"
              />
            </div>
          </div>

          <div className={styles.srOnly} aria-live="polite">
            {statusMessage}
          </div>
        </aside>
      </div>

      {/* Send Invoice by Email Modal */}
      {emailModalOpen && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="email-invoice-title"
          onClick={() => setEmailModalOpen(false)}
        >
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 id="email-invoice-title" style={{ fontSize: '1.35rem' }}>
                Send proforma invoice by email
              </h3>
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                aria-label="Close dialog"
                style={{ background: 'none', color: 'var(--foreground)' }}
              >
                <X size={20} />
              </button>
            </div>

            {emailSentResult ? (
              <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                <CheckCircle2 size={36} style={{ color: 'var(--success)', margin: '0 auto 0.75rem' }} />
                <p style={{ fontWeight: 600, marginBottom: '0.5rem' }}>{emailSentResult}</p>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
                  Check your inbox for the PDF proforma invoice and your direct resume-order link.
                </p>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => setEmailModalOpen(false)}
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleSendInvoiceEmail}>
                <div className={styles.formGroup}>
                  <label htmlFor="invoice-email">Email address *</label>
                  <input
                    id="invoice-email"
                    type="email"
                    required
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                    placeholder="you@company.com"
                  />
                </div>
                <div className={styles.formGroup}>
                  <label htmlFor="invoice-name">Your name (optional)</label>
                  <input
                    id="invoice-name"
                    type="text"
                    value={emailName}
                    onChange={(e) => setEmailName(e.target.value)}
                    placeholder="Alex Rivera"
                  />
                </div>
                <div className={styles.formGroup}>
                  <label htmlFor="invoice-notes">Notes (optional)</label>
                  <textarea
                    id="invoice-notes"
                    rows={2}
                    value={emailNotes}
                    onChange={(e) => setEmailNotes(e.target.value)}
                    placeholder="Delivery timeline or special instructions..."
                  />
                </div>
                {/* Honeypot */}
                <input
                  type="text"
                  name="website"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  className={styles.srOnly}
                  aria-hidden="true"
                />
                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={notifyStore}
                    onChange={(e) => setNotifyStore(e.target.checked)}
                    style={{ width: 'auto', marginTop: 3 }}
                  />
                  <span>
                    Send a copy of this request to {WHOLESALE_CONFIG.seller.brandName} so they can
                    contact me about this order.
                  </span>
                </label>
                <button
                  type="submit"
                  className={styles.primaryBtn}
                  style={{ width: '100%' }}
                  disabled={isSendingEmail}
                >
                  {isSendingEmail ? 'Sending invoice...' : 'Email Proforma PDF'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
