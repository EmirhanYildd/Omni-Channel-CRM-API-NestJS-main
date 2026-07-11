import { isAxiosError } from 'axios';
import type { ApiError } from '@/lib/api/http';

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (isAxiosError<ApiError>(error)) {
    return error.response?.data?.error?.message ?? fallback;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
