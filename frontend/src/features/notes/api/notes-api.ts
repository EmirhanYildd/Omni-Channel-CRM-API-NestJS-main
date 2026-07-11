import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type Note = {
  id: string;
  entityType: 'customer' | 'deal' | 'task';
  entityId: string;
  type: 'note' | 'call' | 'meeting' | 'comment';
  title: string | null;
  content: string;
  activityAt: string;
  createdAt: string;
  updatedAt: string;
  createdBy: {
    id: string;
    fullName: string;
    email: string;
  };
};

export async function listNotes(input: {
  entityType: Note['entityType'];
  entityId: string;
  type?: Note['type'];
} & PaginationParams) {
  const response = await http.get('/notes', {
    params: input,
  });
  return unwrapResponse<PaginatedResponse<Note>>(response.data);
}

export async function createNote(input: {
  entityType: Note['entityType'];
  entityId: string;
  type?: Note['type'];
  title?: string;
  content: string;
  activityAt?: string;
}) {
  const response = await http.post('/notes', input);
  return unwrapResponse<Note>(response.data);
}
