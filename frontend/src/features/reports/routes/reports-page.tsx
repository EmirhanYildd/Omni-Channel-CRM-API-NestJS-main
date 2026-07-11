import { useQuery } from '@tanstack/react-query';
import { EmptyState } from '@/components/app/empty-state';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/app/page-header';
import { StatCard } from '@/components/app/stat-card';
import { Skeleton } from '@/components/ui/skeleton';
import { getReportsOverview } from '@/features/reports/api/reports-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { formatCurrency, formatDate } from '@/lib/format/formatters';

export function ReportsPage() {
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const reportsQuery = useQuery({
    queryKey: ['reports-overview', queryScope],
    queryFn: getReportsOverview,
    enabled,
  });

  if (!enabled || reportsQuery.isLoading || (reportsQuery.isFetching && !reportsQuery.data)) {
    return <ReportsSkeleton />;
  }

  if (reportsQuery.isError || !reportsQuery.data) {
    return (
      <Card className="table-card">
        <EmptyState
          title="Reports could not be loaded"
          description="The reports overview did not return. Retry once the workspace session is ready."
          actionLabel="Retry"
          onAction={() => void reportsQuery.refetch()}
        />
      </Card>
    );
  }

  const data = reportsQuery.data;

  return (
    <div className="page-grid">
      <PageHeader
        title="Reports"
        description="Track pipeline health, campaign delivery, and team performance from one place."
      />

      <div className="stats-grid">
        <StatCard label="People" value={data?.totals.peopleCount ?? 0} />
        <StatCard label="Accounts" value={data?.totals.accountCount ?? 0} />
        <StatCard label="Open deals" value={data?.totals.openDeals ?? 0} />
        <StatCard
          label="Pipeline value"
          value={formatCurrency(data?.totals.pipelineValue ?? 0, 'USD')}
        />
      </div>

      <div className="module-grid">
        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Pipeline by stage</h2>
              <p className="card-copy">Current value and record count for each stage.</p>
            </div>
          </div>

          <div className="list">
            {(data?.pipelineByStage ?? []).map((item) => (
              <div key={item.stage} className="list-item">
                <div className="stack-tight">
                  <p className="list-item-title">{item.stage}</p>
                  <p className="list-item-copy">{item.count} deals</p>
                </div>
                <strong>{formatCurrency(item.value, 'USD')}</strong>
              </div>
            ))}
          </div>
        </Card>

        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Top performers</h2>
              <p className="card-copy">Won deal output ranked by total value.</p>
            </div>
          </div>

          <div className="list">
            {(data?.topPerformers ?? []).map((performer, index) => (
              <div key={performer.userId} className="list-item">
                <div className="inline-meta">
                  <span className="avatar-chip">{index + 1}</span>
                  <div className="stack-tight">
                    <p className="list-item-title">{performer.fullName}</p>
                    <p className="list-item-copy">
                      {performer.dealsClosed} won deals
                    </p>
                  </div>
                </div>
                <strong>{formatCurrency(performer.totalValue, 'USD')}</strong>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="module-grid">
        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Task status</h2>
              <p className="card-copy">Operational workload by status bucket.</p>
            </div>
          </div>

          <div className="list">
            {(data?.taskStatus ?? []).map((item) => (
              <div key={item.status} className="list-item">
                <p className="list-item-title">{item.status}</p>
                <strong>{item.count}</strong>
              </div>
            ))}
          </div>
        </Card>

        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Communication channels</h2>
              <p className="card-copy">Delivery volume split by channel and status.</p>
            </div>
          </div>

          <div className="list">
            {(data?.communicationByChannel ?? []).map((item) => (
              <div
                key={`${item.channel}-${item.status}`}
                className="list-item"
              >
                <div className="stack-tight">
                  <p className="list-item-title">{item.channel}</p>
                  <p className="list-item-copy">{item.status}</p>
                </div>
                <strong>{item.count}</strong>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="table-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Recent campaigns</h2>
            <p className="card-copy">Latest campaigns and their delivery outcomes.</p>
          </div>
        </div>

        <div className="list">
          {(data?.recentCampaigns ?? []).map((campaign) => (
            <div key={campaign.id} className="list-item">
              <div className="stack-tight">
                <p className="list-item-title">{campaign.name}</p>
                <p className="list-item-copy">
                  {campaign.channel} | {campaign.status} | {formatDate(campaign.createdAt)}
                </p>
              </div>
              <div className="stack-tight align-end">
                <strong>Sent: {campaign.sentCount}</strong>
                <span className="helper-text">Failed: {campaign.failedCount}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function ReportsSkeleton() {
  return (
    <div className="page-grid">
      <div className="stats-grid">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="table-card">
            <Skeleton className="detail-skeleton-card" />
          </Card>
        ))}
      </div>
      <div className="module-grid">
        <Card className="table-card">
          <Skeleton className="detail-skeleton-card" />
        </Card>
        <Card className="table-card">
          <Skeleton className="detail-skeleton-card" />
        </Card>
      </div>
      <div className="module-grid">
        <Card className="table-card">
          <Skeleton className="detail-skeleton-card" />
        </Card>
        <Card className="table-card">
          <Skeleton className="detail-skeleton-card" />
        </Card>
      </div>
      <Card className="table-card">
        <Skeleton className="detail-skeleton-card" />
      </Card>
    </div>
  );
}
