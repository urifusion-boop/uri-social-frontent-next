'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { StudioProblem, StudioQuote } from '@/src/api/VideoStudioService';
import css from './studio.module.css';

export const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** One choice out of a few. `look` is a joined switch, or a grid of separate buttons. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  look = 'switch',
  big,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  look?: 'switch' | 'modes';
  big?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={cx(css[look], big && css.big)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function QuietButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cx(css.quiet, className)} {...rest} />;
}

/** The main button, with what it costs on the right. */
export function PriceButton({
  children,
  quote,
  className,
  ...rest
}: { quote?: StudioQuote | null; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const credits = quote?.billing === 'on' ? quote.credits_required : undefined;
  return (
    <button type="button" className={cx(css.main, credits !== undefined && css.priced, className)} {...rest}>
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
    <div role="alert" className={css.problem}>
      {problem.message}{' '}
      {problem.needsCredits && <a href="/workspace/?tab=billing&billing=buy-credits">Top up credits</a>}
    </div>
  );
}
