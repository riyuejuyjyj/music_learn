import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
        ai: 'border-indigo-400/35 bg-indigo-500/20 text-indigo-200',
        secondary: 'border-slate-700 bg-slate-800/90 text-slate-300',
        warning: 'border-amber-500/35 bg-amber-500/15 text-amber-300',
        destructive: 'border-rose-500/35 bg-rose-500/15 text-rose-300',
        outline: 'border-slate-700 text-slate-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
