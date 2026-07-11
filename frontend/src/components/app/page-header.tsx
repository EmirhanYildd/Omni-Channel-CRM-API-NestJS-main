import type { PropsWithChildren, ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
}: PropsWithChildren<{
  title: string;
  description: string;
  actions?: ReactNode;
}>) {
  return (
    <div className="card-header page-header">
      <div>
        <h1 className="section-title">{title}</h1>
        <p className="section-copy">{description}</p>
      </div>
      {actions ? <div className="inline-actions">{actions}</div> : null}
    </div>
  );
}
