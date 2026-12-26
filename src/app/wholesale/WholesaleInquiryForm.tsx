'use client';

import React, { useState } from 'react';
import { Send, CheckCircle2, MessageCircle } from 'lucide-react';
import { buildWhatsAppRedirectHref } from '@/lib/whatsapp';
import { useToast } from '@/context/ToastContext';
import styles from './wholesale.module.css';

export default function WholesaleInquiryForm() {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    const fd = new FormData(e.currentTarget);
    const payload = {
      name: fd.get('name'),
      email: fd.get('email'),
      phone: fd.get('phone'),
      company: fd.get('company'),
      productInterest: fd.get('productInterest'),
      estimatedQuantity: fd.get('estimatedQuantity'),
      message: fd.get('message'),
      website: fd.get('website'),
    };
    try {
      const res = await fetch('/api/wholesale/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit inquiry.');
      setSent(true);
      (e.target as HTMLFormElement).reset();
      showToast('Wholesale inquiry received!', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not submit inquiry.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const waUrl = buildWhatsAppRedirectHref({ type: 'wholesale' });

  return (
    <div id="large-order-inquiry" className={styles.inquiryGrid}>
      <div>
        <span className={styles.eyebrow}>Custom volume quotes</span>
        <h2 className={styles.sectionTitle}>Ordering 500+ units or custom mixes?</h2>
        <p className={styles.sectionDesc} style={{ marginBottom: '1.5rem' }}>
          Need recurring distributor supply, custom flavor assortments, or freight shipping? Reach
          out to our wholesale desk directly for tailored pricing and lead times.
        </p>
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.secondaryBtn}
        >
          <MessageCircle size={18} />
          Chat with Wholesale on WhatsApp
        </a>
      </div>

      <form className={styles.inquiryForm} onSubmit={handleSubmit}>
        <div className={styles.formGroup}>
          <label htmlFor="inq-name">Full name *</label>
          <input id="inq-name" name="name" type="text" required placeholder="Your name" />
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="inq-email">Email address *</label>
          <input id="inq-email" name="email" type="email" required placeholder="you@company.com" />
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="inq-phone">Phone / WhatsApp (optional)</label>
          <input id="inq-phone" name="phone" type="tel" placeholder="+1 (555) 000-0000" />
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="inq-product">Products of interest</label>
          <input
            id="inq-product"
            name="productInterest"
            type="text"
            placeholder="e.g. Chocolate Bars, Gummies, Mixed Box"
          />
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="inq-qty">Estimated quantity</label>
          <input id="inq-qty" name="estimatedQuantity" type="text" placeholder="e.g. 200+ units" />
        </div>
        <div className={styles.formGroup}>
          <label htmlFor="inq-msg">Message *</label>
          <textarea
            id="inq-msg"
            name="message"
            rows={4}
            required
            placeholder="Share your preferred products, destination, and timeline..."
          />
        </div>
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          className={styles.srOnly}
          aria-hidden="true"
        />
        <button type="submit" className={styles.primaryBtn} style={{ width: '100%' }} disabled={submitting || sent}>
          {sent ? (
            <>
              <CheckCircle2 size={16} /> Inquiry sent
            </>
          ) : submitting ? (
            'Sending...'
          ) : (
            <>
              <Send size={16} /> Request custom quote
            </>
          )}
        </button>
      </form>
    </div>
  );
}
