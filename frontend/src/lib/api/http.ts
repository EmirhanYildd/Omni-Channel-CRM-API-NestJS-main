import axios, { type AxiosRequestHeaders } from 'axios';
import { env } from '@/lib/env/env';
import { getStoredSession } from '@/lib/auth/session-storage';

export const http = axios.create({
  baseURL: env.apiUrl,
  headers: {
    'Content-Type': 'application/json',
  },
});

http.interceptors.request.use((config) => {
  const session = getStoredSession();
  const headers = (config.headers ?? {}) as AxiosRequestHeaders;

  if (session?.accessToken) {
    headers.Authorization = `Bearer ${session.accessToken}`;
  }

  const activeCompanyId = session?.user.activeCompanyId ?? session?.company?.id;
  if (activeCompanyId) {
    headers['x-company-id'] = activeCompanyId;
  }

  config.headers = headers;
  return config;
});

export type ApiSuccess<T> = {
  success: true;
  data: T;
  meta?: {
    timestamp: string;
    path?: string;
  };
};

export type ApiError = {
  success: false;
  error: {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
    timestamp: string;
    path?: string;
  };
};

export function unwrapResponse<T>(payload: ApiSuccess<T>) {
  return payload.data;
}
