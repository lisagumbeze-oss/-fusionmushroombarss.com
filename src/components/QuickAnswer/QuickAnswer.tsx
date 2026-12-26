import React from 'react';
import Link from 'next/link';
import styles from './QuickAnswer.module.css';

export interface QuickAnswerProps {
  id: string;
  question: string;
  answer: string;
  linkHref?: string;
  linkLabel?: string;
  compact?: boolean;
  includeSchema?: boolean;
}

export default function QuickAnswer({
  id,
  question,
  answer,
  linkHref,
  linkLabel,
  compact = false,
  includeSchema = false,
}: QuickAnswerProps) {
  const schema = includeSchema
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: answer,
            },
          },
        ],
      }
    : null;

  return (
    <div className={`${styles.wrap} ${compact ? styles.wrapCompact : ''}`} data-qa-auto="1">
      {schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      )}
      <section className={styles.card} aria-labelledby={`qa-${id}`}>
        <h2 id={`qa-${id}`} className={styles.question}>
          <span className={styles.prefix}>Quick answer</span>
          {question}
        </h2>
        <p className={styles.answer}>
          {answer}
          {linkHref && linkLabel ? (
            <Link href={linkHref} className={styles.link}>
              {linkLabel}
            </Link>
          ) : null}
        </p>
      </section>
    </div>
  );
}
