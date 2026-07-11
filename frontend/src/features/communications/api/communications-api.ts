import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type CommunicationRecord = {
  id: string;
  channel: 'email' | 'sms' | 'push';
  status: 'queued' | 'sent' | 'delivered' | 'failed';
  triggerSource: 'manual' | 'workflow' | 'campaign';
  provider: string;
  providerMessageId: string | null;
  errorMessage: string | null;
  payloadSnapshot: {
    to?: string;
    subject?: string | null;
    body?: string | null;
    templateKey?: string | null;
    variables?: Record<string, unknown> | null;
  };
  customerId: string | null;
  createdAt: string;
  sentAt: string | null;
  failedAt: string | null;
};

export async function listCommunications(
  params?: PaginationParams & {
    q?: string;
    channel?: CommunicationRecord['channel'];
    status?: CommunicationRecord['status'];
    triggerSource?: CommunicationRecord['triggerSource'];
    order?: 'asc' | 'desc';
  },
) {
  const response = await http.get('/communications', { params });
  return unwrapResponse<PaginatedResponse<CommunicationRecord>>(response.data);
}

export async function sendCommunication(input: {
  channel: CommunicationRecord['channel'];
  to: string;
  subject?: string;
  body?: string;
  templateKey?: string;
  variables?: Record<string, unknown>;
  customerId?: string;
  contactId?: string;
  dealId?: string;
  taskId?: string;
}) {
  const response = await http.post('/communications/send', input);
  return unwrapResponse<CommunicationRecord>(response.data);
}
