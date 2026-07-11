import { useEffect, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/app/page-header';
import { PaginationControls } from '@/components/app/pagination-controls';
import {
  createAdminUser,
  getAdminUser,
  listAdminUsers,
  listRoles,
  updateAdminUser,
  updateAdminUserStatus,
} from '@/features/system-admin/api/system-admin-api';
import { DEFAULT_PAGE_SIZE, OPTION_PAGE_SIZE } from '@/lib/api/pagination';
import { getApiErrorMessage } from '@/lib/errors/api-error';
import { formatDate } from '@/lib/format/formatters';

type UserForm = {
  firstName: string;
  lastName: string;
  email: string;
  roleIds: string[];
  tempPassword: string;
  firstLoginRequired: boolean;
  status: 'active' | 'disabled';
  phone: string;
  title: string;
  department: string;
};

const emptyUserForm: UserForm = {
  firstName: '',
  lastName: '',
  email: '',
  roleIds: [],
  tempPassword: '',
  firstLoginRequired: true,
  status: 'active',
  phone: '',
  title: '',
  department: '',
};

export function UsersPage() {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState<UserForm>(emptyUserForm);
  const [editForm, setEditForm] = useState<UserForm>(emptyUserForm);

  const usersQuery = useQuery({
    queryKey: ['admin-users', search, page],
    queryFn: () =>
      listAdminUsers({
        q: search || undefined,
        page,
        limit: DEFAULT_PAGE_SIZE,
      }),
  });

  const rolesQuery = useQuery({
    queryKey: ['admin-roles-options'],
    queryFn: () => listRoles({ page: 1, limit: OPTION_PAGE_SIZE }),
  });

  const userDetailQuery = useQuery({
    queryKey: ['admin-user-detail', selectedUserId],
    queryFn: () => getAdminUser(selectedUserId!),
    enabled: Boolean(selectedUserId),
  });

  useEffect(() => {
    const items = usersQuery.data?.items ?? [];
    if (!items.length) {
      setSelectedUserId(null);
      return;
    }

    if (!selectedUserId || !items.some((item) => item.id === selectedUserId)) {
      setSelectedUserId(items[0].id);
    }
  }, [selectedUserId, usersQuery.data?.items]);

  useEffect(() => {
    const detail = userDetailQuery.data;

    if (!detail) {
      return;
    }

    setEditForm({
      firstName: detail.firstName ?? '',
      lastName: detail.lastName ?? '',
      email: detail.email,
      roleIds: detail.roles.map((role) => role.id),
      tempPassword: '',
      firstLoginRequired: detail.firstLoginRequired,
      status: detail.status,
      phone: detail.phone ?? '',
      title: detail.title ?? '',
      department: detail.department ?? '',
    });
  }, [userDetailQuery.data]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-user-detail'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: createAdminUser,
    onSuccess: async () => {
      setCreateForm(emptyUserForm);
      setPage(1);
      setMessage('User created successfully.');
      await invalidate();
    },
    onError: (error) => setMessage(getApiErrorMessage(error, 'User creation failed.')),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UserForm }) =>
      updateAdminUser(id, {
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email,
        roleIds: input.roleIds,
        tempPassword: input.tempPassword || undefined,
        firstLoginRequired: input.firstLoginRequired,
        status: input.status,
        phone: input.phone || undefined,
        title: input.title || undefined,
        department: input.department || undefined,
      }),
    onSuccess: async () => {
      setMessage('User updated successfully.');
      await invalidate();
    },
    onError: (error) => setMessage(getApiErrorMessage(error, 'User update failed.')),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'active' | 'disabled' }) =>
      updateAdminUserStatus(id, status),
    onSuccess: async () => {
      setMessage('User status updated.');
      await invalidate();
    },
    onError: (error) => setMessage(getApiErrorMessage(error, 'User status update failed.')),
  });

  return (
    <div className="page-grid">
      <PageHeader
        title="Users"
        description="Manage workspace users, lifecycle, roles, and access state."
        actions={
          <Input
            placeholder="Search users"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        }
      />

      {message ? <div className="helper-text">{message}</div> : null}

      <div className="resource-layout">
        <Card className="resource-list">
          <div className="card-header">
            <div>
              <h2 className="card-title">Create user</h2>
              <p className="card-copy">Provision user, membership, and role assignments.</p>
            </div>
          </div>

          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              createMutation.mutate(createForm);
            }}
          >
            <div className="form-grid">
              <label className="form-row">
                <span>First name</span>
                <Input
                  value={createForm.firstName}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, firstName: event.target.value }))
                  }
                />
              </label>
              <label className="form-row">
                <span>Last name</span>
                <Input
                  value={createForm.lastName}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, lastName: event.target.value }))
                  }
                />
              </label>
            </div>

            <label className="form-row">
              <span>Email</span>
              <Input
                value={createForm.email}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, email: event.target.value }))
                }
              />
            </label>

            <label className="form-row">
              <span>Roles</span>
              <select
                className="input"
                multiple
                value={createForm.roleIds}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    roleIds: Array.from(event.currentTarget.selectedOptions).map(
                      (option) => option.value,
                    ),
                  }))
                }
              >
                {(rolesQuery.data?.items ?? []).map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="form-grid">
              <label className="form-row">
                <span>Temp password</span>
                <Input
                  value={createForm.tempPassword}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      tempPassword: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="form-row">
                <span>Status</span>
                <select
                  className="input"
                  value={createForm.status}
                  onChange={(event) =>
                    setCreateForm((current) => ({
                      ...current,
                      status: event.target.value as UserForm['status'],
                    }))
                  }
                >
                  <option value="active">active</option>
                  <option value="disabled">disabled</option>
                </select>
              </label>
            </div>

            <div className="form-grid">
              <label className="form-row">
                <span>Phone</span>
                <Input
                  value={createForm.phone}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, phone: event.target.value }))
                  }
                />
              </label>
              <label className="form-row">
                <span>Title</span>
                <Input
                  value={createForm.title}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, title: event.target.value }))
                  }
                />
              </label>
            </div>

            <label className="form-row">
              <span>Department</span>
              <Input
                value={createForm.department}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, department: event.target.value }))
                }
              />
            </label>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={createForm.firstLoginRequired}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    firstLoginRequired: event.target.checked,
                  }))
                }
              />
              <span>Require password change on first login</span>
            </label>

            <Button type="submit" disabled={createMutation.isPending}>
              Create user
            </Button>
          </form>

          {usersQuery.data?.items.length ? (
            <div className="list">
              {usersQuery.data.items.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  className={`list-item selectable-card${user.id === selectedUserId ? ' selected-card' : ''}`}
                  onClick={() => setSelectedUserId(user.id)}
                >
                  <div>
                    <p className="list-item-title">{user.fullName}</p>
                    <p className="list-item-copy">
                      {user.email} | {user.roles.map((role) => role.name).join(', ') || user.workspaceRole}
                    </p>
                  </div>
                  <div className="helper-text">{user.status}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-state">No users were returned yet.</div>
          )}

          <PaginationControls
            page={usersQuery.data?.page ?? page}
            limit={usersQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
            total={usersQuery.data?.total ?? 0}
            totalPages={usersQuery.data?.totalPages ?? 0}
            itemLabel="users"
            onPageChange={setPage}
          />
        </Card>

        <Card className="resource-detail">
          {userDetailQuery.data ? (
            <div className="stack">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{userDetailQuery.data.fullName}</h2>
                  <p className="card-copy">
                    Last login: {formatDate(userDetailQuery.data.lastLoginAt)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  onClick={() =>
                    statusMutation.mutate({
                      id: userDetailQuery.data.id,
                      status:
                        userDetailQuery.data.status === 'active' ? 'disabled' : 'active',
                    })
                  }
                >
                  {userDetailQuery.data.status === 'active' ? 'Disable' : 'Activate'}
                </Button>
              </div>

              <form
                className="form-stack"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateMutation.mutate({
                    id: userDetailQuery.data!.id,
                    input: editForm,
                  });
                }}
              >
                <div className="form-grid">
                  <label className="form-row">
                    <span>First name</span>
                    <Input
                      value={editForm.firstName}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          firstName: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="form-row">
                    <span>Last name</span>
                    <Input
                      value={editForm.lastName}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          lastName: event.target.value,
                        }))
                      }
                    />
                  </label>
                </div>

                <label className="form-row">
                  <span>Email</span>
                  <Input
                    value={editForm.email}
                    onChange={(event) =>
                      setEditForm((current) => ({ ...current, email: event.target.value }))
                    }
                  />
                </label>

                <label className="form-row">
                  <span>Roles</span>
                  <select
                    className="input"
                    multiple
                    value={editForm.roleIds}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        roleIds: Array.from(event.currentTarget.selectedOptions).map(
                          (option) => option.value,
                        ),
                      }))
                    }
                  >
                    {(rolesQuery.data?.items ?? []).map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="form-grid">
                  <label className="form-row">
                    <span>Temp password</span>
                    <Input
                      value={editForm.tempPassword}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          tempPassword: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <label className="form-row">
                    <span>Status</span>
                    <select
                      className="input"
                      value={editForm.status}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          status: event.target.value as UserForm['status'],
                        }))
                      }
                    >
                      <option value="active">active</option>
                      <option value="disabled">disabled</option>
                    </select>
                  </label>
                </div>

                <div className="form-grid">
                  <label className="form-row">
                    <span>Phone</span>
                    <Input
                      value={editForm.phone}
                      onChange={(event) =>
                        setEditForm((current) => ({ ...current, phone: event.target.value }))
                      }
                    />
                  </label>
                  <label className="form-row">
                    <span>Title</span>
                    <Input
                      value={editForm.title}
                      onChange={(event) =>
                        setEditForm((current) => ({ ...current, title: event.target.value }))
                      }
                    />
                  </label>
                </div>

                <label className="form-row">
                  <span>Department</span>
                  <Input
                    value={editForm.department}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        department: event.target.value,
                      }))
                    }
                  />
                </label>

                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={editForm.firstLoginRequired}
                    onChange={(event) =>
                      setEditForm((current) => ({
                        ...current,
                        firstLoginRequired: event.target.checked,
                      }))
                    }
                  />
                  <span>Require password change on next login</span>
                </label>

                <Button type="submit" disabled={updateMutation.isPending}>
                  Save user
                </Button>
              </form>
            </div>
          ) : (
            <div className="empty-state">Select a user to inspect details.</div>
          )}
        </Card>
      </div>
    </div>
  );
}
