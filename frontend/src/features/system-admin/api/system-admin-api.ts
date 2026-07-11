import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginationParams } from '@/lib/api/pagination';

export type RoleSummary = {
  id: string;
  name: string;
};

export type AdminUser = {
  id: string;
  membershipId: string;
  fullName: string;
  email: string;
  status: 'active' | 'disabled';
  workspaceRole: string;
  phone: string | null;
  title: string | null;
  department: string | null;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
  roles: RoleSummary[];
  createdAt: string;
};

export type AdminUserDetail = {
  id: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
  phone: string | null;
  title: string | null;
  department: string | null;
  status: 'active' | 'disabled';
  firstLoginRequired: boolean;
  workspaceRole: string;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
  roles: Array<{
    id: string;
    name: string;
    description: string | null;
    scopePolicy: Record<string, unknown> | null;
  }>;
  createdAt: string;
  updatedAt: string;
};

export type AdminUsersResponse = {
  items: AdminUser[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AdminRole = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isDefault: boolean;
  scopePolicy: Record<string, unknown> | null;
  usersCount: number;
  updatedAt: string;
};

export type AdminRoleDetail = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  isDefault: boolean;
  isActive: boolean;
  scopePolicy: Record<string, unknown> | null;
  permissionKeys: string[];
  assignedUsers: Array<{
    id: string;
    fullName: string;
    email: string;
    status: string;
  }>;
  createdAt: string;
  updatedAt: string;
};

export type AdminRolesResponse = {
  items: AdminRole[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type AuditLogItem = {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  route: string | null;
  method: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: {
    id: string;
    fullName: string;
    email: string;
  } | null;
};

export async function listAdminUsers(
  params?: PaginationParams & {
    q?: string;
  },
) {
  const response = await http.get('/system-admin/users', {
    params,
  });
  return unwrapResponse<AdminUsersResponse>(response.data);
}

export async function getAdminUser(id: string) {
  const response = await http.get(`/system-admin/users/${id}`);
  return unwrapResponse<AdminUserDetail>(response.data);
}

export async function createAdminUser(input: {
  firstName: string;
  lastName: string;
  email: string;
  roleIds: string[];
  tempPassword?: string;
  firstLoginRequired?: boolean;
  status?: 'active' | 'disabled';
  phone?: string;
  title?: string;
  department?: string;
}) {
  const response = await http.post('/system-admin/users', input);
  return unwrapResponse<Record<string, unknown>>(response.data);
}

export async function updateAdminUser(
  id: string,
  input: {
    firstName?: string;
    lastName?: string;
    email?: string;
    roleIds?: string[];
    tempPassword?: string;
    firstLoginRequired?: boolean;
    status?: 'active' | 'disabled';
    phone?: string;
    title?: string;
    department?: string;
  },
) {
  const response = await http.patch(`/system-admin/users/${id}`, input);
  return unwrapResponse<AdminUserDetail>(response.data);
}

export async function updateAdminUserStatus(
  id: string,
  status: 'active' | 'disabled',
) {
  const response = await http.post(`/system-admin/users/${id}/status`, { status });
  return unwrapResponse<AdminUserDetail>(response.data);
}

export async function listRoles(
  params?: PaginationParams & {
    q?: string;
  },
) {
  const response = await http.get('/system-admin/roles', {
    params,
  });
  return unwrapResponse<AdminRolesResponse>(response.data);
}

export async function getRole(id: string) {
  const response = await http.get(`/system-admin/roles/${id}`);
  return unwrapResponse<AdminRoleDetail>(response.data);
}

export async function listPermissionCatalog() {
  const response = await http.get('/system-admin/roles/permissions/catalog');
  return unwrapResponse<{
    items: string[];
    defaultScopePolicy: Record<string, unknown>;
  }>(response.data);
}

export async function createRole(input: {
  name: string;
  description?: string;
  permissionKeys: string[];
  scopePolicy?: Record<string, unknown>;
}) {
  const response = await http.post('/system-admin/roles', input);
  return unwrapResponse<AdminRoleDetail>(response.data);
}

export async function updateRole(
  id: string,
  input: {
    name?: string;
    description?: string;
    permissionKeys?: string[];
    scopePolicy?: Record<string, unknown>;
  },
) {
  const response = await http.patch(`/system-admin/roles/${id}`, input);
  return unwrapResponse<AdminRoleDetail>(response.data);
}

export async function duplicateRole(id: string, name: string) {
  const response = await http.post(`/system-admin/roles/${id}/duplicate`, { name });
  return unwrapResponse<AdminRoleDetail>(response.data);
}

export async function deleteRole(id: string) {
  const response = await http.delete(`/system-admin/roles/${id}`);
  return unwrapResponse<{ deleted: boolean }>(response.data);
}

export async function listAuditLogs(params?: PaginationParams) {
  const response = await http.get('/system-admin/audit-logs', {
    params,
  });
  return unwrapResponse<{
    items: AuditLogItem[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }>(response.data);
}
