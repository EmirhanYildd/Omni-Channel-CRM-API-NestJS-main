import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginationParams } from '@/lib/api/pagination';
import type { Tag } from '@/features/tags/api/tags-api';
import type { CustomerSource } from '@/features/customers/customer-source-options';

export type PersonOwner = {
  id: string;
  fullName: string;
  email: string;
};

export type PersonContact = {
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

export type Person = {
  id: string;
  name: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  status: 'active' | 'archived';
  source: CustomerSource;
  owner: PersonOwner | null;
  tags: Tag[];
  contacts: PersonContact[];
  lastActivityAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PersonListResponse = {
  items: Person[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export async function listPeople(params?: {
  q?: string;
  tagId?: string;
  status?: 'active' | 'archived';
} & PaginationParams) {
  const response = await http.get('/people', {
    params,
  });

  return unwrapResponse<PersonListResponse>(response.data);
}

export async function createPerson(input: {
  firstName: string;
  lastName?: string;
  email?: string;
  phone?: string;
  source?: CustomerSource;
  tagIds?: string[];
  initialNote?: string;
}) {
  const response = await http.post('/people', input);
  return unwrapResponse<Person>(response.data);
}

export async function updatePerson(
  id: string,
  input: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    source?: CustomerSource;
    tagIds?: string[];
    status?: 'active' | 'archived';
  },
) {
  const response = await http.patch(`/people/${id}`, input);
  return unwrapResponse<Person>(response.data);
}

export async function getPerson(id: string) {
  const response = await http.get(`/people/${id}`);
  return unwrapResponse<Person>(response.data);
}

export async function archivePerson(id: string) {
  const response = await http.delete(`/people/${id}`);
  return unwrapResponse<Record<string, unknown>>(response.data);
}
