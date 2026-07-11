import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type Template = {
  id: string;
  channel: 'email' | 'sms' | 'push';
  name: string;
  key: string;
  subject: string | null;
  body: string;
  variablesSchema: Record<string, unknown> | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export async function listTemplates(params?: PaginationParams) {
  const response = await http.get('/templates', { params });
  return unwrapResponse<PaginatedResponse<Template>>(response.data);
}

export async function getTemplate(id: string) {
  const response = await http.get(`/templates/${id}`);
  return unwrapResponse<Template>(response.data);
}

export async function createTemplate(input: {
  channel: Template['channel'];
  name: string;
  key?: string;
  subject?: string;
  body: string;
  variablesSchema?: Record<string, unknown>;
  isActive?: boolean;
}) {
  const response = await http.post('/templates', input);
  return unwrapResponse<Template>(response.data);
}

export async function updateTemplate(
  id: string,
  input: {
    channel?: Template['channel'];
    name?: string;
    key?: string;
    subject?: string;
    body?: string;
    variablesSchema?: Record<string, unknown>;
    isActive?: boolean;
  },
) {
  const response = await http.patch(`/templates/${id}`, input);
  return unwrapResponse<Template>(response.data);
}

export async function deleteTemplate(id: string) {
  const response = await http.delete(`/templates/${id}`);
  return unwrapResponse<Template>(response.data);
}
