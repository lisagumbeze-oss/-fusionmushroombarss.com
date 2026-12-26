import facts from '../../seo/facts.json';
import { WHOLESALE_CONFIG, formatUsd, getUnitPrice } from './wholesale';
import { BITCOIN_DISCOUNT_PERCENT, calculateBitcoinDiscount } from './bitcoin-payment';

export interface QuestionAnswer {
  question: string;
  answer: string;
}

export interface ProductQaInput {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  weight?: string | null;
  dosage?: string | null;
  stock: number;
}

function stableHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h;
}

/**
 * Generates 5 unique, product-specific Q&As grounded strictly in live DB product fields
 * and verified facts from seo/facts.json.
 */
export function buildProductQuestions(product: ProductQaInput): QuestionAnswer[] {
  const shortName = product.name.replace(/\s*[-|].*$/, '').trim() || product.name;
  const bulk6Unit = getUnitPrice(product, WHOLESALE_CONFIG.moq);
  const bulk100Unit = getUnitPrice(product, 100);
  const btcDiscount = calculateBitcoinDiscount(product.price);
  const btcPrice = Number((product.price - btcDiscount).toFixed(2));
  const variant = stableHash(product.slug) % 3;

  const qPrice: QuestionAnswer = {
    question: `How much does ${shortName} cost, and how can I save?`,
    answer: `${shortName} is currently ${formatUsd(product.price)} per unit${
      product.weight ? ` (${product.weight})` : ''
    }. Paying with Bitcoin automatically deducts ${BITCOIN_DISCOUNT_PERCENT}% at checkout (bringing a single unit to ${formatUsd(
      btcPrice
    )}), and ordering ${WHOLESALE_CONFIG.moq}+ mix-and-match units lowers the price to ${formatUsd(
      bulk6Unit
    )}/unit—down to ${formatUsd(bulk100Unit)}/unit at 100+ units.`,
  };

  const qWhere: QuestionAnswer = {
    question: `Where can I buy authentic ${shortName} online?`,
    answer: `You can order authentic ${shortName} directly from ${facts.brand.name} at ${facts.brand.website}. ${facts.shipping.dispatchTime} from our Los Angeles, CA hub, with delivery to ${facts.shipping.areas.join(
      ', '
    )}. ${product.stock > 0 ? `Currently in stock (${product.stock} units available).` : 'Currently out of stock.'}`,
  };

  const qUse: QuestionAnswer = {
    question:
      product.category === 'Vapes'
        ? `How is ${shortName} tested and dispatched?`
        : `How should I dose and store ${shortName}?`,
    answer:
      product.category === 'Vapes'
        ? `${facts.testing.standard}. ${shortName} ships in discreet protective packaging (${facts.shipping.deliveryTime}). Adults 21+ only; store upright at room temperature away from direct heat.`
        : `${product.dosage ? `Recommended guidance: ${product.dosage}. ` : ''}${
            facts.dosage.guidance
          } For storage: ${facts.storage.temperature}.`,
  };

  const qWholesale: QuestionAnswer = {
    question: `Can I buy ${shortName} in bulk or wholesale?`,
    answer: `Yes. Public wholesale pricing for ${shortName} starts at ${facts.wholesale.minOrder}. Tiers: ${facts.wholesale.tiers}. You can also download or email a PDF proforma invoice before checkout on our /wholesale page.`,
  };

  const qAlternates: QuestionAnswer[] = [
    {
      question: `How long does shipping take for ${shortName}?`,
      answer: `Orders dispatch ${facts.shipping.dispatchTime.toLowerCase()}. Estimated transit times are ${facts.shipping.deliveryTime}. ${facts.shipping.freeShipping}.`,
    },
    {
      question: `What if my ${shortName} arrives damaged or melted?`,
      answer: `${facts.returns.damagedReplacement}. ${facts.returns.lostInTransit}.`,
    },
    {
      question: `Is ${shortName} lab tested for potency and purity?`,
      answer: `Yes. ${facts.testing.standard}, ensuring consistent dosing across every ${product.category.toLowerCase()} batch.`,
    },
  ];

  return [qPrice, qWhere, qUse, qWholesale, qAlternates[variant]];
}

/**
 * Generates 5 category/shop-level Q&As from verified facts in seo/facts.json.
 */
export function buildShopQuestions(category?: string): QuestionAnswer[] {
  const scope = category && category !== 'All Products' ? category : 'Fusion Mushroom Bars & Edibles';
  return [
    {
      question: `How do I choose the right ${scope}?`,
      answer: `Start by matching your experience level and preferred format: scored chocolate bars offer easy square-by-square dosing, gummies offer pre-portioned fruit flavors, and 6g High Tolerance editions are crafted for experienced users. ${facts.dosage.guidance}`,
    },
    {
      question: `Where does ${facts.brand.shortName} deliver ${scope}?`,
      answer: `We dispatch ${facts.shipping.dispatchTime.toLowerCase()} from Los Angeles, CA to ${facts.shipping.areas.join(
        ', '
      )}. Standard US transit takes 3–5 business days, Express takes 1–3 business days, and international orders take 7–14 business days.`,
    },
    {
      question: `What payment methods are accepted when ordering ${scope}?`,
      answer: `We accept ${facts.payments.methods.join(
        ', '
      )}. ${facts.payments.minimumRule}. Selecting Bitcoin applies an automatic ${facts.payments.bitcoinDiscount.toLowerCase()}.`,
    },
    {
      question: `How does wholesale bulk pricing work for ${scope}?`,
      answer: `Mix and match any ${facts.wholesale.minOrder} to unlock tiered savings: ${facts.wholesale.tiers}. ${facts.wholesale.proformaInvoice}.`,
    },
    {
      question: `Which orders qualify for free shipping?`,
      answer: `${facts.shipping.freeShipping}. Standard rates are ${facts.shipping.standardRate}.`,
    },
  ];
}
