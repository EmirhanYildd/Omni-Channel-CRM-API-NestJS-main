import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type Task = {
  id: string;
  companyId: string;
  assigneeId: string | null;
  customerId: string | null;
  dealId: string | null;
  title: string;
  description: string | null;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'todo' | 'in_progress' | 'done' | 'canceled';
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export async function listTasks(params?: {
  q?: string;
  status?: Task['status'];
} & PaginationParams) {
  const response = await http.get('/tasks', {
    params,
  });
  return unwrapResponse<PaginatedResponse<Task>>(response.data);
}

export async function getTask(id: string) {
  const response = await http.get(`/tasks/${id}`);
  return unwrapResponse<Task>(response.data);
}

export async function createTask(input: {
  title: string;
  description?: string;
  dueDate?: string;
  assigneeId?: string;
  customerId?: string;
  dealId?: string;
}) {
  const response = await http.post('/tasks', input);
  return unwrapResponse<Task>(response.data);
}

export async function updateTask(
  id: string,
  input: {
    title?: string;
    description?: string;
    dueDate?: string;
    assigneeId?: string;
    customerId?: string;
    dealId?: string;
  },
) {
  const response = await http.patch(`/tasks/${id}`, input);
  return unwrapResponse<Task>(response.data);
}

export async function updateTaskStatus(id: string, status: Task['status']) {
  const response = await http.patch(`/tasks/${id}/status`, { status });
  return unwrapResponse<Task>(response.data);
}

export async function deleteTask(id: string) {
  const response = await http.delete(`/tasks/${id}`);
  return unwrapResponse<{ deleted: boolean }>(response.data);
}
