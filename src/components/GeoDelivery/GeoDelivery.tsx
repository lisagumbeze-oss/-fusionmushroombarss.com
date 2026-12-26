'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import styles from './GeoDelivery.module.css';
import { Truck } from 'lucide-react';
import { WHOLESALE_CONFIG } from '@/lib/wholesale';

export default function GeoDelivery() {
  const [location, setLocation] = useState<string>('your area');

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
      <p>
        Discreet delivery to <strong>{location}</strong> · Free shipping over $300 ·{' '}
        <Link href="/wholesale" className={styles.wholesaleLink}>
          Bulk orders? Save up to {WHOLESALE_CONFIG.topDiscountPercent}% &rarr;
        </Link>
      </p>
    </div>
  );
}
