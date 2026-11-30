import * as React from 'react';
import { cn } from '@/lib/utils';

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

/**
 * DESIGN-notion.md: Consistent with text-input (4px rounded-xs, 1px #dddddd border, surface background)
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'flex w-full bg-surface text-ink text-[16px] sm:text-body-sm rounded-xs border border-[#dddddd] px-3 py-2 min-h-[44px] sm:min-h-[42px] hover:border-[#c8c5bf] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 focus:shadow-soft disabled:cursor-not-allowed disabled:opacity-50 transition-all',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';

