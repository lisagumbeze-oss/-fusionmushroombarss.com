import React from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink } from 'lucide-react';
import linkPlan from '../../../seo/link-plan.json';
import styles from './RelatedLinksBand.module.css';

type PlanPages = Record<
  string,
  {
    type: string;
    internalLinks: Array<{ target: string; anchor: string; keywordPrimary: string; type: string }>;
    outboundLinks: Array<{ url: string; anchor: string; domain: string; rel: string }>;
  }
>;

interface RelatedLinksBandProps {
  pagePath: string;
}

export default function RelatedLinksBand({ pagePath }: RelatedLinksBandProps) {
  const pages = (linkPlan as { pages: PlanPages }).pages;
  const entry = pages[pagePath];
  if (!entry) return null;

  return (
    <section className={styles.band} aria-label="Related guides and verified references">
      <div className={styles.inner}>
        <div>
          <span className={styles.eyebrow}>Explore more</span>
          <h2 className={styles.heading}>Related pages &amp; guides</h2>
          <div className={styles.internalGrid}>
            {entry.internalLinks.map((link) => (
              <Link
                key={link.target}
                href={link.target}
                className={styles.internalLink}
                data-autolink="1"
              >
                <span>{link.anchor}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>

        <div>
          <span className={styles.eyebrow}>Further reading</span>
          <h2 className={styles.heading}>Research &amp; standards</h2>
          <ul className={styles.outboundList}>
            {entry.outboundLinks.map((ext) => (
              <li key={ext.url}>
                <a
                  href={ext.url}
                  target="_blank"
                  rel={ext.rel}
                  className={styles.outboundLink}
                  data-autolink="outbound"
                >
                  <span>{ext.anchor}</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
