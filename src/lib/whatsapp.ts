import {
  buildContactHref,
  trackContactClick,
  type ContactItemRef,
  type ContactLocation,
  type ContactMessageType,
} from './contact-channels';

export type WhatsAppMessageType = ContactMessageType;
export type WhatsAppLocation = ContactLocation;
export type WhatsAppCartItemRef = ContactItemRef;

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

export function buildWhatsAppRedirectHref(params: WhatsAppRedirectParams): string {
  return buildContactHref('whatsapp', params);
}

export function trackWhatsAppClick(payload: {
  location: WhatsAppLocation;
  type: WhatsAppMessageType;
  productId?: string;
  locale?: string;
}): void {
  trackContactClick({
    channel: 'whatsapp',
    location: payload.location,
    productId: payload.productId,
    pageType: payload.type,
    locale: payload.locale,
  });
}
