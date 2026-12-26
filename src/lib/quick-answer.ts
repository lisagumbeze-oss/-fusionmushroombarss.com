import { formatUsd, getUnitPrice, WHOLESALE_CONFIG } from './wholesale';
import { BITCOIN_DISCOUNT_PERCENT } from './bitcoin-payment';

export interface QuickAnswerEntry {
  id: string;
  question: string;
  answer: string;
  linkHref?: string;
  linkLabel?: string;
}

export const STATIC_QUICK_ANSWERS: Record<string, QuickAnswerEntry> = {
  '/': {
    id: 'home',
    question: 'What is Official Fusion Mushroom Bars and where can you order authentic products?',
    answer:
      'Official Fusion Mushroom Bars (fusionmushroombarss.com) is a Los Angeles-based direct storefront offering triple lab-tested Belgian mushroom chocolate bars, precision-dosed gummies, and Fusion x Whole Melt disposables. Orders dispatch discreetly within 48 hours across the US, Canada, UK, Australia, and Europe, with automatic 10% Bitcoin discounts and public wholesale tiers starting at 6 units.',
    linkHref: '/shop',
    linkLabel: 'Browse fusion chocolate bars.',
  },
  '/shop': {
    id: 'shop',
    question: 'Which Fusion Mushroom Bars should you choose and how does pricing work?',
    answer:
      'Choose scored Belgian chocolate bars for flexible square-by-square dosing, fruit gummies for pre-portioned servings, or 6g High Tolerance bars for experienced consumers. All 85 active products are triple lab-tested, ship discreetly within 48 hours, and qualify for automatic 10% Bitcoin discounts plus mix-and-match wholesale savings of 10% to 30% on 6+ units.',
    linkHref: '/wholesale',
    linkLabel: 'See wholesale tiers.',
  },
  '/wholesale': {
    id: 'wholesale',
    question: 'How do you order Fusion Mushroom Bars in bulk with wholesale pricing?',
    answer:
      'Select any 6 or more mix-and-match units in the Fusion Mushroom Bars bulk order builder to unlock public wholesale discounts automatically: 10% off at 6–11 units, 15% off at 12–24, 20% off plus free priority shipping at 25–49, 25% off at 50–99, and 30% off at 100+ units. Download or email a PDF proforma invoice before checkout.',
    linkHref: '#bulk-builder',
    linkLabel: 'Start building your order.',
  },
  '/deals': {
    id: 'deals',
    question: 'What seasonal deals and discounts are available at Fusion Mushroom Bars?',
    answer:
      'Fusion Mushroom Bars offers automatic seasonal Spend & Save discounts in the cart ($15 off $120+ and $35 off $220+ during the Winter Reset through January 7, 2027 PST), lowered $200+ free priority shipping, public 10%–30% wholesale tiers on 6+ units, and an automatic 10% discount when paying with Bitcoin.',
    linkHref: '/shop',
    linkLabel: 'Shop eligible products.',
  },
  '/faq': {
    id: 'faq',
    question: 'Are Fusion Mushroom Bars real, lab-tested, and shipped discreetly?',
    answer:
      'Yes. Authentic Fusion Mushroom Bars ordered directly from fusionmushroombarss.com are triple lab-tested for purity and consistent potency, stored at 60°F–70°F, and dispatched discreetly within 48 hours to the US, Canada, UK, Australia, and Europe. Damaged or melted orders are replaced when reported with a photo within 24 hours.',
    linkHref: '/buy-shroom-bars',
    linkLabel: 'Read the authenticity guide.',
  },
  '/about': {
    id: 'about',
    question: 'Who is Official Fusion Mushroom Bars and how are products made?',
    answer:
      'Official Fusion Mushroom Bars operates from Los Angeles, California, crafting gourmet Belgian couverture chocolate bars, botanical mushroom gummies, and small-batch disposables. Every batch undergoes triple laboratory verification for purity and dosage consistency, backed by 24/7 digital customer support and discreet temperature-conscious fulfillment.',
    linkHref: '/shop',
    linkLabel: 'Explore the collection.',
  },
  '/contact': {
    id: 'contact',
    question: 'How can you contact Official Fusion Mushroom Bars support?',
    answer:
      'You can reach Official Fusion Mushroom Bars 24/7 by emailing sales@fusionmushroombarss.com, submitting the inquiry form on this page, or messaging our WhatsApp support desk. Our headquarters are located at 6736 S Sherbourne Dr, Los Angeles, CA 90056, USA, with prompt responses for order tracking, wholesale quotes, and damaged-item replacements.',
    linkHref: '/faq',
    linkLabel: 'Check common answers first.',
  },
  '/blog': {
    id: 'blog',
    question: 'What topics are covered in the Fusion Mushroom Bars editorial journal?',
    answer:
      'The Fusion Mushroom Bars journal publishes educational guides on microdosing protocols, mushroom chocolate dosage comparisons (4g and 6g editions), ingredient breakdowns, authenticity verification, and safe storage practices. Every article is written for adults 21+ seeking clear, structured product and dosing information.',
    linkHref: '/mushroom-chocolate-bars',
    linkLabel: 'Read the complete chocolate guide.',
  },
  '/mushroom-chocolate-bars': {
    id: 'guide-chocolate',
    question: 'What are Fusion Mushroom Chocolate Bars and how do you dose them?',
    answer:
      'Fusion Mushroom Chocolate Bars combine triple lab-tested mushroom extract with Belgian couverture chocolate in evenly scored squares for measured portions. Microdosers typically begin with 1 square (approximately 0.1g–0.3g equivalent) and wait 60–90 minutes before taking more, while experienced adults choose 2–4 squares or 6g High Tolerance bars.',
    linkHref: '/shop?category=Chocolate%20Bars',
    linkLabel: 'Browse chocolate bars.',
  },
  '/buy-shroom-bars': {
    id: 'guide-buy',
    question: 'Where can you safely buy authentic Fusion Mushroom Bars online?',
    answer:
      'Purchase authentic Fusion Mushroom Bars directly from the official storefront at fusionmushroombarss.com to avoid counterfeit look-alike sites. Orders under $100 check out via Bitcoin (with an automatic 10% discount), while orders of $100+ unlock Zelle, CashApp, Apple Cash, Venmo, and Chime with discreet 48-hour dispatch.',
    linkHref: '/shop',
    linkLabel: 'Shop authentic Fusion bars.',
  },
  '/microdosing-chocolate': {
    id: 'guide-microdosing',
    question: 'How does microdosing with Fusion Mushroom Chocolate work?',
    answer:
      'Microdosing with Fusion Mushroom Chocolate involves taking a sub-perceptual portion—typically 1 scored square (0.1g–0.3g equivalent)—on a structured schedule such as the Fadiman protocol (one day on, two days off) or Stamets stack. Evenly infused Belgian chocolate bars help maintain consistent daily portions when stored between 60°F and 70°F.',
    linkHref: '/shop',
    linkLabel: 'Explore scored chocolate bars.',
  },
  '/neau-tropics': {
    id: 'guide-neau',
    question: 'What are Neau Tropics mushroom chocolates and how do they compare to Fusion?',
    answer:
      'Neau Tropics mushroom chocolates are artisanal 4g Belgian chocolate bars and fruit gummies known for boutique flavor pairings and triple lab-tested potency. Available directly through Official Fusion Mushroom Bars, Neau Tropics products qualify for the same 48-hour discreet shipping, 10% Bitcoin checkout discount, and mix-and-match wholesale pricing.',
    linkHref: '/shop',
    linkLabel: 'View Neau Tropics in the shop.',
  },
};

export function buildProductQuickAnswer(product: {
  id: string;
  slug: string;
  name: string;
  category: string;
  price: number;
  weight?: string | null;
  stock: number;
}): QuickAnswerEntry {
  const shortName = product.name.replace(/\s*[-|].*$/, '').trim() || product.name;
  const bulkUnit = getUnitPrice(product, WHOLESALE_CONFIG.moq);
  return {
    id: `product-${product.slug}`,
    question: `What is ${shortName} and where can you order it online?`,
    answer: `${shortName} is a triple lab-tested ${product.category.toLowerCase()} product${
      product.weight ? ` (${product.weight})` : ''
    } available directly from Official Fusion Mushroom Bars at ${formatUsd(
      product.price
    )} per unit (${product.stock > 0 ? 'in stock' : 'currently out of stock'}). Orders dispatch discreetly within 48 hours, include an automatic ${BITCOIN_DISCOUNT_PERCENT}% Bitcoin checkout discount, and drop to ${formatUsd(
      bulkUnit
    )}/unit at 6+ mix-and-match units.`,
    linkHref: '/wholesale',
    linkLabel: 'See bulk tier pricing.',
  };
}

export function buildBlogQuickAnswer(post: {
  slug: string;
  title: string;
  category?: string | null;
  excerpt?: string | null;
}): QuickAnswerEntry {
  const cleanTitle = post.title.replace(/\?+$/, '').trim();
  const baseSummary = (post.excerpt || '')
    .replace(/\s+/g, ' ')
    .trim();
  const answer = baseSummary
    ? `${baseSummary} Published by Official Fusion Mushroom Bars (fusionmushroombarss.com), this ${
        post.category || 'editorial'
      } guide covers verified product standards, practical dosing context for adults 21+, and safe direct ordering details.`
    : `This ${
        post.category || 'editorial'
      } guide from Official Fusion Mushroom Bars explains ${cleanTitle} with verified product facts, dosing context for adults 21+, and direct sourcing standards from our Los Angeles hub.`;

  return {
    id: `blog-${post.slug}`,
    question: `What does "${cleanTitle}" cover?`,
    answer,
    linkHref: '/shop',
    linkLabel: 'Explore authentic Fusion products.',
  };
}
