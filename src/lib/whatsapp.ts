export type WhatsAppMessageType =
  | 'product'
  | 'wholesale'
  | 'category'
  | 'cart'
  | 'order'
  | 'general';

export type WhatsAppLocation =
  | 'product_page'
  | 'product_card'
  | 'product_card_featured'
  | 'cart'
  | 'mini_cart'
  | 'order_confirmation'
  | 'footer'
  | 'contact'
  | 'faq'
  | 'floating';

export interface WhatsAppCartItemRef {
  slug?: string;
  id?: string;
  quantity: number;
}

export interface WhatsAppRedirectParams {
  type: WhatsAppMessageType;
  product?: string;
  variant?: string;
  quantity?: number;
  category?: string;
  orderToken?: string;
  cartItems?: WhatsAppCartItemRef[];
  locale?: string;
}

const MAX_QTY = 9999;
const MAX_CART_ITEMS = 15;

export function buildWhatsAppRedirectHref(params: WhatsAppRedirectParams): string {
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

  if (params.cartItems && params.cartItems.length > 0) {
    const encodedItems = params.cartItems
      .slice(0, MAX_CART_ITEMS)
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

  if (params.locale && params.locale !== 'en') {
    search.set('lang', params.locale);
  }

  return `/go/whatsapp?${search.toString()}`;
}

export function trackWhatsAppClick(payload: {
  location: WhatsAppLocation;
  type: WhatsAppMessageType;
  productId?: string;
  locale?: string;
}): void {
  if (typeof window === 'undefined') return;
  const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof gtag !== 'function') return;

  gtag('event', 'whatsapp_click', {
    location: payload.location,
    type: payload.type,
    ...(payload.productId ? { product_id: payload.productId } : {}),
    locale: payload.locale || 'en',
  });
}
