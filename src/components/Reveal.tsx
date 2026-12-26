'use client';

import React, { useEffect, useRef, useState } from 'react';
import styles from './Reveal.module.css';

type RevealDirection = 'up' | 'down' | 'left' | 'right' | 'scale';

interface RevealProps {
    children: React.ReactNode;
    width?: 'fit-content' | '100%';
    delay?: number;
    direction?: RevealDirection;
}

const directionClass: Record<RevealDirection, string> = {
    up: '',
    down: styles.fromDown,
    left: styles.fromLeft,
    right: styles.fromRight,
    scale: styles.fromScale,
};

// Shared singleton IntersectionObserver so all <Reveal> instances reuse one observer
const listeners = new WeakMap<Element, () => void>();
let sharedObserver: IntersectionObserver | null = null;

function getSharedObserver(): IntersectionObserver | null {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
        return null;
    }
    if (!sharedObserver) {
        sharedObserver = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) {
                        const cb = listeners.get(entry.target);
                        if (cb) {
                            cb();
                            listeners.delete(entry.target);
                        }
                        sharedObserver?.unobserve(entry.target);
                    }
                }
            },
            {
                threshold: 0.08,
                rootMargin: '0px 0px -32px 0px',
            }
        );
    }
    return sharedObserver;
}

export const Reveal = ({ children, width = '100%', delay = 0, direction = 'up' }: RevealProps) => {
    const ref = useRef<HTMLDivElement>(null);
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;

        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setIsVisible(true);
            return;
        }

        const observer = getSharedObserver();
        if (!observer) {
            setIsVisible(true);
            return;
        }

        listeners.set(el, () => setIsVisible(true));
        observer.observe(el);

        return () => {
            listeners.delete(el);
            observer.unobserve(el);
        };
    }, []);

    // Cap stagger delay to 360ms so content is never held back
    const clampedDelay = Math.min(Math.max(delay, 0), 0.36);

    return (
        <div
            ref={ref}
            className={`${styles.reveal} ${directionClass[direction]} ${isVisible ? styles.visible : ''}`}
            style={{
                width,
                transitionDelay: isVisible ? `${clampedDelay}s` : '0s',
            }}
        >
            {children}
        </div>
    );
};
