export const BITCOIN_PAYMENT_ID = 'BITCOIN';

export const BITCOIN_ADDRESS = '1CED26bTSz4JVWzrQCe3vCoxYfAwj95bFN';

export const BITCOIN_DISCOUNT_PERCENT = 10;

export const FULL_PAYMENT_METHODS_MIN_TOTAL = 100;

export const BITCOIN_PAYMENT_METHOD = {
  id: BITCOIN_PAYMENT_ID,
  name: 'Bitcoin',
  details: `BTC: ${BITCOIN_ADDRESS}`,
  instructions:
    '10% Bitcoin discount applied automatically! Send the exact discounted order total in BTC to the address above. After sending, click "I have Paid" on the confirmation page so we can verify your payment.',
  isActive: true,
};

export function isBitcoinPaymentMethod(paymentMethodId?: string | null) {
  return paymentMethodId === BITCOIN_PAYMENT_ID;
}

export function calculateBitcoinDiscount(amount: number): number {
  const safe = Math.max(0, Number(amount) || 0);
  const cents = Math.round(safe * 100);
  const discountCents = Math.round((cents * BITCOIN_DISCOUNT_PERCENT) / 100);
  return Number((discountCents / 100).toFixed(2));
}

export function allowsAllPaymentMethods(totalAmount: number) {
  return totalAmount >= FULL_PAYMENT_METHODS_MIN_TOTAL;
}
