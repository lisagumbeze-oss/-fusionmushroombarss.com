'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { BITCOIN_ADDRESS, BITCOIN_DISCOUNT_PERCENT } from '@/lib/bitcoin-payment';
import { buildWhatsAppRedirectHref, trackWhatsAppClick } from '@/lib/whatsapp';
import { useWhatsAppEnabled } from '@/context/WhatsAppContext';
import { useToast } from '@/context/ToastContext';
import { WhatsAppGlyph } from '@/components/WhatsAppButton/WhatsAppButton';
import styles from './how-to-pay-crypto.module.css';

type ProviderKey = 'moonpay' | 'bitcoincom' | 'coinbase';

interface CryptoProviderGuide {
  id: ProviderKey;
  optionLabel: string;
  name: string;
  tagline: string;
  url: string;
  urlLabel: string;
  bestFor: string;
  steps: string[];
}

const SUPPORT_EMAIL = 'sales@fusionmushroombarss.com';

const PROVIDERS: CryptoProviderGuide[] = [
  {
    id: 'moonpay',
    optionLabel: 'Option #1',
    name: 'MoonPay',
    tagline: 'Fast card, Apple Pay & bank-to-Bitcoin checkout in minutes.',
    url: 'https://www.moonpay.com/buy',
    urlLabel: 'Open MoonPay.com',
    bestFor: 'Fastest for first-time buyers',
    steps: [
      `Place your order on fusionmushroombarss.com/checkout and select Bitcoin to automatically receive ${BITCOIN_DISCOUNT_PERCENT}% OFF.`,
      'Copy the exact discounted USD order total and our Fusion Mushroom Bars BTC wallet address shown at checkout and in your confirmation email.',
      'Visit MoonPay.com, select Bitcoin (BTC), and enter your discounted order total in USD.',
      'Paste our Fusion Mushroom Bars Bitcoin wallet address as the destination wallet (double-check every character).',
      'Complete quick verification and pay with your debit/credit card, Apple Pay, or bank transfer.',
      'Once MoonPay shows the status as "Completed", click "I have Paid" on your order confirmation page and email or message us a screenshot with your order reference (#XXXXXX).',
    ],
  },
  {
    id: 'bitcoincom',
    optionLabel: 'Option #2',
    name: 'buy.bitcoin.com',
    tagline: 'Simple direct Bitcoin purchases sent straight to our wallet.',
    url: 'https://buy.bitcoin.com/',
    urlLabel: 'Open buy.bitcoin.com',
    bestFor: 'Direct BTC transfers',
    steps: [
      `Complete checkout on fusionmushroombarss.com selecting Bitcoin (${BITCOIN_DISCOUNT_PERCENT}% discount applied automatically).`,
      'Note your 6-character order reference (#XXXXXX) and copy our receiving BTC wallet address from the confirmation page or email.',
      'Go to buy.bitcoin.com, choose Bitcoin (BTC), and enter your discounted USD order total.',
      'Enter our Fusion Mushroom Bars Bitcoin wallet address as the receiving address.',
      'Follow the on-screen payment prompts to confirm your purchase.',
      'When the transaction status shows "Completed", click "I have Paid" on your confirmation page and send us a screenshot along with your order number.',
    ],
  },
  {
    id: 'coinbase',
    optionLabel: 'Option #3',
    name: 'Coinbase.com',
    tagline: 'Trusted exchange for instant Bitcoin purchases and wallet transfers.',
    url: 'https://www.coinbase.com/',
    urlLabel: 'Open Coinbase.com',
    bestFor: 'Existing crypto wallet users',
    steps: [
      `Place your order on fusionmushroombarss.com/checkout and select Bitcoin to lock in your automatic ${BITCOIN_DISCOUNT_PERCENT}% OFF.`,
      'Sign in to your Coinbase account (or create one) and purchase Bitcoin (BTC) for your discounted USD order amount.',
      'Select "Send & Receive" → "Send" in Coinbase.',
      'Paste the exact Fusion Mushroom Bars BTC wallet address shown at checkout and confirm the send amount.',
      'Review the network fee and click "Send Now" to broadcast the transaction.',
      'Once the transfer is marked "Completed", click "I have Paid" on your confirmation page and share a screenshot with your order reference via email or WhatsApp.',
    ],
  },
];

export default function HowToPayCryptoClient() {
  const [activeProvider, setActiveProvider] = useState<ProviderKey>('moonpay');
  const [copied, setCopied] = useState(false);
  const whatsappEnabled = useWhatsAppEnabled();
  const { showToast } = useToast();

  const currentGuide = PROVIDERS.find((p) => p.id === activeProvider) ?? PROVIDERS[0];
  const whatsappHref = buildWhatsAppRedirectHref({ type: 'general' });
  const emailScreenshotHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    'Bitcoin Payment Screenshot — Fusion Mushroom Bars'
  )}`;

  async function handleCopyAddress() {
    try {
      await navigator.clipboard.writeText(BITCOIN_ADDRESS);
      setCopied(true);
      showToast('Bitcoin wallet address copied', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Could not copy — select and copy manually', 'error');
    }
  }

  function handleWhatsAppClick() {
    trackWhatsAppClick({ location: 'faq', type: 'general' });
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        {/* Hero Banner */}
        <section className={styles.hero}>
          <div className={styles.discountBadge}>
            <Sparkles size={14} aria-hidden="true" />
            <span>Automatic {BITCOIN_DISCOUNT_PERCENT}% OFF · No Coupon Code Needed</span>
          </div>

          <h1 className={styles.heroTitle}>
            How to Buy &amp; Pay with Crypto (Save {BITCOIN_DISCOUNT_PERCENT}%)
          </h1>

          <p className={styles.heroIntro}>
            Paying with <strong>Bitcoin (BTC)</strong> on <strong>Fusion Mushroom Bars</strong>{' '}
            automatically deducts{' '}
            <strong className={styles.heroDiscountHighlight}>
              {BITCOIN_DISCOUNT_PERCENT}% off your USD order total
            </strong>{' '}
            at checkout. Don&apos;t have Bitcoin yet? Follow one of our 3 simple payment options
            below.
          </p>

          <div className={styles.heroActions}>
            <Link href="/shop" className={styles.primaryCta}>
              <span>Shop &amp; Save {BITCOIN_DISCOUNT_PERCENT}%</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>

            {whatsappEnabled && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="nofollow noopener noreferrer"
                onClick={handleWhatsAppClick}
                className={styles.whatsappCta}
              >
                <WhatsAppGlyph className={styles.whatsappIcon} />
                <span>Need Help? Chat on WhatsApp</span>
              </a>
            )}

            <Link href="/contact" className={styles.secondaryCta}>
              <Mail size={16} aria-hidden="true" />
              <span>Contact Support</span>
            </Link>
          </div>
        </section>

        {/* 3 Payment Option Selector Cards */}
        <section className={styles.providersSection} aria-labelledby="provider-selector-heading">
          <p id="provider-selector-heading" className={styles.sectionEyebrow}>
            Payment Instructions — Choose Your Provider
          </p>

          <div className={styles.providersGrid} role="tablist" aria-label="Bitcoin purchase providers">
            {PROVIDERS.map((provider) => {
              const selected = provider.id === activeProvider;
              return (
                <button
                  key={provider.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveProvider(provider.id)}
                  className={`${styles.providerCard} ${selected ? styles.providerCardActive : ''}`}
                >
                  <div>
                    <div className={styles.providerHeader}>
                      <span className={styles.providerOption}>{provider.optionLabel}</span>
                      <span className={styles.providerPill}>{provider.bestFor}</span>
                    </div>
                    <h2 className={styles.providerName}>{provider.name}</h2>
                    <p className={styles.providerTagline}>{provider.tagline}</p>
                  </div>

                  <span className={styles.providerAction}>
                    {selected ? 'Viewing Instructions' : 'View Step-by-Step Guide →'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Step-by-Step Guide Card */}
        <section className={styles.guideCard} aria-live="polite">
          <div className={styles.guideHeader}>
            <div className={styles.guideTitleGroup}>
              <div className={styles.guideIconBox}>
                <Wallet size={22} aria-hidden="true" />
              </div>
              <div>
                <p className={styles.guideEyebrow}>
                  {currentGuide.optionLabel} · Step-by-Step
                </p>
                <h2 className={styles.guideTitle}>How to Pay with {currentGuide.name}</h2>
              </div>
            </div>

            <a
              href={currentGuide.url}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.externalLinkBtn}
            >
              <span>{currentGuide.urlLabel}</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>

          <div className={styles.walletBar}>
            <div className={styles.walletMeta}>
              <span className={styles.walletLabel}>Official Fusion Mushroom Bars BTC Address</span>
              <code className={styles.walletAddress}>{BITCOIN_ADDRESS}</code>
            </div>
            <button type="button" onClick={handleCopyAddress} className={styles.copyBtn}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy BTC Address'}</span>
            </button>
          </div>

          <ol className={styles.stepsList}>
            {currentGuide.steps.map((stepText, idx) => (
              <li key={stepText} className={styles.stepItem}>
                <span className={styles.stepNumber}>{idx + 1}</span>
                <p className={styles.stepText}>{stepText}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Important Final Step Notice */}
        <section className={styles.noticeSection}>
          <div className={styles.noticeInner}>
            <div className={styles.noticeContent}>
              <div className={styles.noticeIconBox}>
                <Camera size={24} aria-hidden="true" />
              </div>
              <div>
                <p className={styles.noticeEyebrow}>Important Final Step</p>
                <h2 className={styles.noticeTitle}>
                  Confirm Payment &amp; Send Your &ldquo;Completed&rdquo; Screenshot
                </h2>
                <p className={styles.noticeDesc}>
                  After sending your BTC transfer, click <strong>&ldquo;I have Paid&rdquo;</strong>{' '}
                  on your order confirmation page and send us a screenshot once the status shows{' '}
                  <strong>&ldquo;Completed&rdquo;</strong> along with your order reference (
                  <code className={styles.orderRefCode}>#XXXXXX</code>) via email ({SUPPORT_EMAIL})
                  {whatsappEnabled ? ' or WhatsApp' : ' or our Contact page'} for priority
                  verification and discreet dispatch.
                </p>
              </div>
            </div>

            <div className={styles.noticeActions}>
              {whatsappEnabled && (
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  onClick={handleWhatsAppClick}
                  className={styles.whatsappCta}
                >
                  <WhatsAppGlyph className={styles.whatsappIcon} />
                  <span>Send via WhatsApp</span>
                </a>
              )}
              <a href={emailScreenshotHref} className={styles.emailNoticeBtn}>
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Email Screenshot</span>
              </a>
            </div>
          </div>
        </section>

        {/* Trust Strip */}
        <div className={styles.trustStrip}>
          <span className={styles.trustItem}>
            <ShieldCheck size={16} className={styles.trustIcon} aria-hidden="true" />
            Automatic {BITCOIN_DISCOUNT_PERCENT}% OFF Bitcoin Orders
          </span>
          <span className={styles.trustItem}>
            <ShieldCheck size={16} className={styles.trustIcon} aria-hidden="true" />
            Bitcoin (BTC) Accepted · USD Checkout
          </span>
          <span className={styles.trustItem}>
            <ShieldCheck size={16} className={styles.trustIcon} aria-hidden="true" />
            48h Discreet Shipping &amp; Email Updates
          </span>
        </div>
      </div>
    </div>
  );
}
