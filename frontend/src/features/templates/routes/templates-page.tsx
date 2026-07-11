import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
  PlusIcon,
  SearchIcon,
  TemplateIcon,
} from '@/components/ui/icons';
import { Skeleton } from '@/components/ui/skeleton';
import {
  createTemplate,
  deleteTemplate,
  getTemplate,
  listTemplates,
  updateTemplate,
  type Template,
} from '@/features/templates/api/templates-api';
import { OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { formatDate, parseJsonInput, stringifyJson } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';
import { useUnsavedChangesGuard } from '@/lib/ui/use-unsaved-changes-guard';

type TemplateFormState = {
  channel: Template['channel'];
  name: string;
  key: string;
  subject: string;
  body: string;
  variablesSchema: string;
  isActive: boolean;
};

type PageMode = 'list' | 'create' | 'detail';

const TEMPLATE_PAGE_SIZE = 9;

const emptyForm: TemplateFormState = {
  channel: 'email',
  name: '',
  key: '',
  subject: '',
  body: '',
  variablesSchema: '{\n  "firstName": "string"\n}',
  isActive: true,
};

const templateChannelOptions: ComboboxOption[] = [
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
  { value: 'push', label: 'Push' },
];

const templateChannelFilterOptions: ComboboxOption[] = [
  { value: 'all', label: 'All types' },
  ...templateChannelOptions,
];

export function TemplatesPage() {
  const queryClient = useQueryClient();
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const { reportError, reportPending, reportSuccess, statusMap } = useActionFeedback();
  const [pageMode, setPageMode] = useState<PageMode>('list');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<'all' | Template['channel']>('all');
  const [createForm, setCreateForm] = useState(emptyForm);
  const [editForm, setEditForm] = useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<Template | null>(null);

  const templatesQuery = useQuery({
    queryKey: ['templates-gallery', queryScope],
    queryFn: () => listTemplates({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const detailQuery = useQuery({
    queryKey: ['template-detail', queryScope, selectedId],
    queryFn: () => getTemplate(selectedId!),
    enabled: enabled && pageMode === 'detail' && Boolean(selectedId),
  });

  useEffect(() => {
    if (!detailQuery.data) {
      return;
    }

    setEditForm(buildFormFromTemplate(detailQuery.data));
  }, [detailQuery.data]);

  useEffect(() => {
    setPage(1);
  }, [search, channelFilter]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['templates'] }),
      queryClient.invalidateQueries({ queryKey: ['templates-gallery'] }),
      queryClient.invalidateQueries({ queryKey: ['template-detail'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (form: TemplateFormState) =>
      createTemplate({
        channel: form.channel,
        name: form.name,
        key: form.key || undefined,
        subject: form.subject || undefined,
        body: form.body,
        variablesSchema: parseJsonInput(form.variablesSchema, {}),
        isActive: form.isActive,
      }),
    onMutate: () => {
      reportPending('template-create', 'Saving template...');
    },
    onSuccess: async (template) => {
      setCreateForm(emptyForm);
      setSelectedId(template.id);
      setPageMode('detail');
      setIsEditing(false);
      reportSuccess({
        scope: 'template-create',
        title: 'Template created',
        description: template.name,
        statusMessage: 'Saved successfully.',
        highlightId: template.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'template-create',
        title: 'Template creation failed',
        error,
        fallbackMessage: 'Template creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: async (form: TemplateFormState) => {
      if (!selectedId || !detailQuery.data) {
        throw new Error('Template not selected.');
      }

      const input = buildTemplateUpdatePayload(detailQuery.data, form);

      if (!Object.keys(input).length) {
        return detailQuery.data;
      }

      return updateTemplate(selectedId, input);
    },
    onMutate: () => {
      reportPending('template-edit', 'Saving template...');
    },
    onSuccess: async (template) => {
      setIsEditing(false);
      reportSuccess({
        scope: 'template-edit',
        title: 'Template updated',
        description: template.name,
        statusMessage: 'Saved successfully.',
        highlightId: template.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'template-edit',
        title: 'Template update failed',
        error,
        fallbackMessage: 'Template update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTemplate,
    onMutate: () => {
      reportPending('template-delete', 'Deleting template...');
    },
    onSuccess: async (_, id) => {
      setDeleteTarget(null);
      if (selectedId === id) {
        setSelectedId(null);
        setPageMode('list');
        setIsEditing(false);
      }
      reportSuccess({
        scope: 'template-delete',
        title: 'Template deleted',
        description: 'Template',
        statusMessage: 'Deleted successfully.',
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'template-delete',
        title: 'Template delete failed',
        error,
        fallbackMessage: 'Template delete failed.',
      }),
  });

  const items = templatesQuery.data?.items ?? [];
  const filteredItems = useMemo(
    () =>
      items.filter((template) => {
        const matchesChannel =
          channelFilter === 'all' ? true : template.channel === channelFilter;
        const haystack = `${template.name} ${template.key} ${template.subject ?? ''} ${template.body}`.toLowerCase();
        const matchesSearch = search.trim()
          ? haystack.includes(search.trim().toLowerCase())
          : true;

        return matchesChannel && matchesSearch;
      }),
    [items, search, channelFilter],
  );
  const pagedItems = useMemo(
    () =>
      filteredItems.slice(
        (page - 1) * TEMPLATE_PAGE_SIZE,
        page * TEMPLATE_PAGE_SIZE,
      ),
    [filteredItems, page],
  );

  const activeTemplate = detailQuery.data;
  const isTemplatesLoading =
    !enabled || templatesQuery.isLoading || (templatesQuery.isFetching && !templatesQuery.data);
  const activeStatus =
    pageMode === 'create' ? statusMap['template-create'] : statusMap['template-edit'];
  const isDirty = useMemo(() => {
    if (pageMode === 'create') {
      return JSON.stringify(createForm) !== JSON.stringify(emptyForm);
    }

    if (pageMode === 'detail' && isEditing && activeTemplate) {
      return Object.keys(buildTemplateUpdatePayload(activeTemplate, editForm)).length > 0;
    }

    return false;
  }, [activeTemplate, createForm, editForm, isEditing, pageMode]);
  const unsavedGuard = useUnsavedChangesGuard(
    Boolean(
      (pageMode === 'create' || (pageMode === 'detail' && isEditing)) && isDirty,
    ),
  );

  const openList = () => {
    const next = () => {
      setPageMode('list');
      setSelectedId(null);
      setIsEditing(false);
    };

    if (isDirty) {
      unsavedGuard.request(next);
      return;
    }

    next();
  };

  const openCreate = () => {
    setCreateForm(emptyForm);
    setPageMode('create');
    setSelectedId(null);
    setIsEditing(true);
  };

  const openDetail = (id: string) => {
    const next = () => {
      setSelectedId(id);
      setPageMode('detail');
      setIsEditing(false);
    };

    if (isDirty) {
      unsavedGuard.request(next);
      return;
    }

    next();
  };

  if (pageMode === 'create') {
    return (
      <div className="page-grid">
        <PageHeader
          title="Create Template"
          description="Create a reusable communication template for the channels you already support."
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openList}>
                Back
              </Button>
              <Button
                onClick={() => createMutation.mutate(createForm)}
                disabled={createMutation.isPending}
              >
                Create template
              </Button>
            </div>
          }
        />

        <Card className="table-card detail-panel-card">
          <TemplateFormFields form={createForm} setForm={setCreateForm} />
          <div className="detail-form-actions">
            <Button variant="ghost" onClick={openList}>
              Cancel
            </Button>
            <Button
              onClick={() => createMutation.mutate(createForm)}
              disabled={createMutation.isPending}
            >
              Create template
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
          title={isEditing ? 'Edit Template' : activeTemplate?.name ?? 'Template'}
          description={
            isEditing
              ? 'Update the current template without leaving the detail screen.'
              : activeTemplate?.subject ?? 'Inspect the selected template and message body.'
          }
          actions={
            <div className="inline-actions">
              <Button variant="ghost" onClick={openList}>
                Back
              </Button>
              {activeTemplate ? (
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
          <TemplateDetailSkeleton />
        ) : detailQuery.isError || !activeTemplate ? (
          <Card className="table-card">
            <EmptyState
              title="Template detail could not be loaded"
              description="This template did not return from the server. Go back to the gallery and try again."
              actionLabel="Back to templates"
              onAction={openList}
            />
          </Card>
        ) : (
          <>
            <div className="detail-summary-grid">
              <DetailMetric
                label="Channel"
                value={activeTemplate.channel.toUpperCase()}
                helper="Delivery type"
              />
              <DetailMetric
                label="Status"
                value={activeTemplate.isActive ? 'Active' : 'Inactive'}
                helper="Current availability"
              />
              <DetailMetric
                label="Updated"
                value={formatDate(activeTemplate.updatedAt)}
                helper="Latest saved version"
              />
            </div>

            {isEditing ? (
              <Card className="table-card detail-panel-card">
                <TemplateFormFields form={editForm} setForm={setEditForm} />
                <div className="detail-form-actions">
                  <Button
                    variant="ghost"
                    onClick={() => {
                      if (detailQuery.data) {
                        setEditForm(buildFormFromTemplate(detailQuery.data));
                      }
                      setIsEditing(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setDeleteTarget(activeTemplate)}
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
              <div className="module-grid">
                <Card className="table-card detail-panel-card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Message Preview</h2>
                      <p className="card-copy">The exact content currently stored in this template.</p>
                    </div>
                  </div>

                  <div className="stack">
                    <div className="stack-tight">
                      <span className="badge badge-neutral">{activeTemplate.channel.toUpperCase()}</span>
                      <p className="list-item-copy">Key: {activeTemplate.key}</p>
                    </div>
                    {activeTemplate.subject ? (
                      <div className="template-preview-block">
                        <strong>Subject</strong>
                        <p>{activeTemplate.subject}</p>
                      </div>
                    ) : null}
                    <div className="template-preview-block">
                      <strong>Body</strong>
                      <p>{activeTemplate.body}</p>
                    </div>
                  </div>
                </Card>

                <Card className="table-card detail-panel-card">
                  <div className="card-header">
                    <div>
                      <h2 className="card-title">Variables</h2>
                      <p className="card-copy">Fields referenced by this template.</p>
                    </div>
                  </div>

                  <div className="token-row">
                    {extractVariableTokens(activeTemplate.variablesSchema).length ? (
                      extractVariableTokens(activeTemplate.variablesSchema).map((token) => (
                        <span key={token} className="badge badge-neutral">
                          {token}
                        </span>
                      ))
                    ) : (
                      <EmptyState
                        title="No variable keys found"
                        description="Add a variables schema to expose reusable tokens for this template."
                      />
                    )}
                  </div>

                  <pre className="helper-text code-block">
                    {stringifyJson(activeTemplate.variablesSchema ?? {})}
                  </pre>
                </Card>
              </div>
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
              aria-label="Delete template confirmation"
            >
              <div className="stack">
                <div className="stack-tight">
                  <h2 className="card-title">Delete template</h2>
                  <p className="card-copy">
                    <strong>{deleteTarget.name}</strong> will be removed from the active template list.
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

                <ActionStatus status={statusMap['template-delete']} />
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
        title="Templates"
        description="Manage message templates for campaigns and communications."
      />

      <PageToolbar
        search={
          <label className="toolbar-search">
            <SearchIcon className="toolbar-search-icon" />
            <input
              className="toolbar-search-input"
              placeholder="Search templates..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        }
        filters={
          <Combobox
            options={templateChannelFilterOptions}
            value={channelFilter}
            onChange={(value) =>
              setChannelFilter(value as typeof channelFilter)
            }
            placeholder="All types"
          />
        }
        actions={
          <Button className="btn-create" onClick={openCreate}>
            <PlusIcon className="button-icon" />
            New Template
          </Button>
        }
      />

      {isTemplatesLoading ? (
        <TemplatesSkeleton />
      ) : templatesQuery.isError ? (
        <Card className="table-card">
          <EmptyState
            title="Templates could not be loaded"
            description="The template gallery did not return. Retry once the workspace session is ready."
            actionLabel="Retry"
            onAction={() => void templatesQuery.refetch()}
          />
        </Card>
      ) : filteredItems.length ? (
        <>
          <div className="crm-card-grid crm-card-grid-3">
            {pagedItems.map((template) => (
              <button
                key={template.id}
                type="button"
                className="crm-entity-card"
                onClick={() => openDetail(template.id)}
              >
                <div className="crm-entity-card-top">
                  <div className="crm-entity-card-title-wrap">
                    <span className="crm-icon-tile">
                      <TemplateIcon className="crm-icon" />
                    </span>
                    <div className="stack-tight">
                      <p className="list-item-title">{template.name}</p>
                      <div className="inline-actions">
                        <span className="badge badge-neutral">
                          {template.channel.toUpperCase()}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="stack-tight">
                  {template.subject ? <p className="list-item-copy">Subject: {template.subject}</p> : null}
                  <p className="list-item-copy template-card-copy">
                    {template.body}
                  </p>
                </div>

                <div className="token-row">
                  {extractVariableTokens(template.variablesSchema).slice(0, 4).map((token) => (
                    <span key={token} className="badge badge-neutral">
                      {token}
                    </span>
                  ))}
                </div>

                <div className="crm-entity-card-footer">
                  <span className="helper-text">Updated {formatDate(template.updatedAt)}</span>
                  <span className="crm-entity-link">View details</span>
                </div>
              </button>
            ))}
          </div>

          <PaginationControls
            page={page}
            limit={TEMPLATE_PAGE_SIZE}
            total={filteredItems.length}
            totalPages={Math.ceil(filteredItems.length / TEMPLATE_PAGE_SIZE)}
            itemLabel="templates"
            onPageChange={setPage}
          />
        </>
      ) : (
        <Card className="table-card">
          <EmptyState
            title="No templates yet"
            description="Create a reusable template to standardize your outbound messaging."
            actionLabel="Create template"
            onAction={openCreate}
          />
        </Card>
      )}

      <ConfirmDialog
        open={unsavedGuard.isOpen}
        title="Discard unsaved changes?"
        description="You have unsaved template changes. Leave without saving, or stay here and continue editing."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        tone="danger"
        onCancel={unsavedGuard.cancel}
        onConfirm={unsavedGuard.confirm}
      />
    </div>
  );
}

function TemplateFormFields({
  form,
  setForm,
}: {
  form: TemplateFormState;
  setForm: React.Dispatch<React.SetStateAction<TemplateFormState>>;
}) {
  return (
    <div className="form-stack">
      <div className="form-grid">
        <Field label="Channel">
          <Combobox
            options={templateChannelOptions}
            value={form.channel}
            onChange={(value) =>
              setForm((current) => ({
                ...current,
                channel: value as Template['channel'],
              }))
            }
            placeholder="Select channel"
          />
        </Field>

        <Field label="Template key">
          <Input
            value={form.key}
            onChange={(event) =>
              setForm((current) => ({ ...current, key: event.target.value }))
            }
          />
        </Field>
      </div>

      <Field label="Name">
        <Input
          value={form.name}
          onChange={(event) =>
            setForm((current) => ({ ...current, name: event.target.value }))
          }
        />
      </Field>

      <Field label="Subject">
        <Input
          value={form.subject}
          onChange={(event) =>
            setForm((current) => ({ ...current, subject: event.target.value }))
          }
        />
      </Field>

      <Field label="Body">
        <textarea
          className="input textarea"
          value={form.body}
          onChange={(event) =>
            setForm((current) => ({ ...current, body: event.target.value }))
          }
        />
      </Field>

      <Field label="Variables schema JSON">
        <textarea
          className="input textarea"
          value={form.variablesSchema}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              variablesSchema: event.target.value,
            }))
          }
        />
      </Field>

      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(event) =>
            setForm((current) => ({ ...current, isActive: event.target.checked }))
          }
        />
        <span>Template active</span>
      </label>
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

function buildFormFromTemplate(template: Template): TemplateFormState {
  return {
    channel: template.channel,
    name: template.name,
    key: template.key,
    subject: template.subject ?? '',
    body: template.body,
    variablesSchema: stringifyJson(template.variablesSchema ?? {}),
    isActive: template.isActive,
  };
}

function buildTemplateUpdatePayload(template: Template, form: TemplateFormState) {
  const input: {
    channel?: Template['channel'];
    name?: string;
    key?: string;
    subject?: string;
    body?: string;
    variablesSchema?: Record<string, unknown>;
    isActive?: boolean;
  } = {};

  if (form.channel !== template.channel) {
    input.channel = form.channel;
  }

  if (form.name !== template.name) {
    input.name = form.name;
  }

  if ((form.key || undefined) !== (template.key || undefined)) {
    input.key = form.key || undefined;
  }

  if ((form.subject || undefined) !== (template.subject ?? undefined)) {
    input.subject = form.subject || undefined;
  }

  if (form.body !== template.body) {
    input.body = form.body;
  }

  const parsedVariables = parseJsonInput(form.variablesSchema, {});
  if (JSON.stringify(parsedVariables) !== JSON.stringify(template.variablesSchema ?? {})) {
    input.variablesSchema = parsedVariables;
  }

  if (form.isActive !== template.isActive) {
    input.isActive = form.isActive;
  }

  return input;
}

function extractVariableTokens(value: Record<string, unknown> | null) {
  return Object.keys(value ?? {});
}

function TemplatesSkeleton() {
  return (
    <div className="crm-card-grid crm-card-grid-3">
      {Array.from({ length: 9 }).map((_, index) => (
        <Card key={index} className="table-card">
          <Skeleton className="card-skeleton" />
        </Card>
      ))}
    </div>
  );
}

function TemplateDetailSkeleton() {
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
    </div>
  );
}
