import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ArrowRightIcon } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCustomerSourceLabel } from '@/features/customers/customer-source-options';
import { getDashboardSummary } from '@/features/dashboard/api/dashboard-api';
import { useAuth } from '@/lib/auth/auth-context';
import { formatCurrency, formatDate } from '@/lib/format/formatters';

const DASHBOARD_ITEM_LIMIT = 5;

export function DashboardPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const activeCompanyId = session?.user.activeCompanyId ?? session?.company?.id ?? null;
  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', session?.user.id, activeCompanyId],
    queryFn: getDashboardSummary,
    enabled: Boolean(session?.accessToken && activeCompanyId),
  });

  if (summaryQuery.isLoading || (summaryQuery.isFetching && !summaryQuery.data)) {
    return <DashboardSkeleton />;
  }

  const data = summaryQuery.data;

  if ((summaryQuery.isError && !data) || !data) {
    return (
      <Card className="table-card">
        <EmptyState
          title="Dashboard data could not be loaded"
          description="The workspace summary did not return yet. Retry once the session context is ready."
          actionLabel="Retry"
          onAction={() => void summaryQuery.refetch()}
        />
      </Card>
    );
  }

  const manager = data?.manager;
  const representative = data?.representative;
  const firstName = session?.user.firstName ?? session?.user.fullName ?? 'there';
  const pipelineBoard =
    manager?.pipelineBoard.map((bucket) => ({
      ...bucket,
      items: bucket.items.slice(0, DASHBOARD_ITEM_LIMIT),
    })) ?? [];
  const recentActivity = (manager?.recentActivity ?? []).slice(0, DASHBOARD_ITEM_LIMIT);
  const recentContacts = (manager?.recentContacts ?? []).slice(0, DASHBOARD_ITEM_LIMIT);
  const topPerformers = (manager?.topPerformers ?? []).slice(0, DASHBOARD_ITEM_LIMIT);
  const upcomingTasks = (manager?.upcomingTasks ?? []).slice(0, DASHBOARD_ITEM_LIMIT);

  return (
    <div className="page-grid">
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description="Full company overview, pipeline performance, and team activity."
      />

      <div className="summary-strip">
        <MetricPanel
          label="People"
          value={Intl.NumberFormat('en-US').format(data?.shared.totalPeople ?? 0)}
          helper={`+${manager?.newPeople7d ?? 0} in the last 7 days`}
          reason={`${manager?.newPeople7d ?? 0} new people records were added recently.`}
          trend={buildTrendSeries(data?.shared.totalPeople ?? 0, manager?.newPeople7d ?? 0)}
          onClick={() => navigate('/people')}
        />
        <MetricPanel
          label="Pipeline Value"
          value={formatCurrency(data?.shared.pipelineValue ?? 0, 'USD')}
          helper={`${data?.shared.openDeals ?? 0} open deals`}
          reason={`${data?.shared.openDeals ?? 0} open opportunities are contributing to pipeline value.`}
          trend={buildTrendSeries(data?.shared.pipelineValue ?? 0, data?.shared.openDeals ?? 0)}
          onClick={() => navigate('/deals')}
        />
        <MetricPanel
          label="Won This Month"
          value={formatCurrency(data?.shared.wonThisMonth ?? 0, 'USD')}
          helper={`${data?.shared.wonDealsThisMonthCount ?? 0} deals won this month`}
          reason={`${data?.shared.wonDealsThisMonthCount ?? 0} closed-won deals are contributing to current revenue.`}
          trend={buildTrendSeries(
            data?.shared.wonThisMonth ?? 0,
            data?.shared.wonDealsThisMonthCount ?? 0,
          )}
          onClick={() => navigate('/deals')}
        />
        <MetricPanel
          label="Conversion Rate"
          value={`${data?.shared.conversionRate ?? 0}%`}
          helper={`${data?.shared.activeUsers ?? 0} active users`}
          reason={`${data?.shared.activeUsers ?? 0} active users are shaping current conversion velocity.`}
          trend={buildTrendSeries(data?.shared.conversionRate ?? 0, data?.shared.activeUsers ?? 0)}
          onClick={() => navigate('/reports')}
        />
      </div>

      <Card className="table-card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Deal Pipeline</h2>
            <p className="card-copy">Live board grouped by stage, with current value rollups.</p>
          </div>
          <Button variant="ghost" onClick={() => navigate('/deals')}>
            View all
          </Button>
        </div>

        {pipelineBoard.length ? (
          <div className="pipeline-grid">
            {pipelineBoard.map((bucket) => (
              <div
                key={bucket.id}
                className={`pipeline-column ${getPipelineStageClass(bucket.id)}`}
              >
                <div className="pipeline-column-header">
                  <div>
                    <p className="pipeline-column-title">{bucket.label}</p>
                    <p className="pipeline-column-total">
                      {bucket.count} deals
                    </p>
                  </div>
                  <span className="badge badge-neutral">{formatCurrency(bucket.totalValue, 'USD')}</span>
                </div>

                {bucket.items.length ? (
                  bucket.items.map((item) => (
                    <div
                      key={item.id}
                      className={`deal-ticket ${getPipelineStageClass(bucket.id)}`}
                    >
                      <p className="deal-ticket-title">{item.title}</p>
                      <p className="deal-ticket-copy">{item.customerName}</p>
                      <p className="deal-ticket-title">
                        {formatCurrency(item.value, item.currency ?? 'USD')}
                      </p>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    title="No deals in this stage"
                    description="Move a deal into this stage to make it appear in the live board."
                    actionLabel="Open deals"
                    onAction={() => navigate('/deals')}
                  />
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No pipeline data yet"
            description="Create the first deal to populate the live pipeline board."
            actionLabel="Create deal"
            onAction={() => navigate('/deals')}
          />
        )}
      </Card>

      <div className="module-grid">
        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Upcoming Tasks</h2>
              <p className="card-copy">Operational work due soon across the workspace.</p>
            </div>
            <Button variant="ghost" onClick={() => navigate('/tasks')}>
              View all
            </Button>
          </div>

          {upcomingTasks.length ? (
            <div className="list">
              {upcomingTasks.map((task) => (
                <div key={task.id} className="list-item">
                  <div className="stack-tight">
                    <p className="list-item-title">{task.title}</p>
                    <p className="list-item-copy">
                      Due {formatDate(task.dueDate)} | {task.assignee?.fullName ?? 'Unassigned'}
                    </p>
                  </div>
                  <span className={`priority-pill priority-${task.priority}`}>
                    {formatPriority(task.priority)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No upcoming tasks"
              description="Create a task to start tracking due work across the workspace."
              actionLabel="Create task"
              onAction={() => navigate('/tasks')}
            />
          )}
        </Card>

        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Top Performers</h2>
              <p className="card-copy">Won value leaderboard for the current month.</p>
            </div>
          </div>

          {topPerformers.length ? (
            <div className="list">
              {topPerformers.map((performer, index) => (
                <div key={performer.userId} className="list-item">
                  <div className="inline-meta">
                    <span className="avatar-chip">{index + 1}</span>
                    <div className="stack-tight">
                      <p className="list-item-title">{performer.fullName}</p>
                      <p className="list-item-copy">{performer.dealsClosed} deals closed</p>
                    </div>
                  </div>
                  <strong>{formatCurrency(performer.totalValue, 'USD')}</strong>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No performer data yet"
              description="Closed-won revenue will appear here once deals start moving through the pipeline."
              actionLabel="Open deals"
              onAction={() => navigate('/deals')}
            />
          )}
        </Card>
      </div>

      <div className="module-grid">
        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Activity</h2>
              <p className="card-copy">Latest tracked actions in your workspace.</p>
            </div>
          </div>

          {recentActivity.length ? (
            <div className="list">
              {recentActivity.map((item) => (
                <div key={item.id} className="list-item">
                  <div className="stack-tight">
                    <p className="list-item-title">{humanizeAction(item.action)}</p>
                    <p className="list-item-copy">
                      {item.entity} | {formatDate(item.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : representative?.recentCommunications?.length ? (
            <div className="list">
              {representative.recentCommunications
                .slice(0, DASHBOARD_ITEM_LIMIT)
                .map((item, index) => (
                <div key={String(item.id ?? index)} className="list-item">
                  <div className="stack-tight">
                    <p className="list-item-title">
                      {String(item.status ?? item.channel ?? 'Communication')}
                    </p>
                    <p className="list-item-copy">
                      {formatDate(String(item.createdAt ?? item.sentAt ?? ''))}
                    </p>
                  </div>
                </div>
                ))}
            </div>
          ) : (
            <EmptyState
              title="No recent activity"
              description="Once the workspace starts creating records and communications, activity will appear here."
              actionLabel="Open communications"
              onAction={() => navigate('/communications')}
            />
          )}
        </Card>

        <Card className="table-card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Contacts</h2>
              <p className="card-copy">Newest people records entering the CRM.</p>
            </div>
            <Button variant="ghost" onClick={() => navigate('/people')}>
              View all
            </Button>
          </div>

          {recentContacts.length ? (
            <div className="list">
              {recentContacts.map((person) => (
                <div key={person.id} className="list-item">
                  <div className="inline-meta">
                    <span className="avatar-chip">
                      {buildInitials(person.name)}
                    </span>
                    <div className="stack-tight">
                      <p className="list-item-title">{person.name}</p>
                      <p className="list-item-copy">
                        {formatCustomerSourceLabel(person.source)}
                      </p>
                    </div>
                  </div>
                  <span className={`status-pill status-${person.status}`}>
                    {capitalize(person.status)}
                  </span>
                </div>
              ))}
            </div>
          ) : representative?.myPeople?.length ? (
            <div className="list">
              {representative.myPeople.slice(0, DASHBOARD_ITEM_LIMIT).map((person, index) => (
                <div key={String(person.id ?? index)} className="list-item">
                  <div className="stack-tight">
                    <p className="list-item-title">{String(person.name ?? 'Person')}</p>
                    <p className="list-item-copy">{String(person.email ?? 'No email')}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No recent contacts"
              description="Add a person record to start building the recent contacts feed."
              actionLabel="Open people"
              onAction={() => navigate('/people')}
            />
          )}
        </Card>
      </div>
    </div>
  );
}

function MetricPanel({
  label,
  value,
  helper,
  reason,
  trend,
  onClick,
}: {
  label: string;
  value: string | number;
  helper: string;
  reason: string;
  trend: number[];
  onClick: () => void;
}) {
  return (
    <button type="button" className="metric-card-button" onClick={onClick}>
      <Card className="table-card metric-card-surface">
        <div className="metric-card-head">
          <div className="metric-card-meta">
            <span className="metric-label">{label}</span>
            <strong className="metric-value">{value}</strong>
          </div>
          <Sparkline values={trend} />
        </div>
        <span className="badge badge-neutral metric-card-chip">{helper}</span>
        <p className="helper-text">{reason}</p>
        <span className="dashboard-card-link">
          Open detail
          <ArrowRightIcon className="button-icon" />
        </span>
      </Card>
    </button>
  );
}

function humanizeAction(value: string) {
  return value
    .split(':')
    .join(' ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatPriority(value: string) {
  return capitalize(value.replace('_', ' '));
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function buildInitials(value: string) {
  return value
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}

function getPipelineStageClass(stage: string) {
  return `pipeline-stage-${stage.replace(/_/g, '-')}`;
}

function buildTrendSeries(value: number, driver: number) {
  const start = Math.max(value - driver * 3, 0);
  return Array.from({ length: 6 }).map((_, index) =>
    Math.round(start + ((value - start) / 5) * index),
  );
}

function Sparkline({ values }: { values: number[] }) {
  const safeValues = values.length ? values : [0, 0, 0, 0, 0, 0];
  const max = Math.max(...safeValues, 1);
  const min = Math.min(...safeValues, 0);
  const range = max - min || 1;
  const points = safeValues
    .map((point, index) => {
      const x = (index / Math.max(safeValues.length - 1, 1)) * 88;
      const y = 26 - ((point - min) / range) * 20;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg
      viewBox="0 0 88 32"
      className="metric-card-trend"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <polyline points={points} className="metric-card-trend-path" />
    </svg>
  );
}

function DashboardSkeleton() {
  return (
    <div className="page-grid">
      <div className="metric-skeleton-grid">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="table-card">
            <Skeleton className="detail-skeleton-card" />
          </Card>
        ))}
      </div>
      <Card className="table-card">
        <Skeleton className="detail-skeleton-card" />
      </Card>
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
    </div>
  );
}
