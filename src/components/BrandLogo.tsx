import React from 'react';

interface BrandLogoProps {
  variant?: 'dark' | 'light';
  compact?: boolean;
}

export default function BrandLogo({ variant = 'dark', compact = false }: BrandLogoProps) {
  const ink = variant === 'light' ? '#ffffff' : '#111315';
  const muted = variant === 'light' ? 'rgba(255,255,255,0.65)' : '#6b7280';

  return (
    <span
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        lineHeight: 1,
        gap: '3px',
        userSelect: 'none',
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.45rem',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            width: '7px',
            height: '7px',
            background: '#9a6b32',
            transform: 'rotate(45deg)',
            display: 'inline-block',
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: compact ? '1.35rem' : '1.6rem',
            fontWeight: 600,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: ink,
          }}
        >
          FUSION
        </span>
      </span>
      <span
        style={{
          fontFamily: 'var(--font-label)',
          fontSize: '0.5625rem',
          fontWeight: 500,
          letterSpacing: '0.26em',
          textTransform: 'uppercase',
          color: muted,
          paddingLeft: '14px',
        }}
      >
        MUSHROOM BARS
      </span>
    </span>
  );
}
