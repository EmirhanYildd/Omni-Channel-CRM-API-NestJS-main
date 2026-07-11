import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';
import type { CustomerSource } from '@/features/customers/customer-source-options';

export type Customer = {
  id: string;
  companyId: string;
  name: string;
  email: string | null;
  phone: string | null;
  source: CustomerSource;
  type: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export async function listCustomers(
  params?: PaginationParams & {
    q?: string;
  },
) {
  const response = await http.get('/customers', {
    params,
  });
  return unwrapResponse<PaginatedResponse<Customer>>(response.data);
}

export async function getCustomer(id: string) {
  const response = await http.get(`/customers/${id}`);
  return unwrapResponse<Customer>(response.data);
}

export async function createCustomer(input: {
  name: string;
  email?: string;
  phone?: string;
  source?: CustomerSource;
}) {
  const response = await http.post('/customers', input);
  return unwrapResponse<Customer>(response.data);
}

export async function updateCustomer(
  id: string,
  input: { name?: string; email?: string; phone?: string; source?: CustomerSource },
) {
  const response = await http.patch(`/customers/${id}`, input);
  return unwrapResponse<Customer>(response.data);
}

export async function deleteCustomer(id: string) {
  const response = await http.delete(`/customers/${id}`);
  return unwrapResponse<Record<string, unknown>>(response.data);
}
