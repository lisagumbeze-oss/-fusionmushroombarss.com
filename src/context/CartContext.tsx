'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

import { Product } from '@/types/product';
import {
  WHOLESALE_CONFIG,
  WholesaleTier,
  calculateWholesaleOrder,
} from '@/lib/wholesale';
import { evaluateSeasonalPromo } from '@/lib/promo';

export interface CartItem extends Product {
  quantity: number;
}

interface CartContextType {
  cart: CartItem[];
  addToCart: (product: Product, quantity?: number) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  applyCoupon: (coupon: { code: string; discount: number; type: string } | null) => void;
  appliedCoupon: { code: string; discount: number; type: string } | null;
  cartCount: number;
  cartTotal: number;
  subtotal: number;
  discountAmount: number;
  bulkDiscountAmount: number;
  seasonalDiscountAmount: number;
  freeShippingThreshold: number;
  appliedTier: WholesaleTier;
  nextTier: { tier: WholesaleTier; unitsNeeded: number } | null;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number; type: string } | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [settings, setSettings] = useState<any>(null);

  // Fetch settings
  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(setSettings)
      .catch(console.error);
  }, []);

  // Load from localStorage
  useEffect(() => {
    const savedCart = localStorage.getItem('fusion-cart');
    if (savedCart) {
      try {
        setCart(JSON.parse(savedCart));
      } catch (e) {
        console.error("Failed to parse cart", e);
      }
    }
    setIsLoaded(true);
  }, []);

  // Save to localStorage
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('fusion-cart', JSON.stringify(cart));
    }
  }, [cart, isLoaded]);

  const addToCart = (product: Product, quantity: number = 1) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => 
          item.id === product.id ? { ...item, quantity: item.quantity + quantity } : item
        );
      }
      return [...prev, { ...product, quantity }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => prev.filter(item => item.id !== productId));
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setCart(prev => prev.map(item => 
      item.id === productId ? { ...item, quantity } : item
    ));
  };

  const clearCart = () => {
    setCart([]);
    setAppliedCoupon(null);
  };

  const applyCoupon = (coupon: { code: string; discount: number; type: string } | null) => {
    setAppliedCoupon(coupon);
  };

  const wholesaleSummary = calculateWholesaleOrder(
    cart.map((item) => ({ product: item, quantity: item.quantity }))
  );
  const subtotal = wholesaleSummary.retailSubtotal;
  const cartCount = wholesaleSummary.totalUnits;
  const seasonalEval = evaluateSeasonalPromo(subtotal);

  // Best-of rule: apply whichever saves the shopper more (wholesale tier vs seasonal spend-and-save)
  const rawBulk = wholesaleSummary.tierSavings;
  const rawSeasonal = seasonalEval.discountAmount;
  const bulkDiscountAmount = rawBulk >= rawSeasonal ? rawBulk : 0;
  const seasonalDiscountAmount = rawSeasonal > rawBulk ? rawSeasonal : 0;
  const autoDiscount = Math.max(bulkDiscountAmount, seasonalDiscountAmount);

  let couponDiscountAmount = 0;
  if (appliedCoupon && (WHOLESALE_CONFIG.stackCouponsWithBulk || autoDiscount === 0)) {
    const couponBase = Math.max(0, subtotal - autoDiscount);
    if (appliedCoupon.type === 'PERCENTAGE') {
      couponDiscountAmount = Number((couponBase * (appliedCoupon.discount / 100)).toFixed(2));
    } else {
      couponDiscountAmount = appliedCoupon.discount;
    }
  }

  const discountAmount = Number((autoDiscount + couponDiscountAmount).toFixed(2));
  const cartTotal = Math.max(0, Number((subtotal - discountAmount).toFixed(2)));

  return (
    <CartContext.Provider value={{
      cart,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      applyCoupon,
      appliedCoupon,
      cartCount,
      cartTotal,
      subtotal,
      discountAmount,
      bulkDiscountAmount,
      seasonalDiscountAmount,
      freeShippingThreshold: seasonalEval.freeShippingThreshold,
      appliedTier: wholesaleSummary.appliedTier,
      nextTier: wholesaleSummary.nextTier,
    }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
