import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const cardVariants = cva('text-ink transition-shadow', {
  variants: {
    variant: {
      // DESIGN-notion.md: feature-card (Level 0 flat, hairline border, 12px rounded-lg, 24px padding)
      default: 'bg-surface border border-hairline rounded-lg p-lg',
      // DESIGN-notion.md: feature-card-elevated (Level 1 soft layered shadow)
      elevated: 'bg-surface border border-hairline rounded-lg p-lg shadow-soft',
      // DESIGN-notion.md: ex-auth-form-card / ex-modal-card (16px rounded-xl)
      modal: 'bg-surface border border-hairline rounded-xl p-lg shadow-elevated',
      // DESIGN-notion.md: ex-empty-state-card (Warm paper canvas-soft surface)
      soft: 'bg-canvas-soft border border-hairline rounded-xl p-lg',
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

