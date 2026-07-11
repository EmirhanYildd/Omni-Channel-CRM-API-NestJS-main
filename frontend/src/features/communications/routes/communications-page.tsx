import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActionStatus } from '@/components/app/action-status';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { PaginationControls } from '@/components/app/pagination-controls';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  ChevronDownIcon,
  CloseIcon,
  CommunicationIcon,
  SearchIcon,
} from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import {
  listCommunications,
  sendCommunication,
  type CommunicationRecord,
} from '@/features/communications/api/communications-api';
import { listTemplates } from '@/features/templates/api/templates-api';
import { listPeople } from '@/features/people/api/people-api';
import { DEFAULT_PAGE_SIZE, OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { formatDate, parseJsonInput } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';

type ComposeForm = {
  channel: CommunicationRecord['channel'];
  recipientKey: string;
  to: string;
  customerId: string;
  templateKey: string;
  subject: string;
  body: string;
  variables: string;
};

const emptyForm: ComposeForm = {
  channel: 'email',
  recipientKey: '',
  to: '',
  customerId: '',
  templateKey: '',
  subject: '',
  body: '',
  variables: '{\n  "firstName": "Sarah"\n}',
};

type FilterValue<T extends string> = T | 'all';

export function CommunicationsPage() {
  const queryClient = useQueryClient();
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const { highlightedId, reportError, reportPending, reportSuccess, statusMap } =
    useActionFeedback();
  const [page, setPage] = useState(1);
  const [showComposer, setShowComposer] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterValue<CommunicationRecord['status']>>(
    'all',
  );
  const [channelFilter, setChannelFilter] = useState<FilterValue<CommunicationRecord['channel']>>(
    'all',
  );
  const [sourceFilter, setSourceFilter] = useState<
    FilterValue<CommunicationRecord['triggerSource']>
  >('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [form, setForm] = useState<ComposeForm>(emptyForm);
  const deferredSearchTerm = useDeferredValue(searchTerm);

  const recordsQuery = useQuery({
    queryKey: [
      'communications',
      queryScope,
      page,
      deferredSearchTerm,
      statusFilter,
      channelFilter,
      sourceFilter,
      sortOrder,
    ],
    queryFn: () =>
      listCommunications({
        page,
        limit: DEFAULT_PAGE_SIZE,
        q: deferredSearchTerm.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        channel: channelFilter === 'all' ? undefined : channelFilter,
        triggerSource: sourceFilter === 'all' ? undefined : sourceFilter,
        order: sortOrder,
      }),
    enabled,
  });

  const templatesQuery = useQuery({
    queryKey: ['communication-templates', queryScope],
    queryFn: () => listTemplates({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const peopleQuery = useQuery({
    queryKey: ['communication-people', queryScope],
    queryFn: () => listPeople({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  useEffect(() => {
    setPage(1);
  }, [channelFilter, deferredSearchTerm, sourceFilter, sortOrder, statusFilter]);

  useEffect(() => {
    setForm((current) => ({ ...current, recipientKey: '', to: '', customerId: '' }));
  }, [form.channel]);

  const recipientOptions = useMemo(() => {
    return (peopleQuery.data?.items ?? [])
      .map((person) => {
        const target =
          form.channel === 'email'
            ? person.email
            : form.channel === 'sms'
              ? person.phone
              : person.email;

        if (!target) {
          return null;
        }

        return {
          value: `${person.id}::${target}`,
          customerId: person.id,
          to: target,
          label: `${person.name} | ${target}`,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [form.channel, peopleQuery.data?.items]);

  const sendMutation = useMutation({
    mutationFn: () =>
      sendCommunication({
        channel: form.channel,
        to: form.to,
        customerId: form.customerId || undefined,
        templateKey: form.templateKey || undefined,
        subject: form.subject || undefined,
        body: form.body || undefined,
        variables: parseJsonInput(form.variables, {}),
      }),
    onMutate: () => {
      reportPending('compose', 'Sending communication...');
    },
    onSuccess: async (record) => {
      setForm(emptyForm);
      setShowComposer(false);
      setPage(1);
      reportSuccess({
        scope: 'compose',
        title: 'Communication queued',
        description: record.payloadSnapshot.to ?? 'Recipient ready',
        statusMessage: 'Saved successfully.',
        highlightId: record.id,
      });
      await queryClient.invalidateQueries({ queryKey: ['communications'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (error) =>
      reportError({
        scope: 'compose',
        title: 'Communication send failed',
        error,
        fallbackMessage: 'Communication send failed.',
      }),
  });

  const isRecordsLoading =
    !enabled || recordsQuery.isLoading || (recordsQuery.isFetching && !recordsQuery.data);

  return (
    <div className="page-grid">
      <PageHeader
        title="Communications"
        description="View and manage all communication logs."
        actions={
          <Button onClick={() => setShowComposer(true)} className="btn-create">
            Create communication
          </Button>
        }
      />

      <Card className="table-card communication-toolbar-card">
        <div className="communication-toolbar">
          <label className="toolbar-search">
            <SearchIcon className="toolbar-search-icon" />
            <input
              className="toolbar-search-input"
              placeholder="Search communications..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </label>

          <div className="inline-actions communication-filter-row">
            <label className="select-shell">
              <span className="select-shell-label">Status</span>
              <select
                className="input communication-select"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value as FilterValue<CommunicationRecord['status']>,
                  )
                }
              >
                <option value="all">All Statuses</option>
                <option value="queued">Queued</option>
                <option value="sent">Sent</option>
                <option value="delivered">Delivered</option>
                <option value="failed">Failed</option>
              </select>
              <ChevronDownIcon className="select-shell-caret" />
            </label>

            <label className="select-shell">
              <span className="select-shell-label">Channel</span>
              <select
                className="input communication-select"
                value={channelFilter}
                onChange={(event) =>
                  setChannelFilter(
                    event.target.value as FilterValue<CommunicationRecord['channel']>,
                  )
                }
              >
                <option value="all">All Channels</option>
                <option value="email">Email</option>
                <option value="sms">SMS</option>
                <option value="push">Push</option>
              </select>
              <ChevronDownIcon className="select-shell-caret" />
            </label>

            <label className="select-shell">
              <span className="select-shell-label">Source</span>
              <select
                className="input communication-select"
                value={sourceFilter}
                onChange={(event) =>
                  setSourceFilter(
                    event.target.value as FilterValue<CommunicationRecord['triggerSource']>,
                  )
                }
              >
                <option value="all">All Sources</option>
                <option value="manual">Manual</option>
                <option value="workflow">Workflow</option>
                <option value="campaign">Campaign</option>
              </select>
              <ChevronDownIcon className="select-shell-caret" />
            </label>

            <label className="select-shell">
              <span className="select-shell-label">Sort</span>
              <select
                className="input communication-select"
                value={sortOrder}
                onChange={(event) => setSortOrder(event.target.value as 'desc' | 'asc')}
              >
                <option value="desc">Latest</option>
                <option value="asc">Oldest</option>
              </select>
              <ChevronDownIcon className="select-shell-caret" />
            </label>
          </div>
        </div>
      </Card>

      <div className="communication-list">
        {isRecordsLoading ? (
          <CommunicationsSkeleton />
        ) : recordsQuery.isError ? (
          <Card className="table-card">
            <EmptyState
              title="Communications could not be loaded"
              description="The communication log did not return. Retry once the workspace session is ready."
              actionLabel="Retry"
              onAction={() => void recordsQuery.refetch()}
            />
          </Card>
        ) : (recordsQuery.data?.items ?? []).length ? (
          (recordsQuery.data?.items ?? []).map((record) => (
            <Card
              key={record.id}
              className={`communication-record${record.id === highlightedId ? ' feedback-highlight' : ''}`}
            >
              <div className="communication-record-icon">
                <CommunicationIcon className="communication-record-icon-svg" />
              </div>

              <div className="communication-record-body">
                <div className="communication-record-head">
                  <div className="communication-record-title-wrap">
                    <p className="communication-record-title">
                      {record.payloadSnapshot.subject ?? buildCommunicationTitle(record)}
                    </p>
                    <span className={`status-pill status-${record.status}`}>
                      {humanize(record.status)}
                    </span>
                  </div>
                  <span className="communication-record-channel">
                    {record.channel.toUpperCase()}
                  </span>
                </div>

                <p className="communication-record-preview">
                  {record.payloadSnapshot.body?.trim() || 'No message preview is available.'}
                </p>

                <div className="communication-record-meta">
                  <span>{record.payloadSnapshot.to ?? 'Unknown recipient'}</span>
                  <span>{humanize(record.status)}</span>
                  <span>{humanize(record.triggerSource)}</span>
                  <span>{formatDate(record.createdAt)}</span>
                </div>
              </div>
            </Card>
          ))
        ) : (
          <Card className="table-card">
            <EmptyState
              title="No communication records yet"
              description="Create a communication to start building delivery history for this workspace."
              actionLabel="Create communication"
              onAction={() => setShowComposer(true)}
            />
          </Card>
        )}
      </div>

      <PaginationControls
        page={recordsQuery.data?.page ?? page}
        limit={recordsQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
        total={recordsQuery.data?.total ?? 0}
        totalPages={recordsQuery.data?.totalPages ?? 0}
        itemLabel="records"
        onPageChange={setPage}
      />

      {showComposer ? (
        <div
          className="modal-backdrop"
          onClick={() => setShowComposer(false)}
          role="presentation"
        >
          <div
            className="modal-panel compose-modal"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Create communication"
          >
            <div className="card-header">
              <div>
                <h2 className="card-title">Create communication</h2>
                <p className="card-copy">
                  Create and send a new message from one centered modal flow.
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowComposer(false)}
                aria-label="Close communication modal"
              >
                <CloseIcon className="button-icon" />
              </button>
            </div>

            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault();
                sendMutation.mutate();
              }}
            >
              <div className="form-grid">
                <label className="form-row">
                  <span>Channel</span>
                  <select
                    className="input"
                    value={form.channel}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        channel: event.target.value as typeof form.channel,
                      }))
                    }
                  >
                    <option value="email">Email</option>
                    <option value="sms">SMS</option>
                    <option value="push">Push</option>
                  </select>
                </label>

                <label className="form-row">
                  <span>Recipient</span>
                  {form.channel === 'push' ? (
                    <input
                      className="input"
                      value={form.to}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          to: event.target.value,
                          customerId: '',
                          recipientKey: '',
                        }))
                      }
                      placeholder="Push token..."
                    />
                  ) : (
                    <select
                      className="input"
                      value={form.recipientKey}
                      onChange={(event) => {
                        const option = recipientOptions.find(
                          (item) => item.value === event.target.value,
                        );

                        setForm((current) => ({
                          ...current,
                          recipientKey: event.target.value,
                          to: option?.to ?? '',
                          customerId: option?.customerId ?? '',
                        }));
                      }}
                    >
                      <option value="">Select contact...</option>
                      {recipientOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                </label>
              </div>

              <div className="form-grid">
                <label className="form-row">
                  <span>Template (optional)</span>
                  <select
                    className="input"
                    value={form.templateKey}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        templateKey: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select template...</option>
                    {(templatesQuery.data?.items ?? []).map((template) => (
                      <option key={template.id} value={template.key}>
                        {template.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="form-row">
                  <span>Subject</span>
                  <input
                    className="input"
                    value={form.subject}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        subject: event.target.value,
                      }))
                    }
                    placeholder="Email subject..."
                  />
                </label>
              </div>

              <label className="form-row">
                <span>Message</span>
                <textarea
                  className="input textarea"
                  value={form.body}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, body: event.target.value }))
                  }
                  placeholder="Type your message..."
                />
              </label>

              <label className="form-row">
                <span>Variables JSON</span>
                <textarea
                  className="input textarea"
                  value={form.variables}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      variables: event.target.value,
                    }))
                  }
                />
              </label>

              <div className="compose-modal-actions">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowComposer(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={sendMutation.isPending || !form.to}
                >
                  Send
                </Button>
              </div>
              <ActionStatus status={statusMap.compose} />
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function CommunicationsSkeleton() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, index) => (
        <Card key={index} className="communication-record">
          <Skeleton className="detail-skeleton-card" />
        </Card>
      ))}
    </>
  );
}

function buildCommunicationTitle(record: CommunicationRecord) {
  return `${humanize(record.channel)} ${humanize(record.triggerSource)}`;
}

function humanize(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

