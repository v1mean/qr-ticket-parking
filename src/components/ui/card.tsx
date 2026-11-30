import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const cardVariants = cva('text-ink transition-all duration-200', {
  variants: {
    variant: {
      // DESIGN-notion.md: feature-card (Level 0 flat, hairline border, 12px rounded-lg, 24px padding)
      default: 'bg-surface border border-hairline rounded-lg p-lg shadow-[0_1px_2px_rgba(0,0,0,0.02)]',
      // DESIGN-notion.md: feature-card-elevated (Level 1 soft layered shadow)
      elevated: 'bg-surface border border-hairline rounded-lg p-lg shadow-soft',
      // Interactive KPI or feature tile with gentle Notion hover lift
      interactive:
        'bg-surface border border-hairline rounded-lg p-lg shadow-soft hover:-translate-y-0.5 hover:shadow-elevated hover:border-[#d6d3ce]',
      // DESIGN-notion.md: ex-auth-form-card / ex-modal-card (16px rounded-xl)
      modal: 'bg-surface border border-hairline rounded-xl p-lg shadow-elevated',
      // DESIGN-notion.md: ex-empty-state-card (Warm paper canvas-soft surface)
      soft: 'bg-canvas-soft border border-hairline rounded-xl p-lg',
      // DESIGN-notion.md: hero-band / ex-pricing-tier-featured (Polarity-flipped surface)
      featured: 'bg-notion-hero text-white rounded-xl p-lg shadow-elevated border border-white/10',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export interface CardProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant, ...props }, ref) => (
    <div ref={ref} className={cn(cardVariants({ variant, className }))} {...props} />
  )
);
Card.displayName = 'Card';

export const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('flex flex-col space-y-1.5 mb-4', className)} {...props} />
));
CardHeader.displayName = 'CardHeader';

export const CardTitle = React.forwardRef<
  HTMLHeadingElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3 ref={ref} className={cn('text-heading-3 text-ink', className)} {...props} />
));
CardTitle.displayName = 'CardTitle';

export const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn('text-body-sm text-ink-muted', className)} {...props} />
));
CardDescription.displayName = 'CardDescription';

export const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('', className)} {...props} />
));
CardContent.displayName = 'CardContent';
