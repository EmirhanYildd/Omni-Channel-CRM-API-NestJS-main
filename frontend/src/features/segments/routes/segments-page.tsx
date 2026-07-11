import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActionStatus } from '@/components/app/action-status';
import { EmptyState } from '@/components/app/empty-state';
import { PageHeader } from '@/components/app/page-header';
import { PageToolbar } from '@/components/app/page-toolbar';
import { PaginationControls } from '@/components/app/pagination-controls';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';
import { PlusIcon, TargetIcon, UsersIcon } from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import {
  createSegment,
  deleteSegment,
  getSegment,
  listSegments,
  updateSegment,
  type Segment,
} from '@/features/segments/api/segments-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { formatDate } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';

type SegmentRuleField =
  | 'source'
  | 'status'
  | 'email'
  | 'phone'
  | 'createdAt'
  | 'lastActivityAt'
  | 'ownerId'
  | 'tagId';

type SegmentRule = {
  field: SegmentRuleField;
  operator: string;
  value: string;
};

type SegmentForm = {
  name: string;
  description: string;
  rules: SegmentRule[];
};

type SegmentFormErrors = {
  name?: string;
  rules: Record<number, string | undefined>;
};

type PageMode = 'list' | 'create' | 'detail';

const segmentFieldOptions: Array<{ value: SegmentRuleField; label: string }> = [
  { value: 'source', label: 'Source' },
  { value: 'status', label: 'Status' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'createdAt', label: 'Created At' },
  { value: 'lastActivityAt', label: 'Last Activity At' },
  { value: 'ownerId', label: 'Owner Id' },
  { value: 'tagId', label: 'Tag Id' },
];

const operatorOptionsByField: Record<
  SegmentRuleField,
  Array<{ value: string; label: string }>
> = {
  source: [{ value: 'equals', label: 'Equals' }],
  status: [{ value: 'equals', label: 'Equals' }],
  email: [
    { value: 'contains', label: 'Contains' },
    { value: 'equals', label: 'Equals' },
  ],
  phone: [
    { value: 'contains', label: 'Contains' },
    { value: 'equals', label: 'Equals' },
  ],
  createdAt: [
    { value: 'after', label: 'After' },
    { value: 'before', label: 'Before' },
    { value: 'equals', label: 'Equals' },
  ],
  lastActivityAt: [
    { value: 'after', label: 'After' },
    { value: 'before', label: 'Before' },
    { value: 'equals', label: 'Equals' },
  ],
  ownerId: [{ value: 'equals', label: 'Equals' }],
  tagId: [{ value: 'equals', label: 'Equals' }],
};

const defaultRules: SegmentRule[] = [
  { field: 'source', operator: 'equals', value: 'website' },
];

const emptySegmentForm: SegmentForm = {
  name: '',
  description: '',
  rules: defaultRules,
};

export function SegmentsPage() {
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const queryClient = useQueryClient();
  const { reportError, reportPending, reportSuccess, statusMap } = useActionFeedback();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [pageMode, setPageMode] = useState<PageMode>('list');
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [createForm, setCreateForm] = useState<SegmentForm>(emptySegmentForm);
  const [editForm, setEditForm] = useState<SegmentForm>(emptySegmentForm);
  const [createErrors, setCreateErrors] = useState<SegmentFormErrors>({ rules: {} });
  const [editErrors, setEditErrors] = useState<SegmentFormErrors>({ rules: {} });
  const [deleteTarget, setDeleteTarget] = useState<Segment | null>(null);

  const segmentsQuery = useQuery({
    queryKey: ['segments', queryScope, search, page],
    queryFn: () =>
      listSegments({
        q: search.trim() || undefined,
        page,
        limit: DEFAULT_PAGE_SIZE,
      }),
    enabled,
  });

  const detailQuery = useQuery({
    queryKey: ['segment-detail', queryScope, selectedSegmentId],
    queryFn: () => getSegment(selectedSegmentId!),
    enabled: enabled && pageMode === 'detail' && Boolean(selectedSegmentId),
  });

  useEffect(() => {
    if (!detailQuery.data) {
      return;
    }

    setEditForm({
      name: detailQuery.data.name,
      description: detailQuery.data.description ?? '',
      rules: buildSegmentRuleForm(detailQuery.data.rules.conditions),
    });
  }, [detailQuery.data]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['segments'] }),
      queryClient.invalidateQueries({ queryKey: ['segment-detail'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (form: SegmentForm) =>
      createSegment({
        name: form.name,
        description: form.description || undefined,
        rules: buildSegmentRulesPayload(form.rules),
      }),
    onMutate: () => {
      reportPending('segment-create', 'Saving segment...');
    },
    onSuccess: async (segment) => {
      setCreateForm(emptySegmentForm);
      setSelectedSegmentId(segment.id);
      setPageMode('detail');
      setIsEditing(false);
      reportSuccess({
        scope: 'segment-create',
        title: 'Segment created',
        description: segment.name,
        statusMessage: 'Saved successfully.',
        highlightId: segment.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'segment-create',
        title: 'Segment creation failed',
        error,
        fallbackMessage: 'Segment creation failed.',
      }),
  });

  const saveMutation = useMutation({
    mutationFn: async (form: SegmentForm) => {
      if (!selectedSegmentId) {
        throw new Error('Segment not selected.');
      }

      const input = getSegmentUpdateInput(
        detailQuery.data,
        form,
        buildSegmentRulesPayload(form.rules),
      );

      if (!input || Object.keys(input).length === 0) {
        return detailQuery.data!;
      }

      return updateSegment(selectedSegmentId, input);
    },
    onMutate: () => {
      reportPending('segment-edit', 'Saving segment...');
    },
    onSuccess: async (segment) => {
      setIsEditing(false);
      reportSuccess({
        scope: 'segment-edit',
        title: 'Segment updated',
        description: segment.name,
        statusMessage: 'Saved successfully.',
        highlightId: segment.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'segment-edit',
        title: 'Segment update failed',
        error,
        fallbackMessage: 'Segment update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSegment,
    onMutate: () => {
      reportPending('segment-delete', 'Deleting segment...');
    },
    onSuccess: async (_, id) => {
      setDeleteTarget(null);
      if (selectedSegmentId === id) {
        setSelectedSegmentId(null);
        setPageMode('list');
        setIsEditing(false);
      }
      reportSuccess({
        scope: 'segment-delete',
        title: 'Segment deleted',
        description: 'Segment',
        statusMessage: 'Deleted successfully.',
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'segment-delete',
        title: 'Segment delete failed',
        error,
        fallbackMessage: 'Segment delete failed.',
      }),
  });

  const items = segmentsQuery.data?.items ?? [];
  const activeSegment = detailQuery.data;
  const preview = activeSegment?.preview ?? null;
  const activeStatus = pageMode === 'create' ? statusMap['segment-create'] : statusMap['segment-edit'];

  const filteredCards = useMemo(() => items, [items]);

  const openList = () => {
    setPageMode('list');
    setSelectedSegmentId(null);
    setIsEditing(false);
  };

  const openCreate = () => {
    setCreateForm(emptySegmentForm);
    setCreateErrors({ rules: {} });
    setPageMode('create');
    setSelectedSegmentId(null);
    setIsEditing(true);
  };

  const openDetail = (segmentId: string) => {
    setEditErrors({ rules: {} });
    setSelectedSegmentId(segmentId);
    setPageMode('detail');
    setIsEditing(false);
  };

  if (pageMode === 'create') {
    return (
      <div className="page-grid">
        <PageHeader
          title="Create Segment"
          description="Save a new targeted audience using the segment rules you already support."
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openList}>
                Back
              </Button>
              <Button
                onClick={() => {
                  const errors = validateSegmentForm(createForm);
                  setCreateErrors(errors);

                  if (hasSegmentErrors(errors)) {
                    return;
                  }

                  createMutation.mutate(createForm);
                }}
                disabled={createMutation.isPending}
              >
                Create segment
              </Button>
            </div>
          }
        />

        <Card className="table-card detail-panel-card">
          <SegmentFormFields
            form={createForm}
            setForm={setCreateForm}
            errors={createErrors}
            onValidate={() => setCreateErrors(validateSegmentForm(createForm))}
          />
          <div className="detail-form-actions">
            <Button variant="ghost" onClick={openList}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const errors = validateSegmentForm(createForm);
                setCreateErrors(errors);

                if (hasSegmentErrors(errors)) {
                  return;
                }

                createMutation.mutate(createForm);
              }}
              disabled={createMutation.isPending}
            >
              Create segment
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
          title={isEditing ? 'Edit Segment' : activeSegment?.name ?? 'Segment'}
          description={
            isEditing
              ? 'Adjust the segment definition and keep the same audience logic.'
              : activeSegment?.description ?? 'Inspect the selected segment audience.'
          }
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openList}>
                Back
              </Button>
              {activeSegment ? (
                isEditing ? (
                  <Button
                    onClick={() => saveMutation.mutate(editForm)}
                    disabled={saveMutation.isPending}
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
          <SegmentDetailSkeleton />
        ) : detailQuery.isError || !activeSegment ? (
          <Card className="table-card">
            <EmptyState
              title="Segment detail could not be loaded"
              description="This audience definition did not return. Go back to the segment list and try again."
              actionLabel="Back to segments"
              onAction={openList}
            />
          </Card>
        ) : (
          <>
            <div className="detail-summary-grid">
              <DetailMetricCard
                icon={<UsersIcon className="metric-card-icon" />}
                label="Match Count"
                value={preview?.count ?? activeSegment.lastPreviewCount ?? 0}
                helper="Current audience size"
              />
              <DetailMetricCard
                icon={<TargetIcon className="metric-card-icon" />}
                label="Rules"
                value={activeSegment.rules.conditions.length}
                helper="Saved rule blocks"
              />
              <DetailMetricCard
                icon={<TargetIcon className="metric-card-icon" />}
                label="Last Updated"
                value={formatDate(activeSegment.updatedAt)}
                helper="Latest saved version"
              />
            </div>

            {isEditing ? (
              <Card className="table-card detail-panel-card">
                <SegmentFormFields
                  form={editForm}
                  setForm={setEditForm}
                  errors={editErrors}
                  onValidate={() => setEditErrors(validateSegmentForm(editForm))}
                />
                <div className="detail-form-actions">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (detailQuery.data) {
                        setEditForm({
                          name: detailQuery.data.name,
                          description: detailQuery.data.description ?? '',
                          rules: buildSegmentRuleForm(detailQuery.data.rules.conditions),
                        });
                      }
                    setIsEditing(false);
                  }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setDeleteTarget(activeSegment)}
                    disabled={deleteMutation.isPending}
                  >
                    Delete
                  </Button>
                  <Button
                    onClick={() => {
                      const errors = validateSegmentForm(editForm);
                      setEditErrors(errors);

                      if (hasSegmentErrors(errors)) {
                        return;
                      }

                      saveMutation.mutate(editForm);
                    }}
                    disabled={saveMutation.isPending}
                  >
                    Save changes
                  </Button>
                </div>
                <ActionStatus status={activeStatus} />
              </Card>
            ) : (
              <>
                <Card className="table-card detail-panel-card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Segment Rules</h2>
                      <p className="card-copy">Every rule block currently stored for this segment.</p>
                    </div>
                  </div>
                  <div className="rule-chip-list">
                    {activeSegment.rules.conditions.length ? (
                      activeSegment.rules.conditions.map((condition, index) => (
                        <div key={`${condition.field}-${index}`} className="rule-chip-card">
                          <span className="badge badge-neutral">{toSentenceCase(condition.field)}</span>
                          <span className="helper-text">{condition.operator}</span>
                          <strong>{String(condition.value)}</strong>
                        </div>
                      ))
                    ) : (
                      <EmptyState
                        title="No rules defined yet"
                        description="Add at least one rule to turn this segment into a reusable audience."
                        actionLabel="Edit segment"
                        onAction={() => setIsEditing(true)}
                      />
                    )}
                  </div>
                </Card>

                <Card className="table-card detail-panel-card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Matched Contacts</h2>
                      <p className="card-copy">Sample records currently returned by this segment.</p>
                    </div>
                    <span className="badge badge-neutral">
                      {preview?.sample.length ?? 0} shown
                    </span>
                  </div>

                  {preview?.sample.length ? (
                    <div className="data-table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Phone</th>
                            <th>Owner</th>
                            <th>Last Activity</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.sample.map((person) => (
                            <tr key={person.id}>
                              <td>
                                <div className="inline-meta">
                                  <span className="avatar-chip">{buildInitials(person.name)}</span>
                                  <div className="stack-tight">
                                    <p className="list-item-title">{person.name}</p>
                                    <p className="list-item-copy">
                                      Added {formatDate(person.createdAt)}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td>{person.email ?? '-'}</td>
                              <td>{person.phone ?? '-'}</td>
                              <td>{person.owner?.fullName ?? 'Unassigned'}</td>
                              <td>{formatDate(person.lastActivityAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <EmptyState
                      title="No matching contacts yet"
                      description="This segment currently returns no people. Adjust the rules to widen the audience."
                      actionLabel="Edit rules"
                      onAction={() => setIsEditing(true)}
                    />
                  )}
                </Card>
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
              aria-label="Delete segment confirmation"
            >
              <div className="stack">
                <div className="stack-tight">
                  <h2 className="card-title">Delete segment</h2>
                  <p className="card-copy">
                    <strong>{deleteTarget.name}</strong> will be removed from the active segment list.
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

                <ActionStatus status={statusMap['segment-delete']} />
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
        title="Segments"
        description={`${segmentsQuery.data?.total ?? 0} saved segments in this workspace.`}
      />

      <PageToolbar
        search={
          <label className="toolbar-search">
            <Input
              placeholder="Search segments..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </label>
        }
        actions={
          <Button className="btn-create" onClick={openCreate}>
            <PlusIcon className="button-icon" />
            Create Segment
          </Button>
        }
      />

      {segmentsQuery.isLoading ? (
        <SegmentListSkeleton />
      ) : filteredCards.length ? (
        <>
          <div className="crm-card-grid crm-card-grid-3">
            {filteredCards.map((segment) => (
              <button
                key={segment.id}
                type="button"
                className="crm-entity-card crm-entity-card-segment"
                onClick={() => openDetail(segment.id)}
              >
                <div className="crm-entity-card-top">
                  <div className="crm-entity-card-title-wrap">
                    <span className="crm-icon-tile">
                      <TargetIcon className="crm-icon" />
                    </span>
                    <div className="stack-tight">
                      <p className="list-item-title">{segment.name}</p>
                      <p className="list-item-copy">
                        {segment.description ?? 'No description provided.'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="crm-entity-card-stats">
                  <div className="crm-inline-stat">
                    <UsersIcon className="crm-inline-icon" />
                    <strong>{segment.lastPreviewCount ?? 0}</strong>
                    <span>contacts</span>
                  </div>
                  <span className="badge badge-neutral">
                    {segment.rules.conditions.length} rule
                    {segment.rules.conditions.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="crm-entity-card-footer">
                  <span className="helper-text">Updated {formatDate(segment.updatedAt)}</span>
                  <span className="crm-entity-link">View details</span>
                </div>
              </button>
            ))}
          </div>

          <PaginationControls
            page={segmentsQuery.data?.page ?? page}
            limit={segmentsQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
            total={segmentsQuery.data?.total ?? 0}
            totalPages={segmentsQuery.data?.totalPages ?? 0}
            itemLabel="segments"
            onPageChange={setPage}
          />
        </>
      ) : (
        <Card className="table-card">
          <EmptyState
            title="No segments yet"
            description="Create your first audience to group people by source, status, ownership, or activity."
            actionLabel="Create segment"
            onAction={openCreate}
          />
        </Card>
      )}
    </div>
  );
}

function SegmentFormFields({
  form,
  setForm,
  errors,
  onValidate,
}: {
  form: SegmentForm;
  setForm: React.Dispatch<React.SetStateAction<SegmentForm>>;
  errors: SegmentFormErrors;
  onValidate: () => void;
}) {
  return (
    <div className="form-stack">
      <Field label="Name" error={errors.name}>
        <Input
          value={form.name}
          className={errors.name ? 'input-invalid' : undefined}
          onChange={(event) => {
            setForm((current) => ({ ...current, name: event.target.value }));
            onValidate();
          }}
        />
      </Field>
      <Field label="Description">
        <Input
          value={form.description}
          onChange={(event) => {
            setForm((current) => ({ ...current, description: event.target.value }));
          }}
        />
      </Field>

      <div className="form-row">
        <div className="field-label-row">
          <span>Rules</span>
          <span className="helper-text">Field and operator are searchable.</span>
        </div>
        <div className="rule-builder">
          {form.rules.map((rule, index) => {
            const operatorOptions =
              operatorOptionsByField[rule.field] ?? operatorOptionsByField.source;

            return (
              <div key={`segment-rule-${index}`} className="rule-builder-row">
                <Combobox
                  options={segmentFieldOptions}
                  value={rule.field}
                  onChange={(nextValue) =>
                    setForm((current) => ({
                      ...current,
                      rules: current.rules.map((currentRule, currentIndex) =>
                        currentIndex === index
                          ? {
                              ...currentRule,
                              field: nextValue as SegmentRuleField,
                              operator:
                                operatorOptionsByField[nextValue as SegmentRuleField][0]
                                  ?.value ?? 'equals',
                            }
                          : currentRule,
                      ),
                    }))
                  }
                  placeholder="Select field"
                />

                <Combobox
                  options={operatorOptions}
                  value={rule.operator}
                  onChange={(nextValue) =>
                    setForm((current) => ({
                      ...current,
                      rules: current.rules.map((currentRule, currentIndex) =>
                        currentIndex === index
                          ? { ...currentRule, operator: nextValue }
                          : currentRule,
                      ),
                    }))
                  }
                  placeholder="Select operator"
                />

                <div className="stack-tight">
                  <Input
                    value={rule.value}
                    className={errors.rules[index] ? 'input-invalid' : undefined}
                    placeholder="Value"
                    onChange={(event) => {
                      setForm((current) => ({
                        ...current,
                        rules: current.rules.map((currentRule, currentIndex) =>
                          currentIndex === index
                            ? { ...currentRule, value: event.target.value }
                            : currentRule,
                        ),
                      }));
                      onValidate();
                    }}
                  />
                  {errors.rules[index] ? (
                    <p className="field-error">{errors.rules[index]}</p>
                  ) : null}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  disabled={form.rules.length === 1}
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      rules:
                        current.rules.length === 1
                          ? current.rules
                          : current.rules.filter((_, currentIndex) => currentIndex !== index),
                    }))
                  }
                >
                  Remove
                </Button>
              </div>
            );
          })}

          <div className="inline-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                setForm((current) => ({
                  ...current,
                  rules: [...current.rules, createEmptySegmentRule()],
                }))
              }
            >
              Add rule
            </Button>
          </div>
        </div>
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

function DetailMetricCard({
  icon,
  label,
  value,
  helper,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  helper: string;
}) {
  return (
    <Card className="table-card detail-metric-card">
      <div className="detail-metric-head">
        <span className="crm-icon-tile crm-icon-tile-subtle">{icon}</span>
        <span className="metric-label">{label}</span>
      </div>
      <strong className="metric-value">{value}</strong>
      <p className="helper-text">{helper}</p>
    </Card>
  );
}

function buildInitials(value: string) {
  return value
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}

function toSentenceCase(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getSegmentUpdateInput(
  segment: Awaited<ReturnType<typeof getSegment>> | undefined,
  form: SegmentForm,
  parsedRules: { conditions: SegmentRule[] },
) {
  if (!segment) {
    return {};
  }

  const input: {
    name?: string;
    description?: string;
    rules?: typeof parsedRules;
  } = {};

  if (form.name !== segment.name) {
    input.name = form.name;
  }

  if ((form.description || undefined) !== (segment.description ?? undefined)) {
    input.description = form.description || undefined;
  }

  if (JSON.stringify(parsedRules) !== JSON.stringify(segment.rules)) {
    input.rules = parsedRules;
  }

  return input;
}

function createEmptySegmentRule(): SegmentRule {
  return {
    field: 'source',
    operator: 'equals',
    value: '',
  };
}

function buildSegmentRuleForm(
  rules: Array<{ field: string; operator: string; value: unknown }>,
): SegmentRule[] {
  if (!rules.length) {
    return [createEmptySegmentRule()];
  }

  return rules.map((rule) => {
    const field = isSegmentRuleField(rule.field) ? rule.field : 'source';
    const operatorOptions = operatorOptionsByField[field];
    const fallbackOperator = operatorOptions[0]?.value ?? 'equals';

    return {
      field,
      operator:
        operatorOptions.some((option) => option.value === rule.operator)
          ? rule.operator
          : fallbackOperator,
      value: String(rule.value ?? ''),
    };
  });
}

function buildSegmentRulesPayload(rules: SegmentRule[]) {
  return {
    conditions: rules
      .map((rule) => ({
        field: rule.field,
        operator: rule.operator,
        value: rule.value.trim(),
      }))
      .filter((rule) => rule.value),
  };
}

function isSegmentRuleField(value: string): value is SegmentRuleField {
  return segmentFieldOptions.some((option) => option.value === value);
}

function validateSegmentForm(form: SegmentForm): SegmentFormErrors {
  return {
    name: form.name.trim() ? undefined : 'Segment name is required.',
    rules: Object.fromEntries(
      form.rules.map((rule, index) => [
        index,
        rule.value.trim() ? undefined : 'Rule value is required.',
      ]),
    ),
  };
}

function hasSegmentErrors(errors: SegmentFormErrors) {
  return Boolean(
    errors.name ||
      Object.values(errors.rules).some(Boolean),
  );
}

function SegmentListSkeleton() {
  return (
    <>
      <div className="crm-card-grid crm-card-grid-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <Card key={index} className="table-card">
            <div className="list-skeleton">
              <Skeleton className="card-skeleton" />
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

function SegmentDetailSkeleton() {
  return (
    <div className="page-grid">
      <div className="detail-summary-grid">
        {Array.from({ length: 3 }).map((_, index) => (
          <Card key={index} className="table-card detail-metric-card">
            <Skeleton className="detail-skeleton-card" />
          </Card>
        ))}
      </div>
      <Card className="table-card detail-panel-card">
        <Skeleton className="detail-skeleton-card" />
      </Card>
      <Card className="table-card detail-panel-card">
        <Skeleton className="detail-skeleton-card" />
      </Card>
    </div>
  );
}
