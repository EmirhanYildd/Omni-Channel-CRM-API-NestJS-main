import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type Deal = {
  id: string;
  customerId: string;
  ownerId: string;
  title: string;
  stage:
    | 'new'
    | 'contacted'
    | 'qualified'
    | 'proposal_sent'
    | 'negotiation'
    | 'won'
    | 'lost';
  value: number | null;
  currency: string | null;
  customer?: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
  };
  owner?: {
    id: string;
    fullName: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
};

export async function listDeals(params?: {
  q?: string;
  stage?: Deal['stage'];
} & PaginationParams) {
  const response = await http.get('/deals', {
    params,
  });
  return unwrapResponse<PaginatedResponse<Deal>>(response.data);
}

export async function getDeal(id: string) {
  const response = await http.get(`/deals/${id}`);
  return unwrapResponse<Deal>(response.data);
}

export async function createDeal(input: {
  customerId: string;
  title: string;
  value?: number;
  currency?: string;
}) {
  const response = await http.post('/deals', input);
  return unwrapResponse<Deal>(response.data);
}

export async function updateDeal(
  id: string,
  input: {
    customerId?: string;
    title?: string;
    value?: number;
    currency?: string;
  },
) {
  const response = await http.patch(`/deals/${id}`, input);
  return unwrapResponse<Deal>(response.data);
}

export async function updateDealStage(id: string, stage: Deal['stage']) {
  const response = await http.patch(`/deals/${id}/stage`, { stage });
  return unwrapResponse<Deal>(response.data);
}

export async function deleteDeal(id: string) {
  const response = await http.delete(`/deals/${id}`);
  return unwrapResponse<{ deleted: boolean }>(response.data);
}
