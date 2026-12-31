export type ContactChannel = 'whatsapp' | 'telegram';

export type ContactMessageType =
  | 'product'
  | 'wholesale'
  | 'category'
  | 'cart'
  | 'order'
  | 'general';

export type ContactLocation =
  | 'product_page'
  | 'shop_card'
  | 'product_card'
  | 'product_card_featured'
  | 'dock'
  | 'floating'
  | 'cart'
  | 'mini_cart'
  | 'contact_page'
  | 'contact'
  | 'wholesale'
  | 'order'
  | 'order_confirmation'
  | 'footer'
  | 'faq'
  | 'not_found'
  | 'empty_search'
  | 'email';

export type ContactIconStyle = 'brand' | 'mono' | 'themed';

export interface ContactChannelsPublicConfig {
  enabled: boolean;
  whatsappEnabled: boolean;
  telegramEnabled: boolean;
  dock: {
    side: 'left' | 'right';
    backToTop: boolean;
    showAfterScrollPx: number;
  };
  iconStyle: ContactIconStyle;
  excludePages: string[];
  telegramClipboardFallback: boolean;
}

export interface ContactItemRef {
  slug?: string;
  id?: string;
  quantity: number;
}

export interface ContactRedirectParams {
  type: ContactMessageType;
  product?: string;
  variant?: string;
  quantity?: number;
  category?: string;
  orderToken?: string;
  cartItems?: ContactItemRef[];
  invoiceNumber?: string;
  pagePath?: string;
  pageTitle?: string;
  locale?: string;
}

const MAX_QTY = 9999;
const MAX_ITEMS = 15;

export function buildContactHref(
  channel: ContactChannel,
  params: ContactRedirectParams
): string {
  const search = new URLSearchParams();
  search.set('type', params.type);

  if (params.product) {
    search.set('p', params.product);
  }

  if (params.variant) {
    search.set('v', params.variant);
  }

  if (typeof params.quantity === 'number' && Number.isFinite(params.quantity)) {
    const qty = Math.min(MAX_QTY, Math.max(1, Math.floor(params.quantity)));
    if (qty > 1) {
      search.set('q', String(qty));
    }
  }

  if (params.category) {
    search.set('c', params.category);
  }

  if (params.orderToken) {
    search.set('o', params.orderToken);
  }

  if (params.invoiceNumber) {
    search.set('inv', params.invoiceNumber.slice(0, 40));
  }

  if (params.cartItems && params.cartItems.length > 0) {
    const encodedItems = params.cartItems
      .slice(0, MAX_ITEMS)
      .map((item) => {
        const ref = (item.slug || item.id || '').trim();
        const qty = Math.min(MAX_QTY, Math.max(1, Math.floor(item.quantity || 1)));
        return ref ? `${ref}:${qty}` : null;
      })
      .filter(Boolean)
      .join(',');

    if (encodedItems) {
      search.set('items', encodedItems);
    }
  }

  if (params.pagePath && params.pagePath.startsWith('/')) {
    search.set('page', params.pagePath.slice(0, 160));
  }

  if (params.pageTitle) {
    search.set('title', params.pageTitle.trim().slice(0, 120));
  }

  if (params.locale && params.locale !== 'en') {
    search.set('lang', params.locale.slice(0, 10));
  }

  return `/contact/${channel}?${search.toString()}`;
}

export function trackContactClick(payload: {
  channel: ContactChannel;
  location: ContactLocation;
  productId?: string;
  category?: string;
  pageType?: ContactMessageType | string;
  locale?: string;
}): void {
  if (typeof window === 'undefined') return;
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== 'function') return;

  gtag('event', 'contact_click', {
    channel: payload.channel,
    location: payload.location,
    ...(payload.productId ? { product_id: payload.productId } : {}),
    ...(payload.category ? { category: payload.category } : {}),
    ...(payload.pageType ? { page_type: payload.pageType } : {}),
    locale: payload.locale || 'en',
  });
}
