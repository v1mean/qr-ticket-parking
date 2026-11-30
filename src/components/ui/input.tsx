import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/**
 * DESIGN-notion.md: text-input
 * White surface, ink text, body-sm, 1px rgb(221,221,221) border,
 * rounded-xs (4px), focus adds soft Level-1 shadow & primary focus ring.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          'flex w-full bg-surface text-ink text-[16px] sm:text-body-sm rounded-xs border border-[#dddddd] px-3 py-2 min-h-[44px] sm:min-h-[42px] placeholder:text-ink-faint hover:border-[#c8c5bf] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 focus:shadow-soft disabled:cursor-not-allowed disabled:opacity-50 transition-all',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';
