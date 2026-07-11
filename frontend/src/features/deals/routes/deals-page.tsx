import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActionStatus } from '@/components/app/action-status';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { PageToolbar } from '@/components/app/page-toolbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { BuildingIcon, PlusIcon, SearchIcon, UsersIcon } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { listCustomers } from '@/features/customers/api/customers-api';
import {
  createDeal,
  deleteDeal,
  getDeal,
  listDeals,
  updateDeal,
  updateDealStage,
  type Deal,
} from '@/features/deals/api/deals-api';
import { createNote, listNotes } from '@/features/notes/api/notes-api';
import { listPeople } from '@/features/people/api/people-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { formatCurrency, formatDate } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';
import { useUnsavedChangesGuard } from '@/lib/ui/use-unsaved-changes-guard';
import { useLocation } from 'react-router-dom';

type DealForm = {
  customerId: string;
  title: string;
  value: string;
  currency: string;
};

type DealFormErrors = {
  customerId?: string;
  title?: string;
};

type PageMode = 'board' | 'create' | 'detail';

const emptyDealForm: DealForm = {
  customerId: '',
  title: '',
  value: '',
  currency: 'USD',
};

const stageDefinitions: Array<{
  id: Deal['stage'];
  label: string;
  probability: number;
}> = [
  { id: 'new', label: 'Lead', probability: 20 },
  { id: 'contacted', label: 'Contacted', probability: 30 },
  { id: 'qualified', label: 'Qualified', probability: 40 },
  { id: 'proposal_sent', label: 'Proposal', probability: 60 },
  { id: 'negotiation', label: 'Negotiation', probability: 75 },
  { id: 'won', label: 'Closed Won', probability: 100 },
  { id: 'lost', label: 'Closed Lost', probability: 0 },
];

export function DealsPage() {
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { clearStatus, reportError, reportPending, reportSuccess, statusMap } =
    useActionFeedback();
  const [pageMode, setPageMode] = useState<PageMode>('board');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [createForm, setCreateForm] = useState<DealForm>(emptyDealForm);
  const [editForm, setEditForm] = useState<DealForm>(emptyDealForm);
  const [createErrors, setCreateErrors] = useState<DealFormErrors>({});
  const [editErrors, setEditErrors] = useState<DealFormErrors>({});
  const [noteContent, setNoteContent] = useState('');
  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dropStage, setDropStage] = useState<Deal['stage'] | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Deal | null>(null);

  const dealsQuery = useQuery({
    queryKey: ['deals-board', queryScope, search],
    queryFn: () =>
      listDeals({
        q: search.trim() || undefined,
        page: 1,
        limit: OPTION_PAGE_SIZE,
      }),
    enabled,
  });

  const accountsQuery = useQuery({
    queryKey: ['deal-accounts', queryScope],
    queryFn: () => listCustomers({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const peopleQuery = useQuery({
    queryKey: ['deal-people', queryScope],
    queryFn: () => listPeople({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const detailQuery = useQuery({
    queryKey: ['deal-detail', queryScope, selectedDealId],
    queryFn: () => getDeal(selectedDealId!),
    enabled: enabled && pageMode === 'detail' && Boolean(selectedDealId),
  });

  const notesQuery = useQuery({
    queryKey: ['deal-notes', queryScope, selectedDealId],
    queryFn: () =>
      listNotes({
        entityType: 'deal',
        entityId: selectedDealId!,
        page: 1,
        limit: 5,
      }),
    enabled: enabled && pageMode === 'detail' && Boolean(selectedDealId),
  });

  const customerOptions = useMemo<ComboboxOption[]>(
    () => buildNamedOptions([...(accountsQuery.data?.items ?? []), ...(peopleQuery.data?.items ?? [])]),
    [accountsQuery.data?.items, peopleQuery.data?.items],
  );

  const isDirty = useMemo(() => {
    if (pageMode === 'create') {
      return JSON.stringify(createForm) !== JSON.stringify(emptyDealForm);
    }

    if (pageMode === 'detail' && isEditing && detailQuery.data) {
      return Object.keys(buildDealUpdatePayload(detailQuery.data, editForm)).length > 0;
    }

    return false;
  }, [createForm, detailQuery.data, editForm, isEditing, pageMode]);

  const unsavedGuard = useUnsavedChangesGuard(
    Boolean(
      (pageMode === 'create' || (pageMode === 'detail' && isEditing)) &&
        isDirty,
    ),
  );

  useEffect(() => {
    if (!detailQuery.data) {
      return;
    }

    setEditForm({
      customerId: detailQuery.data.customerId,
      title: detailQuery.data.title,
      value:
        detailQuery.data.value !== null && detailQuery.data.value !== undefined
          ? String(detailQuery.data.value)
          : '',
      currency: detailQuery.data.currency ?? 'USD',
    });
  }, [detailQuery.data]);

  useEffect(() => {
    if (
      typeof location.state === 'object' &&
      location.state &&
      'openEntityType' in location.state &&
      location.state.openEntityType === 'deal' &&
      'openEntityId' in location.state &&
      typeof location.state.openEntityId === 'string'
    ) {
      openDetail(location.state.openEntityId);
    }
  }, [location.key]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['deals'] }),
      queryClient.invalidateQueries({ queryKey: ['deals-board'] }),
      queryClient.invalidateQueries({ queryKey: ['deal-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['deal-notes'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (form: DealForm) =>
      createDeal({
        customerId: form.customerId,
        title: form.title,
        value: form.value ? Number(form.value) : undefined,
        currency: form.currency || undefined,
      }),
    onMutate: () => {
      reportPending('deal-create', 'Saving deal...');
    },
    onSuccess: async (deal) => {
      setCreateForm(emptyDealForm);
      setCreateErrors({});
      setSelectedDealId(deal.id);
      setPageMode('detail');
      setIsEditing(false);
      reportSuccess({
        scope: 'deal-create',
        title: 'Deal created',
        description: deal.title,
        statusMessage: 'Saved successfully.',
        highlightId: deal.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'deal-create',
        title: 'Deal creation failed',
        error,
        fallbackMessage: 'Deal creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: async (form: DealForm) => {
      if (!selectedDealId || !detailQuery.data) {
        throw new Error('Deal not selected.');
      }

      const input = buildDealUpdatePayload(detailQuery.data, form);

      if (!Object.keys(input).length) {
        return detailQuery.data;
      }

      return updateDeal(selectedDealId, input);
    },
    onMutate: () => {
      reportPending('deal-edit', 'Saving deal...');
    },
    onSuccess: async (deal) => {
      setIsEditing(false);
      setEditErrors({});
      reportSuccess({
        scope: 'deal-edit',
        title: 'Deal updated',
        description: deal.title,
        statusMessage: 'Saved successfully.',
        highlightId: deal.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'deal-edit',
        title: 'Deal update failed',
        error,
        fallbackMessage: 'Deal update failed.',
      }),
  });

  const stageMutation = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: Deal['stage'] }) =>
      updateDealStage(id, stage),
    onMutate: () => {
      reportPending('deal-stage', 'Updating stage...');
    },
    onSuccess: async (deal) => {
      setDraggedDealId(null);
      setDropStage(null);
      reportSuccess({
        scope: 'deal-stage',
        title: 'Deal stage updated',
        description: `${deal.title} moved to ${getStageMeta(deal.stage).label}.`,
        statusMessage: 'Saved successfully.',
        highlightId: deal.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'deal-stage',
        title: 'Stage update failed',
        error,
        fallbackMessage: 'Stage update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteDeal,
    onMutate: () => {
      reportPending('deal-delete', 'Deleting deal...');
    },
    onSuccess: async () => {
      const deletedId = deleteTarget?.id ?? null;
      setDeleteTarget(null);
      if (selectedDealId === deletedId) {
        setSelectedDealId(null);
        setPageMode('board');
        setIsEditing(false);
      }
      reportSuccess({
        scope: 'deal-delete',
        title: 'Deal deleted',
        description: 'Deal',
        statusMessage: 'Deleted successfully.',
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'deal-delete',
        title: 'Deal delete failed',
        error,
        fallbackMessage: 'Deal delete failed.',
      }),
  });

  const createNoteMutation = useMutation({
    mutationFn: ({ entityId, content }: { entityId: string; content: string }) =>
      createNote({
        entityType: 'deal',
        entityId,
        content,
      }),
    onMutate: () => {
      reportPending('deal-note', 'Saving note...');
    },
    onSuccess: async (note) => {
      setNoteContent('');
      reportSuccess({
        scope: 'deal-note',
        title: 'Activity added',
        description: note.title ?? note.type,
        statusMessage: 'Saved successfully.',
        highlightId: note.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'deal-note',
        title: 'Activity save failed',
        error,
        fallbackMessage: 'Activity save failed.',
      }),
  });

  const items = dealsQuery.data?.items ?? [];
  const groupedDeals = useMemo(
    () =>
      stageDefinitions.map((stage) => {
        const stageItems = items.filter((deal) => deal.stage === stage.id);
        return {
          ...stage,
          totalValue: stageItems.reduce((sum, deal) => sum + (deal.value ?? 0), 0),
          items: stageItems,
        };
      }),
    [items],
  );

  const pipelineValue = items
    .filter((deal) => deal.stage !== 'won' && deal.stage !== 'lost')
    .reduce((sum, deal) => sum + (deal.value ?? 0), 0);
  const weightedPipeline = items
    .filter((deal) => deal.stage !== 'won' && deal.stage !== 'lost')
    .reduce((sum, deal) => {
      const probability = getStageMeta(deal.stage).probability;
      return sum + ((deal.value ?? 0) * probability) / 100;
    }, 0);
  const wonRevenue = items
    .filter((deal) => deal.stage === 'won')
    .reduce((sum, deal) => sum + (deal.value ?? 0), 0);

  const activeDeal = detailQuery.data;
  const noteItems = notesQuery.data?.items ?? [];

  function openBoard() {
    const next = () => {
      clearStatus('deal-create');
      clearStatus('deal-edit');
      clearStatus('deal-note');
      setCreateErrors({});
      setEditErrors({});
      setPageMode('board');
      setSelectedDealId(null);
      setIsEditing(false);
    };

    if (isDirty) {
      unsavedGuard.request(next);
      return;
    }

    next();
  }

  function openCreate() {
    clearStatus('deal-create');
    clearStatus('deal-edit');
    setCreateErrors({});
    setCreateForm(emptyDealForm);
    setPageMode('create');
    setSelectedDealId(null);
    setIsEditing(true);
  }

  function openDetail(dealId: string) {
    const next = () => {
      clearStatus('deal-edit');
      clearStatus('deal-note');
      setEditErrors({});
      setSelectedDealId(dealId);
      setPageMode('detail');
      setIsEditing(false);
    };

    if (isDirty) {
      unsavedGuard.request(next);
      return;
    }

    next();
  }

  if (pageMode === 'create') {
    return (
      <div className="page-grid">
        <PageHeader
          title="New Deal"
          description="Create a new pipeline card using the current deal model."
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openBoard}>
                Back
              </Button>
              <Button
                onClick={() => {
                  const nextErrors = validateDealForm(createForm);
                  setCreateErrors(nextErrors);

                  if (hasDealErrors(nextErrors)) {
                    return;
                  }

                  createMutation.mutate(createForm);
                }}
                disabled={createMutation.isPending}
              >
                Create deal
              </Button>
            </div>
          }
        />

        <Card className="table-card detail-panel-card">
          <DealFormFields
            form={createForm}
            setForm={setCreateForm}
            customerOptions={customerOptions}
            errors={createErrors}
          />
          <div className="detail-form-actions">
            <Button variant="ghost" onClick={openBoard}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const nextErrors = validateDealForm(createForm);
                setCreateErrors(nextErrors);

                if (hasDealErrors(nextErrors)) {
                  return;
                }

                createMutation.mutate(createForm);
              }}
              disabled={createMutation.isPending}
            >
              Create deal
            </Button>
          </div>
          <ActionStatus status={statusMap['deal-create']} />
        </Card>
      </div>
    );
  }

  if (pageMode === 'detail') {
    return (
      <div className="page-grid">
        <PageHeader
          title={isEditing ? 'Edit Deal' : activeDeal?.title ?? 'Deal'}
          description={
            isEditing
              ? 'Update the selected deal using the current create-deal fields.'
              : activeDeal?.customer?.name ?? 'Inspect the selected opportunity.'
          }
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openBoard}>
                Back
              </Button>
              {activeDeal ? (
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

        {detailQuery.isLoading ? (
          <DetailSkeleton />
        ) : detailQuery.isError || !activeDeal ? (
          <Card className="table-card">
            <EmptyState
              title="Deal detail could not be loaded"
              description="This opportunity did not return from the server. Go back to the board and try again."
              actionLabel="Back to board"
              onAction={openBoard}
            />
          </Card>
        ) : (
          <>
            <div className="deal-detail-badges">
              <span className={`status-pill status-${activeDeal.stage}`}>
                {getStageMeta(activeDeal.stage).label}
              </span>
              <span className="badge badge-neutral">
                {getStageMeta(activeDeal.stage).probability}% probability
              </span>
            </div>

            <Card className="table-card deal-progress-card">
              <div className="card-header">
                <div>
                  <h2 className="card-title">Deal Progress</h2>
                  <p className="card-copy">Current position inside your sales pipeline.</p>
                </div>
                <strong>{getStageMeta(activeDeal.stage).label}</strong>
              </div>

              <div className="deal-progress-track">
                <div
                  className="deal-progress-fill"
                  style={{
                    width: `${(stageDefinitions.findIndex((stage) => stage.id === activeDeal.stage) /
                      Math.max(stageDefinitions.length - 1, 1)) *
                      100}%`,
                  }}
                />
              </div>

              <div className="deal-progress-labels">
                {stageDefinitions.map((stage) => (
                  <span
                    key={stage.id}
                    className={stage.id === activeDeal.stage ? 'is-active' : undefined}
                  >
                    {stage.label}
                  </span>
                ))}
              </div>
            </Card>

            {isEditing ? (
              <Card className="table-card detail-panel-card">
                <DealFormFields
                  form={editForm}
                  setForm={setEditForm}
                  customerOptions={customerOptions}
                  errors={editErrors}
                />
                <div className="detail-form-actions">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (detailQuery.data) {
                        setEditForm({
                          customerId: detailQuery.data.customerId,
                          title: detailQuery.data.title,
                          value:
                            detailQuery.data.value !== null &&
                            detailQuery.data.value !== undefined
                              ? String(detailQuery.data.value)
                              : '',
                          currency: detailQuery.data.currency ?? 'USD',
                        });
                      }
                      setEditErrors({});
                      setIsEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setDeleteTarget(activeDeal)}
                    disabled={deleteMutation.isPending}
                  >
                    Delete
                  </Button>
                  <Button
                    onClick={() => {
                      const nextErrors = validateDealForm(editForm);
                      setEditErrors(nextErrors);

                      if (hasDealErrors(nextErrors)) {
                        return;
                      }

                      updateMutation.mutate(editForm);
                    }}
                    disabled={updateMutation.isPending}
                  >
                    Save changes
                  </Button>
                </div>
                <ActionStatus status={statusMap['deal-edit']} />
              </Card>
            ) : (
              <>
                <div className="module-grid">
                  <Card className="table-card detail-panel-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Deal Details</h2>
                        <p className="card-copy">Current amount, customer, owner, and currency.</p>
                      </div>
                    </div>

                    <div className="deal-detail-grid">
                      <div className="deal-detail-tile">
                        <span className="helper-text">Value</span>
                        <strong>{formatCurrency(activeDeal.value, activeDeal.currency ?? 'USD')}</strong>
                      </div>
                      <div className="deal-detail-tile">
                        <span className="helper-text">Customer</span>
                        <strong>{activeDeal.customer?.name ?? activeDeal.customerId}</strong>
                      </div>
                      <div className="deal-detail-tile">
                        <span className="helper-text">Owner</span>
                        <strong>{activeDeal.owner?.fullName ?? activeDeal.ownerId}</strong>
                      </div>
                      <div className="deal-detail-tile">
                        <span className="helper-text">Currency</span>
                        <strong>{activeDeal.currency ?? 'USD'}</strong>
                      </div>
                    </div>
                  </Card>

                  <Card className="table-card detail-panel-card">
                    <div className="card-header">
                      <div>
                        <h2 className="card-title">Dates</h2>
                        <p className="card-copy">Stored timestamps for this deal.</p>
                      </div>
                    </div>

                    <div className="info-list">
                      <div className="info-row">
                        <span>Created</span>
                        <strong>{formatDate(activeDeal.createdAt)}</strong>
                      </div>
                      <div className="info-row">
                        <span>Updated</span>
                        <strong>{formatDate(activeDeal.updatedAt)}</strong>
                      </div>
                      <div className="info-row">
                        <span>Probability</span>
                        <strong>{getStageMeta(activeDeal.stage).probability}%</strong>
                      </div>
                    </div>
                  </Card>
                </div>

                <Card className="table-card detail-panel-card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Recent Activity</h2>
                      <p className="card-copy">Existing deal notes and manually added activity.</p>
                    </div>
                  </div>

                  {noteItems.length ? (
                    <div className="list">
                      {noteItems.map((note) => (
                        <div key={note.id} className="list-item">
                          <div className="stack-tight">
                            <p className="list-item-title">{note.title ?? note.type}</p>
                            <p className="list-item-copy">{note.content}</p>
                          </div>
                          <span className="helper-text">{formatDate(note.activityAt)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="No activity yet"
                      description="Use the activity form below to add the first note for this deal."
                    />
                  )}

                  <form
                    className="form-stack"
                    onSubmit={(event) => {
                      event.preventDefault();
                      createNoteMutation.mutate({
                        entityId: activeDeal.id,
                        content: noteContent,
                      });
                    }}
                  >
                    <label className="form-row">
                      <span>Add activity</span>
                      <textarea
                        className="input textarea"
                        value={noteContent}
                        onChange={(event) => setNoteContent(event.target.value)}
                      />
                    </label>
                    <div className="detail-form-actions">
                      <Button
                        type="submit"
                        disabled={createNoteMutation.isPending || !noteContent.trim()}
                      >
                        Add activity
                      </Button>
                    </div>
                    <ActionStatus status={statusMap['deal-note']} />
                  </form>
                </Card>
              </>
            )}
          </>
        )}

        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Delete deal"
          description={
            deleteTarget
              ? `${deleteTarget.title} will be removed from the active deal board.`
              : ''
          }
          confirmLabel={deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          tone="danger"
          busy={deleteMutation.isPending}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            if (deleteTarget) {
              deleteMutation.mutate(deleteTarget.id);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="page-grid">
      <PageHeader
        title="Deals"
        description={`${dealsQuery.data?.total ?? 0} deals across your pipeline.`}
      />

      <div className="summary-strip">
        <DetailMetric
          label="Pipeline Value"
          value={formatCompactCurrency(pipelineValue)}
          helper="Open pipeline amount"
        />
        <DetailMetric
          label="Weighted Pipeline"
          value={formatCompactCurrency(weightedPipeline)}
          helper="Probability-adjusted value"
        />
        <DetailMetric
          label="Won Revenue"
          value={formatCompactCurrency(wonRevenue)}
          helper="Closed won total"
        />
      </div>

      <PageToolbar
        search={
          <label className="toolbar-search">
            <SearchIcon className="toolbar-search-icon" />
            <input
              className="toolbar-search-input"
              placeholder="Search deals..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        }
        actions={
          <Button className="btn-create" onClick={openCreate}>
            <PlusIcon className="button-icon" />
            New Deal
          </Button>
        }
      />

      {dealsQuery.isLoading ? (
        <DealBoardSkeleton />
      ) : (
        items.length ? (
        <div className="deal-board-grid">
          {groupedDeals.map((stage) => (
            <div
              key={stage.id}
              className={`deal-board-column deal-stage-${stage.id}${dropStage === stage.id ? ' deal-board-column-active' : ''}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDropStage(stage.id);
              }}
              onDragLeave={() => {
                if (dropStage === stage.id) {
                  setDropStage(null);
                }
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDropStage(null);

                if (!draggedDealId) {
                  return;
                }

                const draggedDeal = items.find((deal) => deal.id === draggedDealId);
                if (!draggedDeal || draggedDeal.stage === stage.id) {
                  setDraggedDealId(null);
                  return;
                }

                stageMutation.mutate({ id: draggedDealId, stage: stage.id });
              }}
            >
              <div className="deal-board-column-header">
                <div>
                  <p className="pipeline-column-title">{stage.label}</p>
                  <p className="pipeline-column-total">
                    {stage.items.length} deal{stage.items.length === 1 ? '' : 's'}
                  </p>
                </div>
                <span className="badge badge-neutral">
                  {formatCompactCurrency(stage.totalValue)}
                </span>
              </div>

              {stage.items.length ? (
                <div className="deal-board-stack">
                  {stage.items.map((deal) => (
                    <button
                      key={deal.id}
                      type="button"
                      className="deal-board-card"
                      draggable
                      onDragStart={() => setDraggedDealId(deal.id)}
                      onDragEnd={() => {
                        setDraggedDealId(null);
                        setDropStage(null);
                      }}
                      onClick={() => openDetail(deal.id)}
                    >
                      <div className="inline-actions">
                        <strong className="deal-ticket-title">{deal.title}</strong>
                        <span className="badge badge-neutral">
                          {getStageMeta(deal.stage).probability}%
                        </span>
                      </div>
                      <p className="deal-ticket-copy">
                        {deal.customer?.name ?? deal.customerId}
                      </p>
                      <p className="deal-ticket-title">
                        {formatCurrency(deal.value, deal.currency ?? 'USD')}
                      </p>
                      <div className="deal-board-card-footer">
                        <span className="helper-text">
                          {deal.owner?.fullName ?? 'Unassigned owner'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="empty-panel">Drop deals here.</div>
              )}
            </div>
          ))}
        </div>
        ) : (
          <Card className="table-card">
            <EmptyState
              title="No deals in the pipeline"
              description="Create the first deal to start tracking pipeline value, probability, and stage movement."
              actionLabel="Create deal"
              onAction={openCreate}
            />
          </Card>
        )
      )}

      <ActionStatus status={statusMap['deal-stage']} />
      <ConfirmDialog
        open={unsavedGuard.isOpen}
        title="Discard unsaved changes?"
        description="You have unsaved deal changes. Leave without saving, or stay and finish editing."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
        onCancel={unsavedGuard.cancel}
        onConfirm={unsavedGuard.confirm}
      />
    </div>
  );
}

function DealFormFields({
  form,
  setForm,
  customerOptions,
  errors,
}: {
  form: DealForm;
  setForm: React.Dispatch<React.SetStateAction<DealForm>>;
  customerOptions: ComboboxOption[];
  errors: DealFormErrors;
}) {
  return (
    <div className="form-stack">
      <Field label="Customer" error={errors.customerId}>
        <Combobox
          options={customerOptions}
          value={form.customerId}
          invalid={Boolean(errors.customerId)}
          onChange={(value) =>
            setForm((current) => ({ ...current, customerId: value }))
          }
          placeholder="Select customer or person"
          searchPlaceholder="Search customers or people..."
          emptyLabel="No customer or person records found."
        />
      </Field>

      <Field label="Title" error={errors.title}>
        <Input
          value={form.title}
          className={errors.title ? 'input-invalid' : undefined}
          onChange={(event) =>
            setForm((current) => ({ ...current, title: event.target.value }))
          }
        />
      </Field>

      <div className="form-grid">
        <Field label="Value">
          <Input
            type="number"
            value={form.value}
            onChange={(event) =>
              setForm((current) => ({ ...current, value: event.target.value }))
            }
          />
        </Field>

        <Field label="Currency">
          <Input
            value={form.currency}
            onChange={(event) =>
              setForm((current) => ({ ...current, currency: event.target.value }))
            }
          />
        </Field>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  error,
}: {
  label: string;
  children: ReactNode;
  error?: string;
}) {
  return (
    <label className="form-row">
      <span>{label}</span>
      {children}
      {error ? <p className="field-error">{error}</p> : null}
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

function buildDealUpdatePayload(deal: Deal, form: DealForm) {
  const input: {
    customerId?: string;
    title?: string;
    value?: number;
    currency?: string;
  } = {};

  if (form.customerId && form.customerId !== deal.customerId) {
    input.customerId = form.customerId;
  }

  if (form.title !== deal.title) {
    input.title = form.title;
  }

  const nextValue = form.value ? Number(form.value) : undefined;
  const currentValue = deal.value ?? undefined;
  if (nextValue !== currentValue) {
    input.value = nextValue;
  }

  const nextCurrency = form.currency || undefined;
  const currentCurrency = deal.currency ?? undefined;
  if (nextCurrency !== currentCurrency) {
    input.currency = nextCurrency;
  }

  return input;
}

function validateDealForm(form: DealForm): DealFormErrors {
  return {
    customerId: form.customerId ? undefined : 'Select a customer or person.',
    title: form.title.trim() ? undefined : 'Deal title is required.',
  };
}

function hasDealErrors(errors: DealFormErrors) {
  return Boolean(errors.customerId || errors.title);
}

function getStageMeta(stage: Deal['stage']) {
  return (
    stageDefinitions.find((item) => item.id === stage) ?? stageDefinitions[0]
  );
}

function formatCompactCurrency(value: number) {
  if (!value) {
    return '$0';
  }

  if (value >= 1_000_000) {
    return `$${Math.round(value / 100_000) / 10}M`;
  }

  if (value >= 1_000) {
    return `$${Math.round(value / 100) / 10}K`;
  }

  return `$${Math.round(value)}`;
}

function buildNamedOptions<T extends { id: string; name: string }>(items: T[]) {
  const unique = new Map<string, ComboboxOption>();

  items.forEach((item) => {
    unique.set(item.id, { value: item.id, label: item.name });
  });

  return Array.from(unique.values()).sort((left, right) =>
    left.label.localeCompare(right.label),
  );
}

function DealBoardSkeleton() {
  return (
    <div className="deal-board-grid">
      {Array.from({ length: 6 }).map((_, columnIndex) => (
        <Card key={columnIndex} className="table-card">
          <div className="list-skeleton">
            <Skeleton className="detail-skeleton-card" />
            <Skeleton className="card-skeleton" />
            <Skeleton className="card-skeleton" />
          </div>
        </Card>
      ))}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="page-grid">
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
      <Card className="table-card">
        <Skeleton className="detail-skeleton-card" />
      </Card>
    </div>
  );
}
