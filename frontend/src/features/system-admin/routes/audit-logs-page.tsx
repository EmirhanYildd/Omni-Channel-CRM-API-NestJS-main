import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PaginationControls } from '@/components/app/pagination-controls';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/app/page-header';
import { listAuditLogs } from '@/features/system-admin/api/system-admin-api';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { formatDate } from '@/lib/format/formatters';

export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const auditLogsQuery = useQuery({
    queryKey: ['audit-logs', page],
    queryFn: () => listAuditLogs({ page, limit: DEFAULT_PAGE_SIZE }),
  });

  return (
    <div className="page-grid">
      <PageHeader
        title="Audit Logs"
        description="Read-only timeline of tracked admin and CRM actions."
      />

      <Card>
        {auditLogsQuery.data?.items.length ? (
          <div className="list">
            {auditLogsQuery.data.items.map((item) => (
              <div key={item.id} className="list-item">
                <div className="stack-tight">
                  <p className="list-item-title">
                    {item.action} | {item.entity}
                  </p>
                  <p className="list-item-copy">
                    Actor: {item.actor?.fullName ?? 'system'} | Date: {formatDate(item.createdAt)}
                  </p>
                  <pre className="helper-text code-block">
                    {JSON.stringify(item.metadata ?? {}, null, 2)}
                  </pre>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-state">No audit events are visible yet.</div>
        )}

        <PaginationControls
          page={auditLogsQuery.data?.page ?? page}
          limit={auditLogsQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
          total={auditLogsQuery.data?.total ?? 0}
          totalPages={auditLogsQuery.data?.totalPages ?? 0}
          itemLabel="audit events"
          onPageChange={setPage}
        />
      </Card>
    </div>
  );
}
