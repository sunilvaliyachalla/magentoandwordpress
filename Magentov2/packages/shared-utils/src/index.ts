import type { Money, SearchCriteria } from '@magentov2/shared-types';

/** Format a Money value, e.g. formatMoney({ value: 19.5, currency: 'USD' }) -> "$19.50". */
export function formatMoney(money: Money | null | undefined, locale = 'en-US'): string {
  if (!money) return '';
  return new Intl.NumberFormat(locale, { style: 'currency', currency: money.currency }).format(
    money.value,
  );
}

/** Format a Magento date string ("2026-12-23 10:15:00", stored in UTC). */
export function formatDate(value: string | null | undefined, locale = 'en-US'): string {
  if (!value) return '';
  const iso = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/** Magento SKUs: 1-64 characters, no leading/trailing spaces. */
export function isValidSku(sku: string): boolean {
  return sku.length > 0 && sku.length <= 64 && sku.trim() === sku;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Turn a SearchCriteria object into the query string Magento REST expects:
 * searchCriteria[filter_groups][0][filters][0][field]=sku&...
 */
export function buildSearchCriteria(criteria: SearchCriteria = {}): string {
  const params = new URLSearchParams();
  criteria.filterGroups?.forEach((group, g) => {
    group.forEach((filter, f) => {
      const base = `searchCriteria[filter_groups][${g}][filters][${f}]`;
      params.set(`${base}[field]`, filter.field);
      params.set(`${base}[value]`, String(filter.value));
      params.set(`${base}[condition_type]`, filter.conditionType ?? 'eq');
    });
  });
  criteria.sortOrders?.forEach((sort, i) => {
    params.set(`searchCriteria[sortOrders][${i}][field]`, sort.field);
    params.set(`searchCriteria[sortOrders][${i}][direction]`, sort.direction);
  });
  params.set('searchCriteria[pageSize]', String(criteria.pageSize ?? 20));
  params.set('searchCriteria[currentPage]', String(criteria.currentPage ?? 1));
  return params.toString();
}

export const ORDER_STATE_LABELS: Record<string, string> = {
  new: 'New',
  pending_payment: 'Pending payment',
  processing: 'Processing',
  complete: 'Complete',
  closed: 'Closed',
  canceled: 'Canceled',
  holded: 'On hold',
};
