'use client';

import React, { useEffect, useState } from 'react';
import styles from './deals.module.css';

interface PromoCountdownProps {
  endIso: string;
  timezoneLabel: string;
}

interface TimeParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  ended: boolean;
}

function calcParts(endMs: number): TimeParts {
  const diff = endMs - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, ended: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { days, hours, minutes, seconds, ended: false };
}

export default function PromoCountdown({ endIso, timezoneLabel }: PromoCountdownProps) {
  const endMs = new Date(endIso).getTime();
  const [parts, setParts] = useState<TimeParts | null>(null);

  useEffect(() => {
    setParts(calcParts(endMs));
    const timer = window.setInterval(() => {
      setParts(calcParts(endMs));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [endMs]);

  const pad = (n: number) => String(n).padStart(2, '0');

  if (parts?.ended) {
    return <p className={styles.countdownEnded}>This seasonal event has concluded.</p>;
  }

  return (
    <div className={styles.countdownWrap} aria-label={`Offer ends in ${timezoneLabel}`}>
      <div className={styles.countdownGrid}>
        <div className={styles.countdownCell}>
          <strong>{parts ? pad(parts.days) : '--'}</strong>
          <span>Days</span>
        </div>
        <div className={styles.countdownCell}>
          <strong>{parts ? pad(parts.hours) : '--'}</strong>
          <span>Hours</span>
        </div>
        <div className={styles.countdownCell}>
          <strong>{parts ? pad(parts.minutes) : '--'}</strong>
          <span>Mins</span>
        </div>
        <div className={styles.countdownCell}>
          <strong>{parts ? pad(parts.seconds) : '--'}</strong>
          <span>Secs</span>
        </div>
      </div>
      <span className={styles.countdownNote}>
        Ends {new Date(endIso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} at 11:59 PM {timezoneLabel}
      </span>
    </div>
  );
}
