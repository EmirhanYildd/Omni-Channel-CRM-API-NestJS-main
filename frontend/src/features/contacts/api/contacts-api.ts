import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type Contact = {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  title: string | null;
  isPrimary: boolean;
  createdAt: string;
  updatedAt: string;
};

export async function listContacts(
  customerId: string,
  params?: PaginationParams & {
    q?: string;
  },
) {
  const response = await http.get(`/customers/${customerId}/contacts`, {
    params,
  });
  return unwrapResponse<PaginatedResponse<Contact>>(response.data);
}

export async function createContact(
  customerId: string,
  input: {
    firstName: string;
    lastName?: string;
    email?: string;
    phone?: string;
    title?: string;
    isPrimary?: boolean;
  },
) {
  const response = await http.post(`/customers/${customerId}/contacts`, input);
  return unwrapResponse<Contact>(response.data);
}

export async function updateContact(
  customerId: string,
  id: string,
  input: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    title?: string;
    isPrimary?: boolean;
  },
) {
  const response = await http.patch(`/customers/${customerId}/contacts/${id}`, input);
  return unwrapResponse<Contact>(response.data);
}

export async function deleteContact(customerId: string, id: string) {
  const response = await http.delete(`/customers/${customerId}/contacts/${id}`);
  return unwrapResponse<{ deleted: boolean }>(response.data);
}
