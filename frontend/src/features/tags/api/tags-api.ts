import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginationParams } from '@/lib/api/pagination';

export type Tag = {
  id: string;
  name: string;
  color: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ListTagsResponse = {
  items: Tag[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export async function listTags(
  params?: PaginationParams & {
    q?: string;
  },
) {
  const response = await http.get('/tags', {
    params,
  });

  return unwrapResponse<ListTagsResponse>(response.data);
}

export async function createTag(input: { name: string; color?: string }) {
  const response = await http.post('/tags', input);
  return unwrapResponse<Tag>(response.data);
}

export async function updateTag(
  id: string,
  input: { name?: string; color?: string },
) {
  const response = await http.patch(`/tags/${id}`, input);
  return unwrapResponse<Tag>(response.data);
}

export async function removeTag(id: string) {
  const response = await http.delete(`/tags/${id}`);
  return unwrapResponse<Tag>(response.data);
}
