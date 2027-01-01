import type { Metadata } from 'next';
import { BITCOIN_DISCOUNT_PERCENT } from '@/lib/bitcoin-payment';
import HowToPayCryptoClient from './HowToPayCryptoClient';

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `How to Buy & Pay with Crypto (Save ${BITCOIN_DISCOUNT_PERCENT}%)`,
  description: `Step-by-step guide to buying and paying with Bitcoin (BTC) on Fusion Mushroom Bars via MoonPay, buy.bitcoin.com, or Coinbase. Automatic ${BITCOIN_DISCOUNT_PERCENT}% OFF at checkout.`,
  keywords: [
    'how to pay with crypto',
    'pay with bitcoin fusion mushroom bars',
    'buy bitcoin moonpay',
    'bitcoin discount mushroom chocolate',
    'fusion mushroom bars crypto payment',
  ],
  alternates: {
    canonical: 'https://fusionmushroombarss.com/how-to-pay-with-crypto',
  },
  openGraph: {
    title: `How to Buy & Pay with Crypto (Save ${BITCOIN_DISCOUNT_PERCENT}%) | Fusion Mushroom Bars`,
    description: `Follow our 3-option Bitcoin (BTC) payment guide (MoonPay, buy.bitcoin.com, Coinbase) and receive an automatic ${BITCOIN_DISCOUNT_PERCENT}% OFF your order at checkout.`,
    url: 'https://fusionmushroombarss.com/how-to-pay-with-crypto',
    type: 'article',
  },
};

export default function HowToPayWithCryptoPage() {
  return <HowToPayCryptoClient />;
}
