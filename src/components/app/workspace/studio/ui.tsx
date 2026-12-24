'use client';

import type { CSSProperties, ReactNode } from 'react';
import { BORDER, DARK, GREY, PRIMARY } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import type { StudioProblem, StudioQuote } from '@/src/api/VideoStudioService';

export const TINT = '#FFF0F8';

export const card: CSSProperties = {
  background: '#fff',
  border: `1px solid ${BORDER}`,
  borderRadius: 14,
  padding: 18,
};

export const input: CSSProperties = {
  width: '100%',
  border: `1.5px solid ${BORDER}`,
  borderRadius: 10,
  padding: '10px 12px',
  fontSize: 14,
  color: DARK,
  fontFamily: 'inherit',
  boxSizing: 'border-box',
  background: '#fff',
};

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <p style={{ fontSize: 12.5, fontWeight: 700, color: DARK, margin: '0 0 6px' }}>
        {label}
        {hint && <span style={{ fontWeight: 400, color: GREY }}> {hint}</span>}
      </p>
      {children}
    </div>
  );
}

export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            style={{
              padding: '8px 13px',
              borderRadius: 9,
              border: `1.5px solid ${on ? PRIMARY : BORDER}`,
              background: on ? TINT : '#fff',
              color: on ? PRIMARY : GREY,
              fontSize: 13,
              fontWeight: on ? 700 : 500,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function QuietButton({
  children,
  onClick,
  disabled,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: '8px 13px',
        borderRadius: 9,
        border: `1.5px solid ${BORDER}`,
        background: '#fff',
        color: disabled ? '#9CA3AF' : DARK,
        fontSize: 13,
        fontWeight: 600,
        cursor: disabled ? 'default' : 'pointer',
        fontFamily: 'inherit',
      }}
    >
      {children}
    </button>
  );
}

/** The main button, with what it costs on the right. */
export function PriceButton({
  children,
  quote,
  disabled,
  onClick,
}: {
  children: ReactNode;
  quote?: StudioQuote | null;
  disabled?: boolean;
  onClick: () => void;
}) {
  const credits = quote?.billing === 'on' ? quote.credits_required : undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%',
        display: 'flex',
        justifyContent: credits === undefined ? 'center' : 'space-between',
        padding: '14px 18px',
        borderRadius: 11,
        border: 'none',
        background: disabled ? '#E5E7EB' : PRIMARY,
        color: disabled ? '#6B7280' : '#fff',
        fontSize: 14.5,
        fontWeight: 700,
        cursor: disabled ? 'not-allowed' : 'pointer',
        fontFamily: 'inherit',
      }}
    >
      <span>{children}</span>
      {credits !== undefined && (
        <span>
          {credits} credit{credits === 1 ? '' : 's'}
        </span>
      )}
    </button>
  );
}

export function Problem({ problem }: { problem: StudioProblem | null }) {
  if (!problem) return null;
  return (
    <div
      role="alert"
      style={{
        background: '#FEF2F2',
        border: '1px solid #FECACA',
        borderRadius: 10,
        padding: '10px 14px',
        margin: '12px 0',
        fontSize: 13,
        color: '#B91C1C',
      }}
    >
      {problem.message}{' '}
      {problem.needsCredits && (
        <a href="/workspace/?tab=billing&billing=buy-credits" style={{ color: PRIMARY, fontWeight: 700 }}>
          Top up credits
        </a>
      )}
    </div>
  );
}
