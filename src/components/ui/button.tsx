import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-button transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 disabled:pointer-events-none disabled:opacity-50 select-none',
  {
    variants: {
      variant: {
        // DESIGN-notion.md: button-primary (Pill #0075de, pressed #005bab)
        primary:
          'bg-primary text-primary-foreground rounded-full px-6 py-2.5 min-h-[44px] active:bg-primary-active active:scale-[0.98]',
        // DESIGN-notion.md: button-secondary (White surface pill, soft Level-1 shadow)
        secondary:
          'bg-surface text-ink rounded-full px-6 py-2.5 min-h-[44px] border border-hairline shadow-soft active:bg-canvas-soft active:scale-[0.98]',
        // DESIGN-notion.md: button-utility (8px rounded.md, 1px hairline border, 4px 14px padding)
        utility:
          'bg-surface text-ink rounded-md px-3.5 py-1.5 min-h-[36px] border border-hairline text-body-sm font-medium active:bg-canvas-soft',
        ghost:
          'bg-transparent text-ink-secondary rounded-sm px-3 py-1.5 text-body-sm font-medium active:bg-black/5',
        danger:
          'bg-[#d93025] text-white rounded-md px-4 py-2 min-h-[40px] text-body-sm font-medium active:opacity-90',
      },
      size: {
        default: '',
        sm: 'text-caption px-3 py-1 min-h-[32px]',
        lg: 'px-8 py-3 min-h-[48px]',
        icon: 'h-9 w-9 p-0 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

