'use client';

import React, { useState } from 'react';
import { Link2, Check, Share2 } from 'lucide-react';
import styles from './post.module.css';

interface ShareBarProps {
  title: string;
  url: string;
}

export default function ShareBar({ title, url }: ShareBarProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      /* fallback ignored */
    }
  };

  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);

  return (
    <div className={styles.shareBar} aria-label="Share this article">
      <span className={styles.shareLabel}>
        <Share2 size={14} aria-hidden="true" />
        Share article
      </span>
      <div className={styles.shareButtons}>
        <a
          href={`https://twitter.com/intent/tweet?text=${encodedTitle}&url=${encodedUrl}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareBtn}
        >
          X / Twitter
        </a>
        <a
          href={`https://wa.me/?text=${encodedTitle}%20${encodedUrl}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareBtn}
        >
          WhatsApp
        </a>
        <a
          href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.shareBtn}
        >
          Facebook
        </a>
        <button type="button" onClick={handleCopy} className={styles.shareBtn}>
          {copied ? <Check size={14} /> : <Link2 size={14} />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>
    </div>
  );
}
