import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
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
  createRole,
  deleteRole,
  duplicateRole,
  getRole,
  listPermissionCatalog,
  listRoles,
  updateRole,
} from '@/features/system-admin/api/system-admin-api';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { getApiErrorMessage } from '@/lib/errors/api-error';
import { parseJsonInput, stringifyJson } from '@/lib/format/formatters';

type RoleForm = {
  name: string;
  description: string;
  permissionKeys: string[];
  scopePolicy: string;
};

const emptyRoleForm: RoleForm = {
  name: '',
  description: '',
  permissionKeys: [],
  scopePolicy: '{}',
};

export function RolesPage() {
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [createForm, setCreateForm] = useState<RoleForm>(emptyRoleForm);
  const [editForm, setEditForm] = useState<RoleForm>(emptyRoleForm);

  const rolesQuery = useQuery({
    queryKey: ['roles', search, page],
    queryFn: () =>
      listRoles({
        q: search || undefined,
        page,
        limit: DEFAULT_PAGE_SIZE,
      }),
  });

  const catalogQuery = useQuery({
    queryKey: ['permission-catalog'],
    queryFn: listPermissionCatalog,
  });

  const roleDetailQuery = useQuery({
    queryKey: ['role-detail', selectedRoleId],
    queryFn: () => getRole(selectedRoleId!),
    enabled: Boolean(selectedRoleId),
  });

  useEffect(() => {
    const items = rolesQuery.data?.items ?? [];
    if (!items.length) {
      setSelectedRoleId(null);
      return;
    }

    if (!selectedRoleId || !items.some((item) => item.id === selectedRoleId)) {
      setSelectedRoleId(items[0].id);
    }
  }, [selectedRoleId, rolesQuery.data?.items]);

  useEffect(() => {
    if (!catalogQuery.data) {
      return;
    }

    setCreateForm((current) => ({
      ...current,
      scopePolicy:
        current.scopePolicy === '{}'
          ? stringifyJson(catalogQuery.data.defaultScopePolicy)
          : current.scopePolicy,
    }));
  }, [catalogQuery.data]);

  useEffect(() => {
    const role = roleDetailQuery.data;

    if (!role) {
      return;
    }

    setEditForm({
      name: role.name,
      description: role.description ?? '',
      permissionKeys: role.permissionKeys,
      scopePolicy: stringifyJson(role.scopePolicy ?? {}),
    });
  }, [roleDetailQuery.data]);

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['roles'] }),
      queryClient.invalidateQueries({ queryKey: ['role-detail'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: async (input: RoleForm) =>
      createRole({
        name: input.name,
        description: input.description || undefined,
        permissionKeys: input.permissionKeys,
        scopePolicy: parseJsonInput<Record<string, unknown>>(input.scopePolicy, {}),
      }),
    onSuccess: async (role) => {
      setCreateForm(emptyRoleForm);
      setPage(1);
      setSelectedRoleId(role.id);
      setMessage('Role created successfully.');
      await invalidate();
    },
    onError: (error) => setMessage(getApiErrorMessage(error, 'Role creation failed.')),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: RoleForm }) =>
      updateRole(id, {
        name: input.name,
        description: input.description || undefined,
        permissionKeys: input.permissionKeys,
        scopePolicy: parseJsonInput<Record<string, unknown>>(input.scopePolicy, {}),
      }),
    onSuccess: async () => {
      setMessage('Role updated successfully.');
      await invalidate();
    },
    onError: (error) => setMessage(getApiErrorMessage(error, 'Role update failed.')),
  });

  const duplicateMutation = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => duplicateRole(id, name),
    onSuccess: async () => {
      setMessage('Role duplicated successfully.');
      await invalidate();
    },
    onError: (error) => setMessage(getApiErrorMessage(error, 'Role duplication failed.')),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteRole,
    onSuccess: async () => {
      setSelectedRoleId(null);
      setMessage('Role archived successfully.');
      await invalidate();
    },
    onError: (error) => setMessage(getApiErrorMessage(error, 'Role delete failed.')),
  });

  return (
    <div className="page-grid">
      <PageHeader
        title="Roles"
        description="Manage RBAC roles, permission bundles, and scope policy metadata."
        actions={
          <Input
            placeholder="Search roles"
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
              <h2 className="card-title">Create role</h2>
              <p className="card-copy">Attach permission keys and optional scope policy JSON.</p>
            </div>
          </div>

          <RoleFormFields
            form={createForm}
            setForm={setCreateForm}
            permissionKeys={catalogQuery.data?.items ?? []}
          />

          <Button
            onClick={() => createMutation.mutate(createForm)}
            disabled={createMutation.isPending}
          >
            Create role
          </Button>

          {rolesQuery.data?.items.length ? (
            <div className="list">
              {rolesQuery.data.items.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  className={`list-item selectable-card${role.id === selectedRoleId ? ' selected-card' : ''}`}
                  onClick={() => setSelectedRoleId(role.id)}
                >
                  <div>
                    <p className="list-item-title">{role.name}</p>
                    <p className="list-item-copy">
                      {role.isSystem ? 'System role' : 'Custom role'} | {role.usersCount} users
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty-state">No roles are available yet.</div>
          )}

          <PaginationControls
            page={rolesQuery.data?.page ?? page}
            limit={rolesQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
            total={rolesQuery.data?.total ?? 0}
            totalPages={rolesQuery.data?.totalPages ?? 0}
            itemLabel="roles"
            onPageChange={setPage}
          />
        </Card>

        <Card className="resource-detail">
          {roleDetailQuery.data ? (
            <div className="stack">
              <div className="card-header">
                <div>
                  <h2 className="card-title">{roleDetailQuery.data.name}</h2>
                  <p className="card-copy">
                    {roleDetailQuery.data.assignedUsers.length} assigned users
                  </p>
                </div>
                <div className="inline-actions">
                  <Button
                    variant="ghost"
                    onClick={() =>
                      duplicateMutation.mutate({
                        id: roleDetailQuery.data!.id,
                        name: `${roleDetailQuery.data!.name} Copy`,
                      })
                    }
                  >
                    Duplicate
                  </Button>
                  {!roleDetailQuery.data.isSystem ? (
                    <Button
                      variant="ghost"
                      onClick={() => deleteMutation.mutate(roleDetailQuery.data!.id)}
                    >
                      Delete
                    </Button>
                  ) : null}
                </div>
              </div>

              <RoleFormFields
                form={editForm}
                setForm={setEditForm}
                permissionKeys={catalogQuery.data?.items ?? []}
              />

              <Button
                onClick={() =>
                  updateMutation.mutate({
                    id: roleDetailQuery.data!.id,
                    input: editForm,
                  })
                }
                disabled={updateMutation.isPending}
              >
                Save role
              </Button>

              <Card>
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Assigned users</h3>
                    <p className="card-copy">Users currently mapped to this role.</p>
                  </div>
                </div>

                {roleDetailQuery.data.assignedUsers.length ? (
                  <div className="list">
                    {roleDetailQuery.data.assignedUsers.map((user) => (
                      <div key={user.id} className="list-item">
                        <div>
                          <p className="list-item-title">{user.fullName}</p>
                          <p className="list-item-copy">{user.email}</p>
                        </div>
                        <div className="helper-text">{user.status}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">No users are assigned to this role.</div>
                )}
              </Card>
            </div>
          ) : (
            <div className="empty-state">Select a role to inspect its definition.</div>
          )}
        </Card>
      </div>
    </div>
  );
}

function RoleFormFields({
  form,
  setForm,
  permissionKeys,
}: {
  form: RoleForm;
  setForm: Dispatch<SetStateAction<RoleForm>>;
  permissionKeys: string[];
}) {
  return (
    <div className="form-stack">
      <label className="form-row">
        <span>Name</span>
        <Input
          value={form.name}
          onChange={(event) =>
            setForm((current) => ({ ...current, name: event.target.value }))
          }
        />
      </label>

      <label className="form-row">
        <span>Description</span>
        <Input
          value={form.description}
          onChange={(event) =>
            setForm((current) => ({ ...current, description: event.target.value }))
          }
        />
      </label>

      <label className="form-row">
        <span>Permissions</span>
        <select
          className="input"
          multiple
          value={form.permissionKeys}
          onChange={(event) =>
            setForm((current) => ({
              ...current,
              permissionKeys: Array.from(event.currentTarget.selectedOptions).map(
                (option) => option.value,
              ),
            }))
          }
        >
          {permissionKeys.map((permissionKey) => (
            <option key={permissionKey} value={permissionKey}>
              {permissionKey}
            </option>
          ))}
        </select>
      </label>

      <label className="form-row">
        <span>Scope policy JSON</span>
        <textarea
          className="input textarea"
          value={form.scopePolicy}
          onChange={(event) =>
            setForm((current) => ({ ...current, scopePolicy: event.target.value }))
          }
        />
      </label>
    </div>
  );
}
