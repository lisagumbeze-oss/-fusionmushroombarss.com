'use client';

import { useState } from 'react';
import { Plus, Minus } from 'lucide-react';
import styles from './FAQAccordion.module.css';

interface FAQAccordionProps {
    question: string;
    answer: string;
}

export function FAQAccordion({ question, answer }: FAQAccordionProps) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className={`${styles.accordionItem} ${isOpen ? styles.open : ''}`}>
            <button
                type="button"
                className={styles.question}
                onClick={() => setIsOpen((prev) => !prev)}
                aria-expanded={isOpen}
            >
                <span>{question}</span>
                <span className={`${styles.icon} ${isOpen ? styles.iconOpen : ''}`} aria-hidden="true">
                    {isOpen ? <Minus size={20} /> : <Plus size={20} />}
                </span>
            </button>
            <div className={`${styles.answerWrapper} ${isOpen ? styles.answerOpen : ''}`}>
                <div className={styles.answerInner}>
                    <div className={styles.answer}>{answer}</div>
                </div>
            </div>
        </div>
    );
}
