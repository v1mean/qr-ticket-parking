import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/**
 * DESIGN-notion.md: text-input
 * White surface, ink text, body-sm, 1px rgb(221,221,221) border,
 * rounded-xs (4px), focus adds soft Level-1 shadow.
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          'flex w-full bg-surface text-ink text-body-sm rounded-xs border border-[#dddddd] px-3 py-2 min-h-[40px] placeholder:text-ink-faint focus:outline-none focus:border-primary focus:shadow-soft disabled:cursor-not-allowed disabled:opacity-50 transition-shadow',
          className
        )}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

