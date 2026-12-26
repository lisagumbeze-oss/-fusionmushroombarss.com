import React from 'react';
import type { QuestionAnswer } from '@/lib/question-seo';
import styles from './QuestionSection.module.css';

interface QuestionSectionProps {
  eyebrow?: string;
  heading: string;
  items: QuestionAnswer[];
  includeSchema?: boolean;
}

export default function QuestionSection({
  eyebrow = 'Questions & answers',
  heading,
  items,
  includeSchema = true,
}: QuestionSectionProps) {
  if (!items || items.length === 0) return null;

  const faqSchema = includeSchema
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: items.map((qa) => ({
          '@type': 'Question',
          name: qa.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: qa.answer,
          },
        })),
      }
    : null;

  return (
    <section className={styles.section} data-qa-auto="1" aria-label={heading}>
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      )}
      <span className={styles.eyebrow}>{eyebrow}</span>
      <h2 className={styles.heading}>{heading}</h2>
      <div className={styles.list}>
        {items.map((qa, idx) => (
          <details key={qa.question} className={styles.item} open={idx === 0}>
            <summary className={styles.summary}>{qa.question}</summary>
            <div className={styles.answer}>{qa.answer}</div>
          </details>
        ))}
      </div>
    </section>
  );
}
