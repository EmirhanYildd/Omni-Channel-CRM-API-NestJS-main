import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type SegmentCondition = {
  field: string;
  operator: string;
  value: string;
};

export type SegmentRules = {
  conditions: SegmentCondition[];
};

export type Segment = {
  id: string;
  name: string;
  description: string | null;
  rules: SegmentRules;
  lastPreviewCount: number | null;
  createdAt: string;
  updatedAt: string;
};

export type SegmentPreview = {
  count: number;
  sample: Array<{
    id: string;
    name: string;
    firstName: string | null;
    lastName: string | null;
    email: string | null;
    phone: string | null;
    lastActivityAt: string | null;
    createdAt: string;
    owner: {
      id: string;
      fullName: string;
      email: string;
    } | null;
  }>;
};

export async function listSegments(
  params?: PaginationParams & {
    q?: string;
  },
) {
  const response = await http.get('/segments', {
    params,
  });
  return unwrapResponse<PaginatedResponse<Segment>>(response.data);
}

export async function getSegment(id: string) {
  const response = await http.get(`/segments/${id}`);
  return unwrapResponse<Segment & { preview: SegmentPreview }>(response.data);
}

export async function createSegment(input: {
  name: string;
  description?: string;
  rules: SegmentRules;
}) {
  const response = await http.post('/segments', input);
  return unwrapResponse<Segment>(response.data);
}

export async function updateSegment(
  id: string,
  input: {
    name?: string;
    description?: string;
    rules?: SegmentRules;
  },
) {
  const response = await http.patch(`/segments/${id}`, input);
  return unwrapResponse<Segment>(response.data);
}

export async function deleteSegment(id: string) {
  const response = await http.delete(`/segments/${id}`);
  return unwrapResponse<Segment>(response.data);
}
