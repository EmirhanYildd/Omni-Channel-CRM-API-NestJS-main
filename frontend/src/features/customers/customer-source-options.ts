export const CUSTOMER_SOURCE_OPTIONS = [
  { value: 'manual', label: 'Manual entry' },
  { value: 'website', label: 'Website' },
  { value: 'referral', label: 'Referral' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'conference', label: 'Conference' },
  { value: 'outbound', label: 'Outbound' },
] as const;

export type CustomerSource = (typeof CUSTOMER_SOURCE_OPTIONS)[number]['value'];

const CUSTOMER_SOURCE_LABEL_MAP: Record<CustomerSource, string> =
  CUSTOMER_SOURCE_OPTIONS.reduce(
    (accumulator, option) => {
      accumulator[option.value] = option.label;
      return accumulator;
    },
    {} as Record<CustomerSource, string>,
  );

export const DEFAULT_CUSTOMER_SOURCE: CustomerSource = 'manual';

export function formatCustomerSourceLabel(
  source: CustomerSource | null | undefined,
) {
  return source ? CUSTOMER_SOURCE_LABEL_MAP[source] : CUSTOMER_SOURCE_LABEL_MAP.manual;
}
