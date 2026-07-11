import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActionStatus } from '@/components/app/action-status';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  ChevronDownIcon,
  PlusIcon,
  SearchIcon,
  WorkflowIcon,
} from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import {
  createWorkflowRule,
  deleteWorkflowRule,
  getWorkflowRun,
  getWorkflowRule,
  listWorkflowRules,
  listWorkflowRuns,
  updateWorkflowRule,
  type WorkflowRule,
} from '@/features/workflows/api/workflows-api';
import { OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { formatDate, parseJsonInput, stringifyJson } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';

type WorkflowForm = {
  name: string;
  description: string;
  eventKey: WorkflowRule['eventKey'];
  enabled: boolean;
  conditions: string;
  action: string;
};

type PageMode = 'list' | 'create' | 'detail';

const emptyWorkflowForm: WorkflowForm = {
  name: '',
  description: '',
  eventKey: 'customer_created',
  enabled: true,
  conditions: stringifyJson({ conditions: [] }),
  action: stringifyJson({
    type: 'sendMessage',
    channel: 'email',
    to: { source: 'customer.email' },
    body: 'Follow up with the customer.',
  }),
};

export function WorkflowsPage() {
  const queryClient = useQueryClient();
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const { reportError, reportPending, reportSuccess, statusMap } = useActionFeedback();
  const [pageMode, setPageMode] = useState<PageMode>('list');
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [createForm, setCreateForm] = useState(emptyWorkflowForm);
  const [editForm, setEditForm] = useState(emptyWorkflowForm);
  const [deleteTarget, setDeleteTarget] = useState<WorkflowRule | null>(null);

  const workflowsQuery = useQuery({
    queryKey: ['workflow-rules-gallery', queryScope],
    queryFn: () => listWorkflowRules({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const detailQuery = useQuery({
    queryKey: ['workflow-rule-detail', queryScope, selectedWorkflowId],
    queryFn: () => getWorkflowRule(selectedWorkflowId!),
    enabled: enabled && pageMode === 'detail' && Boolean(selectedWorkflowId),
  });

  const runsQuery = useQuery({
    queryKey: ['workflow-runs', queryScope, selectedWorkflowId],
    queryFn: () => listWorkflowRuns(selectedWorkflowId!, { page: 1, limit: OPTION_PAGE_SIZE }),
    enabled: enabled && pageMode === 'detail' && Boolean(selectedWorkflowId),
  });

  const runDetailQuery = useQuery({
    queryKey: ['workflow-run-detail', queryScope, selectedRunId],
    queryFn: () => getWorkflowRun(selectedRunId!),
    enabled: enabled && Boolean(selectedRunId),
  });

  useEffect(() => {
    if (!detailQuery.data) {
      return;
    }

    setEditForm({
      name: detailQuery.data.name,
      description: detailQuery.data.description ?? '',
      eventKey: detailQuery.data.eventKey,
      enabled: detailQuery.data.enabled,
      conditions: stringifyJson(detailQuery.data.conditions ?? {}),
      action: stringifyJson(detailQuery.data.action),
    });
  }, [detailQuery.data]);

  useEffect(() => {
    const items = runsQuery.data?.items ?? [];

    if (!items.length) {
      setSelectedRunId(null);
      return;
    }

    if (!selectedRunId || !items.some((run) => run.id === selectedRunId)) {
      setSelectedRunId(items[0].id);
    }
  }, [runsQuery.data?.items, selectedRunId]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['workflow-rules'] }),
      queryClient.invalidateQueries({ queryKey: ['workflow-rules-gallery'] }),
      queryClient.invalidateQueries({ queryKey: ['workflow-rule-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['workflow-runs'] }),
      queryClient.invalidateQueries({ queryKey: ['workflow-run-detail'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (form: WorkflowForm) =>
      createWorkflowRule({
        name: form.name,
        description: form.description || undefined,
        eventKey: form.eventKey,
        enabled: form.enabled,
        conditions: parseJsonInput(form.conditions, {}),
        action: parseJsonInput(form.action, {}),
      }),
    onMutate: () => {
      reportPending('workflow-create', 'Saving workflow...');
    },
    onSuccess: async (workflow) => {
      setCreateForm(emptyWorkflowForm);
      setSelectedWorkflowId(workflow.id);
      setPageMode('detail');
      setIsEditing(false);
      reportSuccess({
        scope: 'workflow-create',
        title: 'Workflow created',
        description: workflow.name,
        statusMessage: 'Saved successfully.',
        highlightId: workflow.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'workflow-create',
        title: 'Workflow creation failed',
        error,
        fallbackMessage: 'Workflow creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: async (form: WorkflowForm) => {
      if (!selectedWorkflowId || !detailQuery.data) {
        throw new Error('Workflow not selected.');
      }

      const input = buildWorkflowUpdatePayload(detailQuery.data, form);

      if (!Object.keys(input).length) {
        return detailQuery.data;
      }

      return updateWorkflowRule(selectedWorkflowId, input);
    },
    onMutate: () => {
      reportPending('workflow-edit', 'Saving workflow...');
    },
    onSuccess: async (workflow) => {
      setIsEditing(false);
      reportSuccess({
        scope: 'workflow-edit',
        title: 'Workflow updated',
        description: workflow.name,
        statusMessage: 'Saved successfully.',
        highlightId: workflow.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'workflow-edit',
        title: 'Workflow update failed',
        error,
        fallbackMessage: 'Workflow update failed.',
      }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({
      workflowId,
      enabled,
    }: {
      workflowId: string;
      enabled: boolean;
    }) => updateWorkflowRule(workflowId, { enabled }),
    onMutate: () => {
      reportPending('workflow-toggle', 'Updating workflow status...');
    },
    onSuccess: async (workflow) => {
      reportSuccess({
        scope: 'workflow-toggle',
        title: workflow.enabled ? 'Workflow activated' : 'Workflow paused',
        description: workflow.name,
        statusMessage: 'Saved successfully.',
        highlightId: workflow.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'workflow-toggle',
        title: 'Workflow status update failed',
        error,
        fallbackMessage: 'Workflow status update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteWorkflowRule,
    onMutate: () => {
      reportPending('workflow-delete', 'Deleting workflow...');
    },
    onSuccess: async (_, id) => {
      setDeleteTarget(null);
      if (selectedWorkflowId === id) {
        setSelectedWorkflowId(null);
        setSelectedRunId(null);
        setPageMode('list');
        setIsEditing(false);
      }
      reportSuccess({
        scope: 'workflow-delete',
        title: 'Workflow deleted',
        description: 'Workflow',
        statusMessage: 'Deleted successfully.',
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'workflow-delete',
        title: 'Workflow delete failed',
        error,
        fallbackMessage: 'Workflow delete failed.',
      }),
  });

  const items = workflowsQuery.data?.items ?? [];
  const filteredItems = useMemo(
    () =>
      items.filter((workflow) => {
        const matchesStatus =
          statusFilter === 'all'
            ? true
            : statusFilter === 'active'
              ? workflow.enabled
              : !workflow.enabled;
        const haystack = `${workflow.name} ${workflow.description ?? ''} ${workflow.eventKey}`.toLowerCase();
        const matchesSearch = search.trim()
          ? haystack.includes(search.trim().toLowerCase())
          : true;

        return matchesStatus && matchesSearch;
      }),
    [items, search, statusFilter],
  );

  const activeWorkflow = detailQuery.data;
  const isWorkflowsLoading =
    !enabled || workflowsQuery.isLoading || (workflowsQuery.isFetching && !workflowsQuery.data);
  const activeStatus =
    pageMode === 'create' ? statusMap['workflow-create'] : statusMap['workflow-edit'];

  const openList = () => {
    setPageMode('list');
    setSelectedWorkflowId(null);
    setSelectedRunId(null);
    setIsEditing(false);
  };

  const openCreate = () => {
    setCreateForm(emptyWorkflowForm);
    setPageMode('create');
    setSelectedWorkflowId(null);
    setSelectedRunId(null);
    setIsEditing(true);
  };

  const openDetail = (id: string) => {
    setSelectedWorkflowId(id);
    setPageMode('detail');
    setIsEditing(false);
  };

  if (pageMode === 'create') {
    return (
      <div className="page-grid">
        <PageHeader
          title="Create Workflow"
          description="Create an automation rule using the workflow structure already supported by the backend."
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openList}>
                Back
              </Button>
              <Button
                onClick={() => createMutation.mutate(createForm)}
                disabled={createMutation.isPending}
              >
                Create workflow
              </Button>
            </div>
          }
        />

        <Card className="table-card detail-panel-card">
          <WorkflowFormFields form={createForm} setForm={setCreateForm} />
          <div className="detail-form-actions">
            <Button variant="ghost" onClick={openList}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate(createForm)}
              disabled={createMutation.isPending}
            >
              Create workflow
            </Button>
          </div>
          <ActionStatus status={activeStatus} />
        </Card>
      </div>
    );
  }

  if (pageMode === 'detail') {
    return (
      <div className="page-grid">
        <PageHeader
          title={isEditing ? 'Edit Workflow' : activeWorkflow?.name ?? 'Workflow'}
          description={
            isEditing
              ? 'Edit the selected automation rule and keep the same trigger model.'
              : activeWorkflow?.description ?? 'Inspect the selected automation rule.'
          }
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openList}>
                Back
              </Button>
              {activeWorkflow ? (
                isEditing ? (
                  <Button
                    onClick={() => updateMutation.mutate(editForm)}
                    disabled={updateMutation.isPending}
                  >
                    Save changes
                  </Button>
                ) : (
                  <Button onClick={() => setIsEditing(true)}>Edit</Button>
                )
              ) : null}
            </div>
          }
        />

        {!enabled || detailQuery.isLoading ? (
          <WorkflowDetailSkeleton />
        ) : detailQuery.isError || !activeWorkflow ? (
          <Card className="table-card">
            <EmptyState
              title="Workflow detail could not be loaded"
              description="This workflow did not return from the server. Go back to the list and retry."
              actionLabel="Back to workflows"
              onAction={openList}
            />
          </Card>
        ) : (
          <>
            <div className="detail-summary-grid">
              <DetailMetric
                label="Status"
                value={activeWorkflow.enabled ? 'Active' : 'Inactive'}
                helper="Current workflow state"
              />
              <DetailMetric
                label="Runs"
                value={activeWorkflow.runCount}
                helper="Total execution count"
              />
              <DetailMetric
                label="Last Run"
                value={formatDate(activeWorkflow.lastRunAt)}
                helper="Most recent execution"
              />
            </div>

            {isEditing ? (
              <Card className="table-card detail-panel-card">
                <WorkflowFormFields form={editForm} setForm={setEditForm} />
                <div className="detail-form-actions">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (detailQuery.data) {
                        setEditForm({
                          name: detailQuery.data.name,
                          description: detailQuery.data.description ?? '',
                          eventKey: detailQuery.data.eventKey,
                          enabled: detailQuery.data.enabled,
                          conditions: stringifyJson(detailQuery.data.conditions ?? {}),
                          action: stringifyJson(detailQuery.data.action),
                        });
                      }
                      setIsEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setDeleteTarget(activeWorkflow)}
                    disabled={deleteMutation.isPending}
                  >
                    Delete
                  </Button>
                  <Button
                    onClick={() => updateMutation.mutate(editForm)}
                    disabled={updateMutation.isPending}
                  >
                    Save changes
                  </Button>
                </div>
                <ActionStatus status={activeStatus} />
              </Card>
            ) : (
              <>
                <div className="module-grid">
                  <Card className="table-card detail-panel-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Trigger Conditions</h2>
                        <p className="card-copy">Stored JSON condition payload for this rule.</p>
                      </div>
                    </div>
                    <pre className="helper-text code-block">
                      {stringifyJson(activeWorkflow.conditions ?? {})}
                    </pre>
                  </Card>

                  <Card className="table-card detail-panel-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Action Payload</h2>
                        <p className="card-copy">The current action block executed by the workflow.</p>
                      </div>
                    </div>
                    <pre className="helper-text code-block">
                      {stringifyJson(activeWorkflow.action)}
                    </pre>
                  </Card>
                </div>

                <div className="module-grid">
                  <Card className="table-card detail-panel-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Run History</h2>
                        <p className="card-copy">Latest workflow executions for this rule.</p>
                      </div>
                    </div>

                    {runsQuery.data?.items.length ? (
                      <div className="list">
                        {runsQuery.data.items.map((run) => (
                          <button
                            key={run.id}
                            type="button"
                            className={`list-item selectable-card${run.id === selectedRunId ? ' selected-card' : ''}`}
                            onClick={() => setSelectedRunId(run.id)}
                          >
                            <div className="stack-tight">
                              <p className="list-item-title">{toSentenceCase(run.status)}</p>
                              <p className="list-item-copy">
                                {formatDate(run.createdAt)}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <EmptyState
                        title="No workflow runs yet"
                        description="Runs will appear here after this workflow is triggered."
                      />
                    )}
                  </Card>

                  <Card className="table-card detail-panel-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Run Detail</h2>
                        <p className="card-copy">Snapshot and communication result for the selected run.</p>
                      </div>
                    </div>

                    {runDetailQuery.data ? (
                      <pre className="helper-text code-block">
                        {JSON.stringify(
                          {
                            status: runDetailQuery.data.status,
                            eventSnapshot: runDetailQuery.data.eventSnapshot,
                            result: runDetailQuery.data.result,
                            errorMessage: runDetailQuery.data.errorMessage,
                            communicationRecords: runDetailQuery.data.communicationRecords,
                          },
                          null,
                          2,
                        )}
                      </pre>
                    ) : (
                      <EmptyState
                        title="Select a workflow run"
                        description="Choose a run from the history list to inspect its payload and result."
                      />
                    )}
                  </Card>
                </div>
              </>
            )}
          </>
        )}

        {deleteTarget ? (
          <div
            className="modal-backdrop"
            onClick={() => {
              if (!deleteMutation.isPending) {
                setDeleteTarget(null);
              }
            }}
            role="presentation"
          >
            <div
              className="modal-panel confirm-modal"
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Delete workflow confirmation"
            >
              <div className="stack">
                <div className="stack-tight">
                  <h2 className="card-title">Delete workflow</h2>
                  <p className="card-copy">
                    <strong>{deleteTarget.name}</strong> will be removed from the active workflow list.
                  </p>
                </div>

                <div className="people-modal-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={deleteMutation.isPending}
                    onClick={() => setDeleteTarget(null)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(deleteTarget.id)}
                  >
                    {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
                  </Button>
                </div>

                <ActionStatus status={statusMap['workflow-delete']} />
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Workflows"
        description="Automate processes with custom workflows."
        actions={
          <Button className="btn-create" onClick={openCreate}>
            <PlusIcon className="button-icon" />
            New Workflow
          </Button>
        }
      />

      <div className="surface-toolbar surface-toolbar-spread">
        <label className="toolbar-search">
          <SearchIcon className="toolbar-search-icon" />
          <input
            className="toolbar-search-input"
            placeholder="Search workflows..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <label className="select-shell">
          <span className="select-shell-label">Status</span>
          <select
            className="input communication-select"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as typeof statusFilter)
            }
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <ChevronDownIcon className="select-shell-caret" />
        </label>
      </div>

      {isWorkflowsLoading ? (
        <WorkflowListSkeleton />
      ) : workflowsQuery.isError ? (
        <Card className="table-card">
          <EmptyState
            title="Workflows could not be loaded"
            description="The workflow list did not return. Retry once the workspace session is ready."
            actionLabel="Retry"
            onAction={() => void workflowsQuery.refetch()}
          />
        </Card>
      ) : filteredItems.length ? (
        <div className="workflow-list-shell">
          {filteredItems.map((workflow) => (
            <button
              key={workflow.id}
              type="button"
              className="workflow-list-card"
              onClick={() => openDetail(workflow.id)}
            >
              <div className="workflow-list-card-main">
                <span className="crm-icon-tile">
                  <WorkflowIcon className="crm-icon" />
                </span>
                <div className="stack-tight">
                  <div className="inline-actions">
                    <p className="list-item-title">{workflow.name}</p>
                    <span className={`status-pill status-${workflow.enabled ? 'active' : 'canceled'}`}>
                      {workflow.enabled ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="list-item-copy">
                    {workflow.description ?? 'No description provided.'}
                  </p>
                  <div className="workflow-inline-meta">
                    <span>{workflow.runCount} runs</span>
                    <span>Trigger: {toSentenceCase(workflow.eventKey)}</span>
                    <span>Last run: {formatDate(workflow.lastRunAt)}</span>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant={workflow.enabled ? 'ghost' : 'secondary'}
                onClick={(event) => {
                  event.stopPropagation();
                  toggleMutation.mutate({
                    workflowId: workflow.id,
                    enabled: !workflow.enabled,
                  });
                }}
                disabled={toggleMutation.isPending}
              >
                {workflow.enabled ? 'Pause' : 'Activate'}
              </Button>
            </button>
          ))}
        </div>
      ) : (
        <Card className="table-card">
          <EmptyState
            title="No workflows yet"
            description="Create an automation rule to start orchestrating CRM events."
            actionLabel="Create workflow"
            onAction={openCreate}
          />
        </Card>
      )}

      <ActionStatus status={statusMap['workflow-toggle']} />
    </div>
  );
}

function WorkflowFormFields({
  form,
  setForm,
}: {
  form: WorkflowForm;
  setForm: React.Dispatch<React.SetStateAction<WorkflowForm>>;
}) {
  return (
    <div className="form-stack">
      <Field label="Name">
        <Input
          value={form.name}
          onChange={(event) =>
            setForm((current) => ({ ...current, name: event.target.value }))
          }
        />
      </Field>

      <Field label="Description">
        <Input
          value={form.description}
          onChange={(event) =>
            setForm((current) => ({ ...current, description: event.target.value }))
          }
        />
      </Field>

      <div className="form-grid">
        <Field label="Event key">
          <select
            className="input"
            value={form.eventKey}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                eventKey: event.target.value as WorkflowRule['eventKey'],
              }))
            }
          >
            <option value="customer_created">Customer created</option>
            <option value="deal_stage_changed">Deal stage changed</option>
            <option value="task_overdue">Task overdue</option>
          </select>
        </Field>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(event) =>
              setForm((current) => ({ ...current, enabled: event.target.checked }))
            }
          />
          <span>Workflow enabled</span>
        </label>
      </div>

      <Field label="Conditions JSON">
        <textarea
          className="input textarea"
          value={form.conditions}
          onChange={(event) =>
            setForm((current) => ({ ...current, conditions: event.target.value }))
          }
        />
      </Field>

      <Field label="Action JSON">
        <textarea
          className="input textarea"
          value={form.action}
          onChange={(event) =>
            setForm((current) => ({ ...current, action: event.target.value }))
          }
        />
      </Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="form-row">
      <span>{label}</span>
      {children}
    </label>
  );
}

function DetailMetric({
  label,
  value,
  helper,
}: {
  label: string;
  value: string | number;
  helper: string;
}) {
  return (
    <Card className="table-card detail-metric-card">
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <p className="helper-text">{helper}</p>
    </Card>
  );
}

function buildWorkflowUpdatePayload(
  workflow: WorkflowRule,
  form: WorkflowForm,
) {
  const input: {
    name?: string;
    description?: string;
    eventKey?: WorkflowRule['eventKey'];
    enabled?: boolean;
    conditions?: Record<string, unknown>;
    action?: Record<string, unknown>;
  } = {};

  if (form.name !== workflow.name) {
    input.name = form.name;
  }

  if ((form.description || undefined) !== (workflow.description ?? undefined)) {
    input.description = form.description || undefined;
  }

  if (form.eventKey !== workflow.eventKey) {
    input.eventKey = form.eventKey;
  }

  if (form.enabled !== workflow.enabled) {
    input.enabled = form.enabled;
  }

  const parsedConditions = parseJsonInput(form.conditions, {});
  if (JSON.stringify(parsedConditions) !== JSON.stringify(workflow.conditions ?? {})) {
    input.conditions = parsedConditions;
  }

  const parsedAction = parseJsonInput(form.action, {});
  if (JSON.stringify(parsedAction) !== JSON.stringify(workflow.action)) {
    input.action = parsedAction;
  }

  return input;
}

function toSentenceCase(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function WorkflowListSkeleton() {
  return (
    <div className="workflow-list-shell">
      {Array.from({ length: 4 }).map((_, index) => (
        <Card key={index} className="table-card">
          <Skeleton className="detail-skeleton-card" />
        </Card>
      ))}
    </div>
  );
}

function WorkflowDetailSkeleton() {
  return (
    <div className="page-grid">
      <div className="detail-summary-grid">
        {Array.from({ length: 3 }).map((_, index) => (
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
    </div>
  );
}
