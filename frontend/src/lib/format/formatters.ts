export function formatDate(value?: string | Date | null) {
  if (!value) {
    return '-';
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '-';
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatDateInput(value?: string | Date | null) {
  if (!value) {
    return '';
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toISOString().slice(0, 16);
}

export function formatCurrency(
  value?: number | null,
  currency = 'USD',
  locale = 'en-US',
) {
  if (value === null || value === undefined) {
    return '-';
  }

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

export function stringifyJson(value: unknown) {
  return JSON.stringify(value ?? {}, null, 2);
}

export function parseJsonInput<T>(value: string, fallback: T) {
  const trimmed = value.trim();

  if (!trimmed) {
    return fallback;
  }

  return JSON.parse(trimmed) as T;
}

export function joinNames(
  firstName?: string | null,
  lastName?: string | null,
  fallback = '-',
) {
  const value = [firstName, lastName].filter(Boolean).join(' ').trim();
  return value || fallback;
}
