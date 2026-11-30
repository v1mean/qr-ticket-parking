import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 text-eyebrow rounded-full px-2.5 py-1 border shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors',
  {
    variants: {
      variant: {
        // DESIGN-notion.md: badge-pill (White surface, primary text, eyebrow 12px/600, full pill)
        default: 'bg-surface text-primary border-[#d7e8fb]',
        // Active / Approved (Notion sticker green)
        active: 'bg-[#eaf8ed] text-[#117a27] border-[#bfe8c9]',
        // Pending (Notion sticker orange)
        pending: 'bg-[#fff3ea] text-accent-orange-deep border-[#f9d3b4]',
        // Rejected / Error (Red)
        rejected: 'bg-[#fdeceb] text-[#b3261e] border-[#f9c6c3]',
        // Completed / Inactive (Warm paper muted)
        completed: 'bg-canvas-soft text-ink-muted border-hairline',
        // Notion sticker accents (purple, teal)
        purple: 'bg-[#f4ecfe] text-accent-purple-deep border-[#e1cdfb]',
        teal: 'bg-[#e6f6f5] text-[#1a7370] border-[#bfe8e5]',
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
