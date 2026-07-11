import {
  useDeferredValue,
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
  CUSTOMER_SOURCE_OPTIONS,
  DEFAULT_CUSTOMER_SOURCE,
  formatCustomerSourceLabel,
  type CustomerSource,
} from '@/features/customers/customer-source-options';
import {
  archivePerson,
  createPerson,
  getPerson,
  listPeople,
  type Person,
  updatePerson,
} from '@/features/people/api/people-api';
import { listTags } from '@/features/tags/api/tags-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { DEFAULT_PAGE_SIZE, OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';

type PersonFormState = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  source: CustomerSource;
  initialNote: string;
  tagIds: string[];
  status: 'active' | 'archived';
};

type ModalState =
  | { mode: 'create' }
  | { mode: 'view' | 'edit'; personId: string };

const emptyPersonForm: PersonFormState = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  source: DEFAULT_CUSTOMER_SOURCE,
  initialNote: '',
  tagIds: [],
  status: 'active',
};

const peopleStatusFilterOptions: ComboboxOption[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

const peopleRecordStatusOptions: ComboboxOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
];

export function PeoplePage() {
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const queryClient = useQueryClient();
  const { reportError, reportPending, reportSuccess, statusMap } = useActionFeedback();
  const [page, setPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [modalState, setModalState] = useState<ModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Person | null>(null);
  const [actionMenuPersonId, setActionMenuPersonId] = useState<string | null>(null);
  const [form, setForm] = useState<PersonFormState>(emptyPersonForm);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const detailPersonId =
    modalState?.mode === 'view' || modalState?.mode === 'edit' ? modalState.personId : null;

  const peopleQuery = useQuery({
    queryKey: ['people', queryScope, deferredSearchTerm, statusFilter, page],
    queryFn: () =>
      listPeople({
        q: deferredSearchTerm.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        page,
        limit: DEFAULT_PAGE_SIZE,
      }),
    enabled,
  });

  const tagsQuery = useQuery({
    queryKey: ['tags', queryScope],
    queryFn: () => listTags({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const detailQuery = useQuery({
    queryKey: ['person-detail', queryScope, detailPersonId],
    queryFn: () => getPerson(detailPersonId!),
    enabled: enabled && Boolean(detailPersonId),
  });

  const sourceOptions = useMemo<ComboboxOption[]>(
    () =>
      CUSTOMER_SOURCE_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
      })),
    [],
  );
  const tagOptions = useMemo<ComboboxOption[]>(
    () =>
      (tagsQuery.data?.items ?? []).map((tag) => ({
        value: tag.id,
        label: tag.name,
      })),
    [tagsQuery.data?.items],
  );

  useEffect(() => {
    setPage(1);
  }, [deferredSearchTerm, statusFilter]);

  useEffect(() => {
    if (!actionMenuPersonId) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!actionMenuRef.current?.contains(event.target as Node)) {
        setActionMenuPersonId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActionMenuPersonId(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionMenuPersonId]);

  useEffect(() => {
    if (!modalState) {
      return;
    }

    if (modalState.mode === 'create') {
      setForm(emptyPersonForm);
      return;
    }

    setForm(emptyPersonForm);
  }, [modalState]);

  useEffect(() => {
    if (!detailQuery.data) {
      return;
    }

    setForm(buildFormFromPerson(detailQuery.data));
  }, [detailQuery.data]);

  const invalidatePeople = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['people'] }),
      queryClient.invalidateQueries({ queryKey: ['person-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createPerson({
        firstName: form.firstName,
        lastName: form.lastName || undefined,
        email: form.email || undefined,
        phone: form.phone || undefined,
        source: form.source || undefined,
        tagIds: form.tagIds,
        initialNote: form.initialNote || undefined,
      }),
    onMutate: () => {
      reportPending('people-create', 'Saving contact...');
    },
    onSuccess: async (person) => {
      setModalState(null);
      setForm(emptyPersonForm);
      setPage(1);
      reportSuccess({
        scope: 'people-create',
        title: 'Contact created',
        description: person.name,
        statusMessage: 'Saved successfully.',
        highlightId: person.id,
      });
      await invalidatePeople();
    },
    onError: (error) =>
      reportError({
        scope: 'people-create',
        title: 'Contact creation failed',
        error,
        fallbackMessage: 'Contact creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      updatePerson(detailPersonId!, {
        firstName: form.firstName,
        lastName: form.lastName || undefined,
        email: form.email || undefined,
        phone: form.phone || undefined,
        source: form.source || undefined,
        tagIds: form.tagIds,
        status: form.status,
      }),
    onMutate: () => {
      reportPending('people-edit', 'Saving contact...');
    },
    onSuccess: async (person) => {
      setModalState(null);
      reportSuccess({
        scope: 'people-edit',
        title: 'Contact updated',
        description: person.name,
        statusMessage: 'Saved successfully.',
        highlightId: person.id,
      });
      await invalidatePeople();
    },
    onError: (error) =>
      reportError({
        scope: 'people-edit',
        title: 'Contact update failed',
        error,
        fallbackMessage: 'Contact update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: archivePerson,
    onMutate: () => {
      reportPending('people-delete', 'Deleting contact...');
    },
    onSuccess: async (_, personId) => {
      const person = peopleQuery.data?.items.find((item) => item.id === personId);
      setActionMenuPersonId(null);
      setDeleteTarget(null);
      if (detailPersonId === personId) {
        setModalState(null);
      }
      reportSuccess({
        scope: 'people-delete',
        title: 'Contact deleted',
        description: person?.name ?? 'Contact',
        statusMessage: 'Deleted successfully.',
      });
      await invalidatePeople();
    },
    onError: (error) =>
      reportError({
        scope: 'people-delete',
        title: 'Contact delete failed',
        error,
        fallbackMessage: 'Contact delete failed.',
      }),
  });

  const openModal = (state: ModalState) => {
    setActionMenuPersonId(null);
    setModalState(state);
  };

  const handleDelete = (person: Person) => {
    setActionMenuPersonId(null);
    setDeleteTarget(person);
  };

  const items = peopleQuery.data?.items ?? [];
  const isReadOnly = modalState?.mode === 'view';
  const isEditMode = modalState?.mode === 'edit';
  const isCreateMode = modalState?.mode === 'create';
  const modalTitle = isCreateMode
    ? 'Add contact'
    : isReadOnly
      ? 'View detail'
      : 'Edit contact';
  const modalStatus =
    modalState?.mode === 'create' ? statusMap['people-create'] : statusMap['people-edit'];

  return (
    <div className="page-grid">
      <PageHeader
        title="People"
        description={`${peopleQuery.data?.total ?? 0} contacts in your CRM.`}
      />

      <PageToolbar
        search={
          <label className="toolbar-search">
            <SearchIcon className="toolbar-search-icon" />
            <input
              className="toolbar-search-input"
              placeholder="Search contacts..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </label>
        }
        filters={
          <Combobox
            options={peopleStatusFilterOptions}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as typeof statusFilter)}
            placeholder="All statuses"
          />
        }
        actions={
          <Button className="btn-create" onClick={() => openModal({ mode: 'create' })}>
            <PlusIcon className="button-icon" />
            Add Contact
          </Button>
        }
      />

      <Card className="people-list-card">
        {peopleQuery.isLoading ? (
          <TableListSkeleton columns={6} rows={7} />
        ) : peopleQuery.isError ? (
          <EmptyState
            title="People list could not be loaded"
            description="The contact list did not return. Retry once the workspace session is ready."
            actionLabel="Retry"
            onAction={() => void peopleQuery.refetch()}
          />
        ) : items.length ? (
          <div className="data-table-wrap">
            <table className="data-table people-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Source</th>
                  <th>Email</th>
                  <th>Phone</th>
                  <th>Status</th>
                  <th>Tags</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {items.map((person) => {
                  const isMenuOpen = actionMenuPersonId === person.id;

                  return (
                    <tr
                      key={person.id}
                      data-clickable="true"
                      onClick={() => openModal({ mode: 'view', personId: person.id })}
                    >
                      <td>
                        <div className="people-name-cell">
                          <span className="avatar-chip">{buildInitials(person.name)}</span>
                          <div className="people-name-details">
                            <p className="list-item-title">{person.name}</p>
                            <p className="people-name-meta">
                              {person.owner?.fullName ?? 'Unassigned owner'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>{formatCustomerSourceLabel(person.source)}</td>
                      <td>{person.email ?? '-'}</td>
                      <td>{person.phone ?? '-'}</td>
                      <td>
                        <span className={`status-pill status-${person.status}`}>
                          {capitalize(person.status)}
                        </span>
                      </td>
                      <td>
                        <div className="table-tag-row">
                          {person.tags.length ? (
                            person.tags.slice(0, 3).map((tag) => (
                              <span key={tag.id} className="badge badge-neutral">
                                {tag.name}
                              </span>
                            ))
                          ) : (
                            <span className="helper-text">No tags</span>
                          )}
                        </div>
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
                              setActionMenuPersonId((current) =>
                                current === person.id ? null : person.id,
                              )
                            }
                            aria-label={`Open actions for ${person.name}`}
                          >
                            <MoreHorizontalIcon className="button-icon" />
                          </button>

                          {isMenuOpen ? (
                            <div className="row-action-menu">
                              <button
                                type="button"
                                className="row-action-menu-item"
                                onClick={() => openModal({ mode: 'view', personId: person.id })}
                              >
                                View detail
                              </button>
                              <button
                                type="button"
                                className="row-action-menu-item"
                                onClick={() => openModal({ mode: 'edit', personId: person.id })}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="row-action-menu-item row-action-menu-item-danger"
                                onClick={() => handleDelete(person)}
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
            title="No contacts yet"
            description="Create the first person record to start building your contact database."
            actionLabel="Add contact"
            onAction={() => openModal({ mode: 'create' })}
          />
        )}

        <PaginationControls
          page={peopleQuery.data?.page ?? page}
          limit={peopleQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
          total={peopleQuery.data?.total ?? 0}
          totalPages={peopleQuery.data?.totalPages ?? 0}
          itemLabel="contacts"
          onPageChange={setPage}
        />

        <ActionStatus status={statusMap['people-delete']} />
      </Card>

      <SideSheet
        open={Boolean(modalState)}
        onClose={() => setModalState(null)}
        title={modalTitle}
        description={
          isCreateMode
            ? 'Create a new person record from a single side-sheet flow.'
            : isReadOnly
              ? 'Inspect the current contact details.'
              : 'Update the existing contact details.'
        }
        footer={
          <div className="people-modal-actions">
            <Button type="button" variant="ghost" onClick={() => setModalState(null)}>
              Close
            </Button>
            {!isReadOnly ? (
              <Button
                type="button"
                onClick={() => {
                  if (isCreateMode) {
                    createMutation.mutate();
                    return;
                  }

                  if (isEditMode) {
                    updateMutation.mutate();
                  }
                }}
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {isCreateMode ? 'Create contact' : 'Save changes'}
              </Button>
            ) : null}
          </div>
        }
      >
        {detailPersonId && detailQuery.isLoading ? (
          <SheetDetailSkeleton />
        ) : detailPersonId && detailQuery.isError ? (
          <EmptyState
            title="Contact detail could not be loaded"
            description="This contact did not return from the server. Close the sheet and try again."
            actionLabel="Close sheet"
            onAction={() => setModalState(null)}
          />
        ) : (
          <div className="form-stack">
            <div className="form-grid">
              <Field label="First name">
                <Input
                  value={form.firstName}
                  readOnly={isReadOnly}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, firstName: event.target.value }))
                  }
                />
              </Field>
              <Field label="Last name">
                <Input
                  value={form.lastName}
                  readOnly={isReadOnly}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, lastName: event.target.value }))
                  }
                />
              </Field>
            </div>

            <div className="form-grid">
              <Field label="Email">
                <Input
                  type="email"
                  value={form.email}
                  readOnly={isReadOnly}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, email: event.target.value }))
                  }
                />
              </Field>
              <Field label="Phone">
                <Input
                  value={form.phone}
                  readOnly={isReadOnly}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, phone: event.target.value }))
                  }
                />
              </Field>
            </div>

            <div className="form-grid">
              <Field label="Source">
                <Combobox
                  options={sourceOptions}
                  value={form.source}
                  readOnly={isReadOnly}
                  onChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      source: value as CustomerSource,
                    }))
                  }
                  placeholder="Select source"
                />
              </Field>

              {!isCreateMode ? (
                <Field label="Status">
                  <Combobox
                    options={peopleRecordStatusOptions}
                    value={form.status}
                    readOnly={isReadOnly}
                    onChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        status: value as PersonFormState['status'],
                      }))
                    }
                    placeholder="Select status"
                  />
                </Field>
              ) : (
                <div />
              )}
            </div>

            <Field label="Tags">
              <TagPicker
                options={tagOptions}
                values={form.tagIds}
                readOnly={isReadOnly}
                onChange={(values) =>
                  setForm((current) => ({
                    ...current,
                    tagIds: values,
                  }))
                }
                placeholder="Pick tags"
                searchPlaceholder="Search tags..."
                emptyLabel="No tags available."
              />
            </Field>

            {isCreateMode ? (
              <Field label="Initial note">
                <textarea
                  className="input textarea"
                  value={form.initialNote}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      initialNote: event.target.value,
                    }))
                  }
                />
              </Field>
            ) : null}

            <ActionStatus status={modalStatus} />
          </div>
        )}
      </SideSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete contact"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be removed from the active people list. This action archives the record.`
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="form-row">
      <span>{label}</span>
      {children}
    </label>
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

function buildFormFromPerson(person: Person): PersonFormState {
  return {
    firstName: person.firstName ?? '',
    lastName: person.lastName ?? '',
    email: person.email ?? '',
    phone: person.phone ?? '',
    source: person.source ?? DEFAULT_CUSTOMER_SOURCE,
    initialNote: '',
    tagIds: person.tags.map((tag) => tag.id),
    status: person.status,
  };
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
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
      <div className="form-grid">
        <Skeleton className="detail-skeleton-card" />
        <Skeleton className="detail-skeleton-card" />
      </div>
      <div className="form-grid">
        <Skeleton className="detail-skeleton-card" />
        <Skeleton className="detail-skeleton-card" />
      </div>
      <Skeleton className="detail-skeleton-card" />
    </div>
  );
}
