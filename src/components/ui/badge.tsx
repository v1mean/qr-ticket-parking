import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 text-eyebrow rounded-full px-2.5 py-1 border transition-colors',
  {
    variants: {
      variant: {
        // DESIGN-notion.md: badge-pill (White surface, primary text, eyebrow 12px/600, full pill)
        default: 'bg-surface text-primary border-hairline',
        // Active / Approved (Green dot/accent per Spec 6.4 & Notion sticker green)
        active: 'bg-[#eaf8ed] text-[#117a27] border-[#c3ebd0]',
        // Pending (Yellow/Orange per Spec 6.4 & Notion sticker orange)
        pending: 'bg-[#fff4eb] text-accent-orange-deep border-[#f8d7bd]',
        // Rejected / Error (Red per Spec 6.4)
        rejected: 'bg-[#fdeceb] text-[#b3261e] border-[#f9c6c3]',
        // Completed / Inactive (Gray per Spec 6.4)
        completed: 'bg-canvas-soft text-ink-muted border-hairline',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

