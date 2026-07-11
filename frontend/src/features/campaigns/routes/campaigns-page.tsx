import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActionStatus } from '@/components/app/action-status';
import { ConfirmDialog } from '@/components/app/confirm-dialog';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { PageToolbar } from '@/components/app/page-toolbar';
import { PaginationControls } from '@/components/app/pagination-controls';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox, type ComboboxOption } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import {
  MoreHorizontalIcon,
  PlusIcon,
  SearchIcon,
} from '@/components/ui/icons';
import { SideSheet } from '@/components/ui/side-sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { TagPicker } from '@/components/ui/tag-picker';
import {
  cancelCampaign,
  createCampaign,
  deleteCampaign,
  getCampaign,
  launchCampaign,
  listCampaigns,
  updateCampaign,
  type Campaign,
  type CampaignDetail,
} from '@/features/campaigns/api/campaigns-api';
import { listPeople } from '@/features/people/api/people-api';
import { listSegments } from '@/features/segments/api/segments-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { DEFAULT_PAGE_SIZE, OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { formatDate } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';
import { useUnsavedChangesGuard } from '@/lib/ui/use-unsaved-changes-guard';

type CampaignForm = {
  name: string;
  channel: Campaign['channel'];
  audienceType: Campaign['audienceType'];
  segmentId: string;
  customerIds: string[];
  subject: string;
  body: string;
  scheduledAt: string;
};

type CampaignFormErrors = {
  name?: string;
  segmentId?: string;
  customerIds?: string;
  body?: string;
};

type ModalState =
  | { mode: 'create' }
  | { mode: 'view' | 'edit'; campaignId: string };

const channelOptions: ComboboxOption[] = [
  { value: 'email', label: 'Email', description: 'Send outbound email campaigns' },
  { value: 'sms', label: 'SMS', description: 'Send text-message campaigns' },
  { value: 'push', label: 'Push', description: 'Send push notifications' },
];

const audienceTypeOptions: ComboboxOption[] = [
  { value: 'segment', label: 'Segment', description: 'Use a saved audience definition' },
  { value: 'manual', label: 'Manual', description: 'Pick individual contacts' },
];

const statusFilterOptions: ComboboxOption[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'sending', label: 'Sending' },
  { value: 'done', label: 'Done' },
  { value: 'canceled', label: 'Canceled' },
  { value: 'failed', label: 'Failed' },
];

const channelFilterOptions: ComboboxOption[] = [
  { value: 'all', label: 'All channels' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'push', label: 'Push' },
];

const emptyCampaignForm: CampaignForm = {
  name: '',
  channel: 'email',
  audienceType: 'segment',
  segmentId: '',
  customerIds: [],
  subject: '',
  body: '',
  scheduledAt: '',
};

export function CampaignsPage() {
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const queryClient = useQueryClient();
  const { clearStatus, reportError, reportPending, reportSuccess, statusMap } =
    useActionFeedback();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Campaign['status']>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | Campaign['channel']>('all');
  const [modalState, setModalState] = useState<ModalState | null>(null);
  const [actionMenuCampaignId, setActionMenuCampaignId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);
  const [form, setForm] = useState<CampaignForm>(emptyCampaignForm);
  const [errors, setErrors] = useState<CampaignFormErrors>({});
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  const detailCampaignId =
    modalState?.mode === 'view' || modalState?.mode === 'edit'
      ? modalState.campaignId
      : null;

  const campaignsQuery = useQuery({
    queryKey: ['campaigns', queryScope, search, statusFilter, channelFilter, page],
    queryFn: () =>
      listCampaigns({
        q: search.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        channel: channelFilter === 'all' ? undefined : channelFilter,
        page,
        limit: DEFAULT_PAGE_SIZE,
      }),
    enabled,
  });

  const segmentsQuery = useQuery({
    queryKey: ['campaign-segments', queryScope],
    queryFn: () => listSegments({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const peopleQuery = useQuery({
    queryKey: ['campaign-people', queryScope],
    queryFn: () => listPeople({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const detailQuery = useQuery({
    queryKey: ['campaign-detail', queryScope, detailCampaignId],
    queryFn: () => getCampaign(detailCampaignId!),
    enabled: enabled && Boolean(detailCampaignId),
  });

  const isReadOnly = modalState?.mode === 'view';
  const isEditMode = modalState?.mode === 'edit';
  const isCreateMode = modalState?.mode === 'create';
  const activeCampaign = detailQuery.data ?? null;

  const isDirty = useMemo(() => {
    if (!modalState || isReadOnly) {
      return false;
    }

    if (isCreateMode) {
      return JSON.stringify(form) !== JSON.stringify(emptyCampaignForm);
    }

    if (!activeCampaign) {
      return false;
    }

    return Object.keys(buildCampaignUpdatePayload(activeCampaign, form)).length > 0;
  }, [activeCampaign, form, isCreateMode, isReadOnly, modalState]);

  const unsavedGuard = useUnsavedChangesGuard(Boolean(modalState && isDirty));

  const segmentOptions = useMemo<ComboboxOption[]>(
    () =>
      (segmentsQuery.data?.items ?? []).map((segment) => ({
        value: segment.id,
        label: segment.name,
        description: segment.description ?? 'Saved segment audience',
      })),
    [segmentsQuery.data?.items],
  );

  const peopleOptions = useMemo<ComboboxOption[]>(
    () =>
      (peopleQuery.data?.items ?? []).map((person) => ({
        value: person.id,
        label: person.name,
        description: person.email ?? person.phone ?? 'Contact record',
      })),
    [peopleQuery.data?.items],
  );

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, channelFilter]);

  useEffect(() => {
    if (!actionMenuCampaignId) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!actionMenuRef.current?.contains(event.target as Node)) {
        setActionMenuCampaignId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActionMenuCampaignId(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionMenuCampaignId]);

  useEffect(() => {
    if (!modalState) {
      return;
    }

    if (modalState.mode === 'create') {
      setForm(emptyCampaignForm);
      setErrors({});
      return;
    }

    if (detailQuery.data && detailQuery.data.id === detailCampaignId) {
      setForm(buildFormFromCampaign(detailQuery.data));
      setErrors({});
    }
  }, [detailCampaignId, detailQuery.data, modalState]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
      queryClient.invalidateQueries({ queryKey: ['campaign-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createCampaign(buildCampaignPayload(form)),
    onMutate: () => {
      reportPending('campaign-create', 'Saving campaign...');
    },
    onSuccess: async (campaign) => {
      setModalState({ mode: 'view', campaignId: campaign.id });
      setForm(emptyCampaignForm);
      setErrors({});
      setPage(1);
      reportSuccess({
        scope: 'campaign-create',
        title: 'Campaign created',
        description: campaign.name,
        statusMessage: 'Saved successfully.',
        highlightId: campaign.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'campaign-create',
        title: 'Campaign creation failed',
        error,
        fallbackMessage: 'Campaign creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: async (): Promise<Campaign> => {
      if (!detailCampaignId || !detailQuery.data) {
        throw new Error('Campaign not selected.');
      }

      const input = buildCampaignUpdatePayload(detailQuery.data, form);

      if (!Object.keys(input).length) {
        return detailQuery.data;
      }

      return updateCampaign(detailCampaignId, input);
    },
    onMutate: () => {
      reportPending('campaign-edit', 'Saving campaign...');
    },
    onSuccess: async (campaign) => {
      setModalState({ mode: 'view', campaignId: campaign.id });
      setErrors({});
      reportSuccess({
        scope: 'campaign-edit',
        title: 'Campaign updated',
        description: campaign.name,
        statusMessage: 'Saved successfully.',
        highlightId: campaign.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'campaign-edit',
        title: 'Campaign update failed',
        error,
        fallbackMessage: 'Campaign update failed.',
      }),
  });

  const launchMutation = useMutation({
    mutationFn: launchCampaign,
    onMutate: () => {
      reportPending('campaign-send', 'Launching campaign...');
    },
    onSuccess: async (campaign) => {
      reportSuccess({
        scope: 'campaign-send',
        title: 'Campaign launched',
        description: campaign.name,
        statusMessage: 'Launch requested successfully.',
        highlightId: campaign.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'campaign-send',
        title: 'Campaign launch failed',
        error,
        fallbackMessage: 'Campaign launch failed.',
      }),
  });

  const cancelMutation = useMutation({
    mutationFn: cancelCampaign,
    onMutate: () => {
      reportPending('campaign-send', 'Canceling campaign...');
    },
    onSuccess: async (campaign) => {
      reportSuccess({
        scope: 'campaign-send',
        title: 'Campaign canceled',
        description: campaign.name,
        statusMessage: 'Canceled successfully.',
        highlightId: campaign.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'campaign-send',
        title: 'Campaign cancel failed',
        error,
        fallbackMessage: 'Campaign cancel failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCampaign,
    onMutate: () => {
      reportPending('campaign-delete', 'Deleting campaign...');
    },
    onSuccess: async (_, id) => {
      setDeleteTarget(null);
      if (detailCampaignId === id) {
        setModalState(null);
      }
      reportSuccess({
        scope: 'campaign-delete',
        title: 'Campaign deleted',
        description: 'Campaign',
        statusMessage: 'Deleted successfully.',
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'campaign-delete',
        title: 'Campaign delete failed',
        error,
        fallbackMessage: 'Campaign delete failed.',
      }),
  });

  const items = campaignsQuery.data?.items ?? [];
  const modalTitle = isCreateMode
    ? 'Create campaign'
    : isReadOnly
      ? 'Campaign details'
      : 'Edit campaign';
  const modalStatus =
    modalState?.mode === 'create' ? statusMap['campaign-create'] : statusMap['campaign-edit'];

  const requestCloseSheet = () => {
    const close = () => {
      clearStatus('campaign-create');
      clearStatus('campaign-edit');
      setErrors({});
      setModalState(null);
    };

    if (isDirty) {
      unsavedGuard.request(close);
      return;
    }

    close();
  };

  const openModal = (state: ModalState) => {
    setActionMenuCampaignId(null);
    clearStatus('campaign-create');
    clearStatus('campaign-edit');
    setErrors({});
    setModalState(state);
  };

  const openLaunch = async (campaignId: string) => {
    setActionMenuCampaignId(null);
    await launchMutation.mutateAsync(campaignId);
  };

  const openCancel = async (campaignId: string) => {
    setActionMenuCampaignId(null);
    await cancelMutation.mutateAsync(campaignId);
  };

  const openDelete = (campaign: Campaign) => {
    setActionMenuCampaignId(null);
    setDeleteTarget(campaign);
  };

  const submit = () => {
    const nextErrors = validateCampaignForm(form);
    setErrors(nextErrors);

    if (hasCampaignErrors(nextErrors)) {
      return;
    }

    if (isCreateMode) {
      createMutation.mutate();
      return;
    }

    if (isEditMode) {
      updateMutation.mutate();
    }
  };

  return (
    <div className="page-grid">
      <PageHeader
        title="Campaigns"
        description={`${campaignsQuery.data?.total ?? 0} campaigns in this workspace.`}
      />

      <PageToolbar
        search={
          <label className="toolbar-search">
            <SearchIcon className="toolbar-search-icon" />
            <input
              className="toolbar-search-input"
              placeholder="Search campaigns..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        }
        filters={
          <div className="campaign-filter-row">
            <Combobox
              options={statusFilterOptions}
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as typeof statusFilter)}
              placeholder="All statuses"
            />
            <Combobox
              options={channelFilterOptions}
              value={channelFilter}
              onChange={(value) => setChannelFilter(value as typeof channelFilter)}
              placeholder="All channels"
            />
          </div>
        }
        actions={
          <Button className="btn-create" onClick={() => openModal({ mode: 'create' })}>
            <PlusIcon className="button-icon" />
            Create Campaign
          </Button>
        }
      />

      <Card className="people-list-card">
        {campaignsQuery.isLoading ? (
          <TableListSkeleton columns={6} rows={7} />
        ) : campaignsQuery.isError ? (
          <EmptyState
            title="Campaign list could not be loaded"
            description="The campaign feed did not return. Retry once the workspace session is ready."
            actionLabel="Retry"
            onAction={() => void campaignsQuery.refetch()}
          />
        ) : items.length ? (
          <div className="data-table-wrap">
            <table className="data-table people-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Channel</th>
                  <th>Audience</th>
                  <th>Scheduled</th>
                  <th>Delivery</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {items.map((campaign) => {
                  const isMenuOpen = actionMenuCampaignId === campaign.id;
                  const canLaunch =
                    campaign.status === 'draft' || campaign.status === 'scheduled';

                  return (
                    <tr
                      key={campaign.id}
                      data-clickable="true"
                      onClick={() => openModal({ mode: 'view', campaignId: campaign.id })}
                    >
                      <td>
                        <div className="stack-tight">
                          <p className="list-item-title">{campaign.name}</p>
                          <p className="list-item-copy">
                            {campaign.subject ?? 'No subject'}
                          </p>
                        </div>
                      </td>
                      <td>{campaign.channel.toUpperCase()}</td>
                      <td>
                        {campaign.audienceType === 'segment'
                          ? campaign.segment?.name ?? 'Segment audience'
                          : `${campaign.manualAudience?.customerIds?.length ?? 0} contacts`}
                      </td>
                      <td>{formatDate(campaign.scheduledAt)}</td>
                      <td>
                        {campaign.sentCount} sent / {campaign.failedCount} failed
                      </td>
                      <td>
                        <span className={`status-pill status-${campaign.status}`}>
                          {toSentenceCase(campaign.status)}
                        </span>
                      </td>
                      <td
                        className="people-action-cell"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div
                          className="row-action-shell"
                          ref={isMenuOpen ? actionMenuRef : undefined}
                        >
                          <button
                            type="button"
                            className="row-action-trigger"
                            onClick={() =>
                              setActionMenuCampaignId((current) =>
                                current === campaign.id ? null : campaign.id,
                              )
                            }
                            aria-label={`Open actions for ${campaign.name}`}
                          >
                            <MoreHorizontalIcon className="button-icon" />
                          </button>

                          {isMenuOpen ? (
                            <div className="row-action-menu">
                              <button
                                type="button"
                                className="row-action-menu-item"
                                onClick={() =>
                                  openModal({ mode: 'view', campaignId: campaign.id })
                                }
                              >
                                View detail
                              </button>
                              <button
                                type="button"
                                className="row-action-menu-item"
                                onClick={() =>
                                  openModal({ mode: 'edit', campaignId: campaign.id })
                                }
                              >
                                Edit
                              </button>
                              {canLaunch ? (
                                <button
                                  type="button"
                                  className="row-action-menu-item"
                                  onClick={() => void openLaunch(campaign.id)}
                                >
                                  Launch
                                </button>
                              ) : null}
                              {canLaunch ? (
                              <button
                                type="button"
                                className="row-action-menu-item"
                                onClick={() => void openCancel(campaign.id)}
                              >
                                Cancel
                              </button>
                            ) : null}
                              <button
                                type="button"
                                className="row-action-menu-item row-action-menu-item-danger"
                                onClick={() => openDelete(campaign)}
                              >
                                Delete
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="No campaigns yet"
            description="Create your first outbound campaign to launch a saved segment or a hand-picked audience."
            actionLabel="Create campaign"
            onAction={() => openModal({ mode: 'create' })}
          />
        )}

        <PaginationControls
          page={campaignsQuery.data?.page ?? page}
          limit={campaignsQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
          total={campaignsQuery.data?.total ?? 0}
          totalPages={campaignsQuery.data?.totalPages ?? 0}
          itemLabel="campaigns"
          onPageChange={setPage}
        />

        <ActionStatus status={statusMap['campaign-send']} />
      </Card>

      <SideSheet
        open={Boolean(modalState)}
        onClose={requestCloseSheet}
        title={modalTitle}
        description={
          isCreateMode
            ? 'Create a new outbound campaign from a single sheet.'
            : isReadOnly
              ? 'Inspect the current campaign settings and delivery state.'
              : 'Update the current audience, schedule, and message copy.'
        }
        size="wide"
        footer={
          <div className="people-modal-actions">
            <Button type="button" variant="ghost" onClick={requestCloseSheet}>
              Close
            </Button>

            {isReadOnly && activeCampaign ? (
              <>
                {(activeCampaign.status === 'draft' ||
                  activeCampaign.status === 'scheduled') ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => launchMutation.mutate(activeCampaign.id)}
                    disabled={launchMutation.isPending}
                  >
                    Launch
                  </Button>
                ) : null}

                {(activeCampaign.status === 'draft' ||
                  activeCampaign.status === 'scheduled') ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => cancelMutation.mutate(activeCampaign.id)}
                    disabled={cancelMutation.isPending}
                  >
                    Cancel
                  </Button>
                ) : null}

                <Button
                  type="button"
                  onClick={() =>
                    setModalState({ mode: 'edit', campaignId: activeCampaign.id })
                  }
                >
                  Edit campaign
                </Button>
              </>
            ) : null}

            {!isReadOnly && modalState ? (
              <Button
                type="button"
                onClick={submit}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {isCreateMode ? 'Create campaign' : 'Save changes'}
              </Button>
            ) : null}
          </div>
        }
      >
        {detailCampaignId && detailQuery.isLoading ? (
          <SheetDetailSkeleton />
        ) : detailCampaignId && detailQuery.isError ? (
          <EmptyState
            title="Campaign detail could not be loaded"
            description="This campaign did not return from the server. Close the sheet and try again."
            actionLabel="Close sheet"
            onAction={requestCloseSheet}
          />
        ) : (
          <div className="form-stack">
            <CampaignFormFields
              form={form}
              setForm={setForm}
              errors={errors}
              readOnly={Boolean(isReadOnly)}
              segments={segmentOptions}
              people={peopleOptions}
            />

            {!isCreateMode && activeCampaign ? (
              <div className="campaign-record-block">
                <div className="detail-summary-grid campaign-metric-grid">
                  <CampaignMetric
                    label="Status"
                    value={toSentenceCase(activeCampaign.status)}
                    helper="Current lifecycle state"
                  />
                  <CampaignMetric
                    label="Sent"
                    value={activeCampaign.sentCount}
                    helper="Messages completed"
                  />
                  <CampaignMetric
                    label="Failed"
                    value={activeCampaign.failedCount}
                    helper="Delivery failures"
                  />
                </div>

                <Card className="table-card campaign-records-card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Delivery records</h3>
                      <p className="card-copy">
                        Latest communication records created by this campaign.
                      </p>
                    </div>
                  </div>

                  {activeCampaign.communicationRecords.length ? (
                    <div className="list">
                      {activeCampaign.communicationRecords.slice(0, 5).map((record, index) => (
                        <div key={String(record['id'] ?? index)} className="list-item">
                          <div className="stack-tight">
                            <p className="list-item-title">
                              {String(record['status'] ?? record['channel'] ?? 'Record')}
                            </p>
                            <p className="list-item-copy">
                              {String(record['provider'] ?? 'No provider')} |{' '}
                              {formatDate(String(record['createdAt'] ?? record['sentAt'] ?? ''))}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="No delivery records yet"
                      description="Launch the campaign to start producing communication records."
                    />
                  )}
                </Card>
              </div>
            ) : null}

            <ActionStatus status={modalStatus} />
          </div>
        )}
      </SideSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete campaign"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be removed from the active campaign list.`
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

      <ConfirmDialog
        open={unsavedGuard.isOpen}
        title="Discard unsaved changes?"
        description="You have unsaved campaign changes. Leave without saving, or stay here and continue editing."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
        onCancel={unsavedGuard.cancel}
        onConfirm={unsavedGuard.confirm}
      />
    </div>
  );
}

function CampaignFormFields({
  form,
  setForm,
  errors,
  readOnly,
  segments,
  people,
}: {
  form: CampaignForm;
  setForm: React.Dispatch<React.SetStateAction<CampaignForm>>;
  errors: CampaignFormErrors;
  readOnly: boolean;
  segments: ComboboxOption[];
  people: ComboboxOption[];
}) {
  return (
    <>
      <Field label="Name" error={errors.name}>
        <Input
          value={form.name}
          readOnly={readOnly}
          className={errors.name ? 'input-invalid' : undefined}
          onChange={(event) =>
            setForm((current) => ({ ...current, name: event.target.value }))
          }
        />
      </Field>

      <div className="form-grid">
        <Field label="Channel">
          <Combobox
            options={channelOptions}
            value={form.channel}
            readOnly={readOnly}
            onChange={(value) =>
              setForm((current) => ({
                ...current,
                channel: value as Campaign['channel'],
              }))
            }
            placeholder="Select channel"
          />
        </Field>

        <Field label="Audience type">
          <Combobox
            options={audienceTypeOptions}
            value={form.audienceType}
            readOnly={readOnly}
            onChange={(value) =>
              setForm((current) => ({
                ...current,
                audienceType: value as Campaign['audienceType'],
              }))
            }
            placeholder="Select audience type"
          />
        </Field>
      </div>

      {form.audienceType === 'segment' ? (
        <Field label="Segment" error={errors.segmentId}>
          <Combobox
            options={segments}
            value={form.segmentId}
            readOnly={readOnly}
            invalid={Boolean(errors.segmentId)}
            onChange={(value) =>
              setForm((current) => ({
                ...current,
                segmentId: value,
                customerIds: [],
              }))
            }
            placeholder="Select segment"
            searchPlaceholder="Search segments..."
            emptyLabel="No segments found."
          />
        </Field>
      ) : (
        <Field label="Manual audience" error={errors.customerIds}>
          <TagPicker
            options={people}
            values={form.customerIds}
            readOnly={readOnly}
            invalid={Boolean(errors.customerIds)}
            onChange={(values) =>
              setForm((current) => ({
                ...current,
                customerIds: values,
                segmentId: '',
              }))
            }
            placeholder="Pick contacts"
            searchPlaceholder="Search contacts..."
            emptyLabel="No contacts found."
          />
        </Field>
      )}

      <Field label="Subject">
        <Input
          value={form.subject}
          readOnly={readOnly}
          onChange={(event) =>
            setForm((current) => ({ ...current, subject: event.target.value }))
          }
        />
      </Field>

      <Field label="Body" error={errors.body}>
        <textarea
          className={`input textarea${errors.body ? ' input-invalid' : ''}`}
          value={form.body}
          readOnly={readOnly}
          onChange={(event) =>
            setForm((current) => ({ ...current, body: event.target.value }))
          }
        />
      </Field>

      <Field label="Scheduled at">
        <Input
          type="datetime-local"
          value={form.scheduledAt}
          readOnly={readOnly}
          onChange={(event) =>
            setForm((current) => ({ ...current, scheduledAt: event.target.value }))
          }
        />
      </Field>
    </>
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

function CampaignMetric({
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

function buildFormFromCampaign(campaign: CampaignDetail): CampaignForm {
  return {
    name: campaign.name,
    channel: campaign.channel,
    audienceType: campaign.audienceType,
    segmentId: campaign.segmentId ?? '',
    customerIds: campaign.manualAudience?.customerIds ?? [],
    subject: campaign.subject ?? '',
    body: campaign.body,
    scheduledAt: campaign.scheduledAt ? campaign.scheduledAt.slice(0, 16) : '',
  };
}

function buildCampaignPayload(form: CampaignForm) {
  return {
    name: form.name,
    channel: form.channel,
    audienceType: form.audienceType,
    segmentId: form.audienceType === 'segment' ? form.segmentId || undefined : undefined,
    customerIds: form.audienceType === 'manual' ? form.customerIds : undefined,
    subject: form.subject || undefined,
    body: form.body || undefined,
    scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : undefined,
  };
}

function buildCampaignUpdatePayload(
  campaign: CampaignDetail,
  form: CampaignForm,
) {
  const input: {
    name?: string;
    channel?: Campaign['channel'];
    audienceType?: Campaign['audienceType'];
    segmentId?: string;
    customerIds?: string[];
    subject?: string;
    body?: string;
    scheduledAt?: string;
  } = {};

  if (form.name !== campaign.name) {
    input.name = form.name;
  }

  if (form.channel !== campaign.channel) {
    input.channel = form.channel;
  }

  if (form.audienceType !== campaign.audienceType) {
    input.audienceType = form.audienceType;
  }

  const nextSegmentId = form.segmentId || undefined;
  const currentSegmentId = campaign.segmentId ?? undefined;
  if (form.audienceType === 'segment' && nextSegmentId !== currentSegmentId) {
    input.segmentId = nextSegmentId;
  }

  const nextCustomerIds = [...form.customerIds].sort();
  const currentCustomerIds = [...(campaign.manualAudience?.customerIds ?? [])].sort();
  if (
    form.audienceType === 'manual' &&
    JSON.stringify(nextCustomerIds) !== JSON.stringify(currentCustomerIds)
  ) {
    input.customerIds = form.customerIds;
  }

  if ((form.subject || undefined) !== (campaign.subject ?? undefined)) {
    input.subject = form.subject || undefined;
  }

  if (form.body !== campaign.body) {
    input.body = form.body || undefined;
  }

  const nextScheduledAt = form.scheduledAt
    ? new Date(form.scheduledAt).toISOString()
    : undefined;
  const currentScheduledAt = campaign.scheduledAt ?? undefined;
  if (nextScheduledAt !== currentScheduledAt) {
    input.scheduledAt = nextScheduledAt;
  }

  return input;
}

function validateCampaignForm(form: CampaignForm): CampaignFormErrors {
  return {
    name: form.name.trim() ? undefined : 'Campaign name is required.',
    segmentId:
      form.audienceType === 'segment' && !form.segmentId
        ? 'Select a saved segment.'
        : undefined,
    customerIds:
      form.audienceType === 'manual' && !form.customerIds.length
        ? 'Pick at least one contact.'
        : undefined,
    body: form.body.trim() ? undefined : 'Message body is required.',
  };
}

function hasCampaignErrors(errors: CampaignFormErrors) {
  return Boolean(errors.name || errors.segmentId || errors.customerIds || errors.body);
}

function toSentenceCase(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function TableListSkeleton({
  columns,
  rows,
}: {
  columns: number;
  rows: number;
}) {
  return (
    <div className="list-skeleton">
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="table-skeleton-row"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gap: '0.75rem',
          }}
        >
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <Skeleton key={columnIndex} />
          ))}
        </div>
      ))}
    </div>
  );
}

function SheetDetailSkeleton() {
  return (
    <div className="form-stack">
      <Skeleton className="detail-skeleton-card" />
      <div className="form-grid">
        <Skeleton className="detail-skeleton-card" />
        <Skeleton className="detail-skeleton-card" />
      </div>
      <Skeleton className="detail-skeleton-card" />
      <Skeleton className="detail-skeleton-card" />
    </div>
  );
}
