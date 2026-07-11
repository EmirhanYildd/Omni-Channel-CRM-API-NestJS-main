import type { ReactNode } from 'react';

export function PageToolbar({
  search,
  filters,
  actions,
}: {
  search?: ReactNode;
  filters?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="page-toolbar-surface">
      <div className="page-toolbar-search-slot">{search}</div>
      <div className="page-toolbar-filter-slot">{filters}</div>
      <div className="page-toolbar-action-slot">{actions}</div>
    </div>
  );
}
