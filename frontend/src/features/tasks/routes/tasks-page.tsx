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
import { MoreHorizontalIcon, PlusIcon, SearchIcon } from '@/components/ui/icons';
import { SideSheet } from '@/components/ui/side-sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { listCustomers } from '@/features/customers/api/customers-api';
import { listDeals } from '@/features/deals/api/deals-api';
import { listPeople } from '@/features/people/api/people-api';
import {
  createTask,
  deleteTask,
  getTask,
  listTasks,
  updateTask,
  updateTaskStatus,
  type Task,
} from '@/features/tasks/api/tasks-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { DEFAULT_PAGE_SIZE, OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { formatDate, formatDateInput } from '@/lib/format/formatters';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';

type TaskForm = {
  title: string;
  description: string;
  dueDate: string;
  customerId: string;
  dealId: string;
  status: Task['status'];
};

type TaskFormErrors = {
  title?: string;
};

type ModalState =
  | { mode: 'create' }
  | { mode: 'view' | 'edit'; taskId: string };

const emptyTaskForm: TaskForm = {
  title: '',
  description: '',
  dueDate: '',
  customerId: '',
  dealId: '',
  status: 'todo',
};

const taskStatusOptions: ComboboxOption[] = [
  { value: 'todo', label: 'Todo' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'canceled', label: 'Canceled' },
];

const taskStatusFilterOptions: ComboboxOption[] = [
  { value: 'all', label: 'All statuses' },
  ...taskStatusOptions,
];

export function TasksPage() {
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const queryClient = useQueryClient();
  const { clearStatus, reportError, reportPending, reportSuccess, statusMap } =
    useActionFeedback();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Task['status']>('all');
  const [modalState, setModalState] = useState<ModalState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [actionMenuTaskId, setActionMenuTaskId] = useState<string | null>(null);
  const [form, setForm] = useState<TaskForm>(emptyTaskForm);
  const [errors, setErrors] = useState<TaskFormErrors>({});
  const actionMenuRef = useRef<HTMLDivElement | null>(null);

  const detailTaskId =
    modalState?.mode === 'view' || modalState?.mode === 'edit'
      ? modalState.taskId
      : null;

  const tasksQuery = useQuery({
    queryKey: ['tasks', queryScope, search, statusFilter, page],
    queryFn: () =>
      listTasks({
        q: search.trim() || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        page,
        limit: DEFAULT_PAGE_SIZE,
      }),
    enabled,
  });

  const peopleQuery = useQuery({
    queryKey: ['task-people', queryScope],
    queryFn: () => listPeople({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const accountsQuery = useQuery({
    queryKey: ['task-customers', queryScope],
    queryFn: () => listCustomers({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const dealsQuery = useQuery({
    queryKey: ['task-deals', queryScope],
    queryFn: () => listDeals({ page: 1, limit: OPTION_PAGE_SIZE }),
    enabled,
  });

  const detailQuery = useQuery({
    queryKey: ['task-detail', queryScope, detailTaskId],
    queryFn: () => getTask(detailTaskId!),
    enabled: enabled && Boolean(detailTaskId),
  });

  const customerOptions = useMemo(
    () => buildNamedOptions([...(peopleQuery.data?.items ?? []), ...(accountsQuery.data?.items ?? [])]),
    [peopleQuery.data?.items, accountsQuery.data?.items],
  );
  const customerSelectOptions = useMemo<ComboboxOption[]>(
    () =>
      customerOptions.map((item) => ({
        value: item.id,
        label: item.name,
      })),
    [customerOptions],
  );
  const customerLabelMap = useMemo(
    () =>
      new Map(customerOptions.map((item) => [item.id, item.name])),
    [customerOptions],
  );
  const dealOptions = dealsQuery.data?.items ?? [];
  const dealSelectOptions = useMemo<ComboboxOption[]>(
    () =>
      dealOptions.map((item) => ({
        value: item.id,
        label: item.title,
      })),
    [dealOptions],
  );
  const dealLabelMap = useMemo(
    () => new Map(dealOptions.map((item) => [item.id, item.title])),
    [dealOptions],
  );

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  useEffect(() => {
    if (!actionMenuTaskId) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!actionMenuRef.current?.contains(event.target as Node)) {
        setActionMenuTaskId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActionMenuTaskId(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionMenuTaskId]);

  useEffect(() => {
    if (!modalState) {
      return;
    }

    if (modalState.mode === 'create') {
      setForm(emptyTaskForm);
      setErrors({});
      return;
    }

    if (detailQuery.data && detailQuery.data.id === detailTaskId) {
      setForm(buildFormFromTask(detailQuery.data));
      setErrors({});
    }
  }, [detailQuery.data, detailTaskId, modalState]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      queryClient.invalidateQueries({ queryKey: ['task-detail'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: () =>
      createTask({
        title: form.title,
        description: form.description || undefined,
        dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : undefined,
        customerId: form.customerId || undefined,
        dealId: form.dealId || undefined,
      }),
    onMutate: () => {
      reportPending('task-create', 'Saving task...');
    },
    onSuccess: async (task) => {
      setModalState({ mode: 'view', taskId: task.id });
      setForm(emptyTaskForm);
      setErrors({});
      setPage(1);
      reportSuccess({
        scope: 'task-create',
        title: 'Task created',
        description: task.title,
        statusMessage: 'Saved successfully.',
        highlightId: task.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'task-create',
        title: 'Task creation failed',
        error,
        fallbackMessage: 'Task creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: async () => {
      if (!detailTaskId || !detailQuery.data) {
        throw new Error('Task not selected.');
      }

      const input = buildTaskUpdatePayload(detailQuery.data, form);

      const updatedTask = Object.keys(input).length
        ? await updateTask(detailTaskId, input)
        : detailQuery.data;

      if (form.status !== detailQuery.data.status) {
        return updateTaskStatus(detailTaskId, form.status);
      }

      return updatedTask;
    },
    onMutate: () => {
      reportPending('task-edit', 'Saving task...');
    },
    onSuccess: async (task) => {
      setModalState({ mode: 'view', taskId: task.id });
      setErrors({});
      reportSuccess({
        scope: 'task-edit',
        title: 'Task updated',
        description: task.title,
        statusMessage: 'Saved successfully.',
        highlightId: task.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'task-edit',
        title: 'Task update failed',
        error,
        fallbackMessage: 'Task update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteTask,
    onMutate: () => {
      reportPending('task-delete', 'Deleting task...');
    },
    onSuccess: async (_, id) => {
      setDeleteTarget(null);
      if (detailTaskId === id) {
        setModalState(null);
      }
      reportSuccess({
        scope: 'task-delete',
        title: 'Task deleted',
        description: 'Task',
        statusMessage: 'Deleted successfully.',
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'task-delete',
        title: 'Task delete failed',
        error,
        fallbackMessage: 'Task delete failed.',
      }),
  });

  const items = tasksQuery.data?.items ?? [];
  const isReadOnly = modalState?.mode === 'view';
  const isEditMode = modalState?.mode === 'edit';
  const isCreateMode = modalState?.mode === 'create';
  const modalTitle = isCreateMode ? 'Create task' : isReadOnly ? 'View detail' : 'Edit task';
  const modalStatus =
    modalState?.mode === 'create' ? statusMap['task-create'] : statusMap['task-edit'];

  const openModal = (state: ModalState) => {
    setActionMenuTaskId(null);
    clearStatus('task-create');
    clearStatus('task-edit');
    setErrors({});
    setModalState(state);
  };

  const openDelete = (task: Task) => {
    setActionMenuTaskId(null);
    setDeleteTarget(task);
  };

  return (
    <div className="page-grid">
      <PageHeader
        title="Tasks"
        description={`${tasksQuery.data?.total ?? 0} tasks in this workspace.`}
      />

      <PageToolbar
        search={
          <label className="toolbar-search">
            <SearchIcon className="toolbar-search-icon" />
            <input
              className="toolbar-search-input"
              placeholder="Search tasks..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        }
        filters={
          <Combobox
            options={taskStatusFilterOptions}
            value={statusFilter}
            onChange={(value) => setStatusFilter(value as typeof statusFilter)}
            placeholder="All statuses"
          />
        }
        actions={
          <Button className="btn-create" onClick={() => openModal({ mode: 'create' })}>
            <PlusIcon className="button-icon" />
            Create Task
          </Button>
        }
      />

      <Card className="people-list-card">
        {tasksQuery.isLoading ? (
          <TableListSkeleton columns={5} rows={7} />
        ) : tasksQuery.isError ? (
          <EmptyState
            title="Task list could not be loaded"
            description="The task feed did not return. Retry once the workspace session is ready."
            actionLabel="Retry"
            onAction={() => void tasksQuery.refetch()}
          />
        ) : items.length ? (
          <div className="data-table-wrap">
            <table className="data-table people-table">
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Priority</th>
                  <th>Due date</th>
                  <th>Related to</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {items.map((task) => {
                  const isMenuOpen = actionMenuTaskId === task.id;
                  const relatedLabel = task.dealId
                    ? dealLabelMap.get(task.dealId) ?? 'Linked deal'
                    : task.customerId
                      ? customerLabelMap.get(task.customerId) ?? 'Linked customer'
                      : '-';

                  return (
                    <tr
                      key={task.id}
                      data-clickable="true"
                      onClick={() => openModal({ mode: 'view', taskId: task.id })}
                    >
                      <td>
                        <div className="stack-tight">
                          <p className="list-item-title">{task.title}</p>
                          <p className="list-item-copy">
                            {task.description ?? 'No description'}
                          </p>
                        </div>
                      </td>
                      <td>
                        <span className={`priority-pill priority-${task.priority}`}>
                          {toSentenceCase(task.priority)}
                        </span>
                      </td>
                      <td>{formatDate(task.dueDate)}</td>
                      <td>{relatedLabel}</td>
                      <td>
                        <span className={`status-pill status-${task.status}`}>
                          {toSentenceCase(task.status)}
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
                              setActionMenuTaskId((current) =>
                                current === task.id ? null : task.id,
                              )
                            }
                            aria-label={`Open actions for ${task.title}`}
                          >
                            <MoreHorizontalIcon className="button-icon" />
                          </button>

                          {isMenuOpen ? (
                            <div className="row-action-menu">
                              <button
                                type="button"
                                className="row-action-menu-item"
                                onClick={() => openModal({ mode: 'view', taskId: task.id })}
                              >
                                View detail
                              </button>
                              <button
                                type="button"
                                className="row-action-menu-item"
                                onClick={() => openModal({ mode: 'edit', taskId: task.id })}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="row-action-menu-item row-action-menu-item-danger"
                                onClick={() => openDelete(task)}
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
            title="No tasks yet"
            description="Create a task to start tracking due work, linked records, and completion status."
            actionLabel="Create task"
            onAction={() => openModal({ mode: 'create' })}
          />
        )}

        <PaginationControls
          page={tasksQuery.data?.page ?? page}
          limit={tasksQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
          total={tasksQuery.data?.total ?? 0}
          totalPages={tasksQuery.data?.totalPages ?? 0}
          itemLabel="tasks"
          onPageChange={setPage}
        />

        <ActionStatus status={statusMap['task-delete']} />
      </Card>

      <SideSheet
        open={Boolean(modalState)}
        onClose={() => {
          clearStatus('task-create');
          clearStatus('task-edit');
          setModalState(null);
        }}
        title={modalTitle}
        description={
          isCreateMode
            ? 'Create a task from the same quick side-sheet flow.'
            : isReadOnly
              ? 'Inspect the selected task without changing it.'
              : 'Update the selected task and keep untouched values intact.'
        }
        footer={
          <div className="people-modal-actions">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                clearStatus('task-create');
                clearStatus('task-edit');
                setModalState(null);
              }}
            >
              Close
            </Button>
            {!isReadOnly ? (
              <Button
                type="button"
                onClick={() => {
                  const nextErrors = validateTaskForm(form);
                  setErrors(nextErrors);

                  if (hasTaskErrors(nextErrors)) {
                    return;
                  }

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
                {isCreateMode ? 'Create task' : 'Save changes'}
              </Button>
            ) : null}
          </div>
        }
      >
        {detailTaskId && detailQuery.isLoading ? (
          <SheetDetailSkeleton />
        ) : detailTaskId && detailQuery.isError ? (
          <EmptyState
            title="Task detail could not be loaded"
            description="This task did not return from the server. Close the sheet and try again."
            actionLabel="Close sheet"
            onAction={() => setModalState(null)}
          />
        ) : (
          <div className="form-stack">
            <TaskFormFields
              form={form}
              setForm={setForm}
              errors={errors}
              readOnly={Boolean(isReadOnly)}
              customerOptions={customerSelectOptions}
              dealOptions={dealSelectOptions}
            />

            {!isCreateMode ? (
              <Field label="Status">
                <Combobox
                  options={taskStatusOptions}
                  value={form.status}
                  readOnly={Boolean(isReadOnly)}
                  onChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      status: value as Task['status'],
                    }))
                  }
                  placeholder="Select status"
                />
              </Field>
            ) : null}

            <ActionStatus status={modalStatus} />
          </div>
        )}
      </SideSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete task"
        description={
          deleteTarget
            ? `${deleteTarget.title} will be removed from the active task list.`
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

function TaskFormFields({
  form,
  setForm,
  errors,
  readOnly,
  customerOptions,
  dealOptions,
}: {
  form: TaskForm;
  setForm: React.Dispatch<React.SetStateAction<TaskForm>>;
  errors: TaskFormErrors;
  readOnly: boolean;
  customerOptions: ComboboxOption[];
  dealOptions: ComboboxOption[];
}) {
  return (
    <>
      <Field label="Title" error={errors.title}>
        <Input
          value={form.title}
          className={errors.title ? 'input-invalid' : undefined}
          readOnly={readOnly}
          onChange={(event) =>
            setForm((current) => ({ ...current, title: event.target.value }))
          }
        />
      </Field>

      <Field label="Description">
        <textarea
          className="input textarea"
          value={form.description}
          readOnly={readOnly}
          onChange={(event) =>
            setForm((current) => ({ ...current, description: event.target.value }))
          }
        />
      </Field>

      <div className="form-grid">
        <Field label="Due date">
          <Input
            type="datetime-local"
            value={form.dueDate}
            readOnly={readOnly}
            onChange={(event) =>
              setForm((current) => ({ ...current, dueDate: event.target.value }))
            }
          />
        </Field>

        <Field label="Customer">
          <Combobox
            options={customerOptions}
            value={form.customerId}
            readOnly={readOnly}
            onChange={(value) =>
              setForm((current) => ({ ...current, customerId: value }))
            }
            placeholder="Select customer or person"
            searchPlaceholder="Search customers or people..."
            emptyLabel="No customer or person records found."
            allowClear
          />
        </Field>
      </div>

      <Field label="Deal">
        <Combobox
          options={dealOptions}
          value={form.dealId}
          readOnly={readOnly}
          onChange={(value) =>
            setForm((current) => ({ ...current, dealId: value }))
          }
          placeholder="Select deal"
          searchPlaceholder="Search deals..."
          emptyLabel="No deals available."
          allowClear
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

function buildFormFromTask(task: Task): TaskForm {
  return {
    title: task.title,
    description: task.description ?? '',
    dueDate: formatDateInput(task.dueDate),
    customerId: task.customerId ?? '',
    dealId: task.dealId ?? '',
    status: task.status,
  };
}

function buildTaskUpdatePayload(task: Task, form: TaskForm) {
  const input: {
    title?: string;
    description?: string;
    dueDate?: string;
    customerId?: string;
    dealId?: string;
  } = {};

  if (form.title !== task.title) {
    input.title = form.title;
  }

  if ((form.description || undefined) !== (task.description ?? undefined)) {
    input.description = form.description || undefined;
  }

  const nextDueDate = form.dueDate ? new Date(form.dueDate).toISOString() : undefined;
  const currentDueDate = task.dueDate ?? undefined;
  if (nextDueDate !== currentDueDate) {
    input.dueDate = nextDueDate;
  }

  const nextCustomerId = form.customerId || undefined;
  const currentCustomerId = task.customerId ?? undefined;
  if (nextCustomerId !== currentCustomerId) {
    input.customerId = nextCustomerId;
  }

  const nextDealId = form.dealId || undefined;
  const currentDealId = task.dealId ?? undefined;
  if (nextDealId !== currentDealId) {
    input.dealId = nextDealId;
  }

  return input;
}

function validateTaskForm(form: TaskForm): TaskFormErrors {
  return {
    title: form.title.trim() ? undefined : 'Task title is required.',
  };
}

function hasTaskErrors(errors: TaskFormErrors) {
  return Boolean(errors.title);
}

function toSentenceCase(value: string) {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function buildNamedOptions<T extends { id: string; name: string }>(items: T[]) {
  const unique = new Map<string, { id: string; name: string }>();

  items.forEach((item) => {
    unique.set(item.id, { id: item.id, name: item.name });
  });

  return Array.from(unique.values()).sort((left, right) =>
    left.name.localeCompare(right.name),
  );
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
      <Skeleton className="detail-skeleton-card" />
      <div className="form-grid">
        <Skeleton className="detail-skeleton-card" />
        <Skeleton className="detail-skeleton-card" />
      </div>
    </div>
  );
}
