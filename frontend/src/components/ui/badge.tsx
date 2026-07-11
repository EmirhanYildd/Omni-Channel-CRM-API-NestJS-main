import { cn } from '@/lib/utils/cn';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: 'neutral' | 'success' | 'warning';
}) {
  return <span className={cn('badge', `badge-${tone}`)}>{children}</span>;
}
