import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../lib/cx';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-rd-primary text-white hover:bg-rd-primary-hover',
  secondary: 'border border-white/10 bg-white/5 text-rd-text hover:bg-white/10',
  danger: 'bg-rd-danger text-white hover:bg-red-600',
  ghost: 'text-rd-muted hover:bg-white/5 hover:text-rd-text'
};

export function Button({ variant = 'primary', className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        VARIANTS[variant],
        className
      )}
      {...props}
    />
  );
}
