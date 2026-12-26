'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import styles from './GeoDelivery.module.css';
import { Truck } from 'lucide-react';
import { WHOLESALE_CONFIG } from '@/lib/wholesale';
import { ACTIVE_SEASONAL_PROMO, isSeasonalPromoActive } from '@/lib/promo';

export default function GeoDelivery() {
  const [location, setLocation] = useState<string>('your area');
  const promoActive = isSeasonalPromoActive();

  useEffect(() => {
    fetch('https://ipapi.co/json/')
      .then(res => res.json())
      .then(data => {
        if (data.city) {
          setLocation(data.city);
        }
      })
      .catch(() => {
        setLocation('your area');
      });
  }, []);

  return (
    <div className={styles.banner}>
      <Truck size={14} className={styles.icon} />
      {promoActive ? (
        <p>
          <strong>{ACTIVE_SEASONAL_PROMO.name}:</strong> Save $15 on $120+ or $35 on $220+ · Free shipping to{' '}
          <strong>{location}</strong> over ${ACTIVE_SEASONAL_PROMO.freeShippingThreshold} ·{' '}
          <Link href="/deals" className={styles.wholesaleLink}>
            View Winter Deals &rarr;
          </Link>
        </p>
      ) : (
        <p>
          Discreet delivery to <strong>{location}</strong> · Free shipping over $300 ·{' '}
          <Link href="/wholesale" className={styles.wholesaleLink}>
            Bulk orders? Save up to {WHOLESALE_CONFIG.topDiscountPercent}% &rarr;
          </Link>
        </p>
      )}
    </div>
  );
}
