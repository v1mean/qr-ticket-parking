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
        'flex w-full bg-surface text-ink text-body-sm rounded-xs border border-[#dddddd] px-3 py-2 min-h-[40px] focus:outline-none focus:border-primary focus:shadow-soft disabled:cursor-not-allowed disabled:opacity-50 transition-shadow',
        className
      )}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';

