import { http, unwrapResponse } from '@/lib/api/http';

export type SearchResults = {
  customers?: {
    items: Array<Record<string, unknown>>;
    total: number;
  };
  deals?: {
    items: Array<Record<string, unknown>>;
    total: number;
  };
  contacts?: {
    items: Array<Record<string, unknown>>;
    total: number;
  };
};

export async function searchAll(q: string) {
  const response = await http.get('/search', {
    params: {
      q,
      limit: 10,
      types: 'customers,deals,contacts',
    },
  });
  return unwrapResponse<SearchResults>(response.data);
}
