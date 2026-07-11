import type { PropsWithChildren } from 'react';
import { Card } from '@/components/ui/card';

export function StatCard({
  label,
  value,
  helper,
}: PropsWithChildren<{
  label: string;
  value: string | number;
  helper?: string;
}>) {
  return (
    <Card>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {helper ? <p className="helper-text">{helper}</p> : null}
    </Card>
  );
}
