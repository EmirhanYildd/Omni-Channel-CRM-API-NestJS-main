import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type Campaign = {
  id: string;
  name: string;
  channel: 'email' | 'sms' | 'push';
  audienceType: 'segment' | 'manual';
  status: 'draft' | 'scheduled' | 'sending' | 'done' | 'canceled' | 'failed';
  subject: string | null;
  body: string;
  scheduledAt: string | null;
  launchedAt: string | null;
  completedAt: string | null;
  canceledAt: string | null;
  sentCount: number;
  failedCount: number;
  lastError: string | null;
  segmentId: string | null;
  templateId: string | null;
  manualAudience: {
    customerIds?: string[];
  } | null;
  segment?: {
    id: string;
    name: string;
  } | null;
  template?: {
    id: string;
    name: string;
  } | null;
  createdAt: string;
  updatedAt: string;
};

export type CampaignDetail = Campaign & {
  communicationRecords: Array<Record<string, unknown>>;
  communicationTotal: number;
};

export async function listCampaigns(params?: {
  q?: string;
  status?: Campaign['status'];
  channel?: Campaign['channel'];
} & PaginationParams) {
  const response = await http.get('/campaigns', {
    params,
  });
  return unwrapResponse<PaginatedResponse<Campaign>>(response.data);
}

export async function getCampaign(id: string) {
  const response = await http.get(`/campaigns/${id}`);
  return unwrapResponse<CampaignDetail>(response.data);
}

export async function createCampaign(input: {
  name: string;
  channel: Campaign['channel'];
  audienceType: Campaign['audienceType'];
  segmentId?: string;
  customerIds?: string[];
  subject?: string;
  body?: string;
  scheduledAt?: string;
}) {
  const response = await http.post('/campaigns', input);
  return unwrapResponse<Campaign>(response.data);
}

export async function updateCampaign(
  id: string,
  input: {
    name?: string;
    channel?: Campaign['channel'];
    audienceType?: Campaign['audienceType'];
    segmentId?: string;
    customerIds?: string[];
    subject?: string;
    body?: string;
    scheduledAt?: string;
  },
) {
  const response = await http.patch(`/campaigns/${id}`, input);
  return unwrapResponse<Campaign>(response.data);
}

export async function launchCampaign(id: string) {
  const response = await http.post(`/campaigns/${id}/launch`);
  return unwrapResponse<CampaignDetail>(response.data);
}

export async function cancelCampaign(id: string) {
  const response = await http.post(`/campaigns/${id}/cancel`);
  return unwrapResponse<Campaign>(response.data);
}

export async function deleteCampaign(id: string) {
  const response = await http.delete(`/campaigns/${id}`);
  return unwrapResponse<Campaign>(response.data);
}
