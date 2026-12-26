'use client';

import WhatsAppButton from '@/components/WhatsAppButton/WhatsAppButton';
import type { WhatsAppLocation } from '@/lib/whatsapp';

interface ProductWhatsAppButtonProps {
  product: {
    name: string;
    slug?: string;
    id?: string;
  };
  quantity?: number;
  variantLabel?: string;
  className?: string;
  variant?: 'card' | 'detail';
  location?: WhatsAppLocation;
}

export default function ProductWhatsAppButton({
  product,
  quantity = 1,
  variantLabel,
  className = '',
  variant = 'card',
  location,
}: ProductWhatsAppButtonProps) {
  return (
    <WhatsAppButton
      type="product"
      location={location || (variant === 'detail' ? 'product_page' : 'product_card')}
      productSlug={product.slug || product.id}
      productName={product.name}
      variant={variantLabel}
      quantity={quantity}
      size={variant === 'detail' ? 'detail' : 'card'}
      className={className}
    />
  );
}
