import type { CSSProperties, ReactNode } from 'react';
import type { Money, StockStatus } from '@magentov2/shared-types';
import { formatMoney } from '@magentov2/shared-utils';

/**
 * Small, dependency-free components shared by the storefront (Tailwind) and the
 * ERP (Ant Design). They use inline styles so they look the same in both apps.
 */

export function Price({ price, regular }: { price: Money; regular?: Money }) {
  const discounted = regular && regular.value > price.value;
  return (
    <span style={{ display: 'inline-flex', gap: 6, alignItems: 'baseline' }}>
      <strong>{formatMoney(price)}</strong>
      {discounted && (
        <s style={{ color: '#888', fontSize: '0.85em' }}>{formatMoney(regular)}</s>
      )}
    </span>
  );
}

const badgeBase: CSSProperties = {
  display: 'inline-block',
  padding: '2px 8px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  lineHeight: '18px',
};

export function StockBadge({ status, qty }: { status: StockStatus; qty?: number }) {
  const inStock = status === 'IN_STOCK';
  return (
    <span
      style={{
        ...badgeBase,
        background: inStock ? '#e6f4ea' : '#fdecea',
        color: inStock ? '#1e7e34' : '#b3261e',
      }}
    >
      {inStock ? 'In stock' : 'Out of stock'}
      {qty !== undefined ? ` (${qty})` : ''}
    </span>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div style={{ padding: 32, textAlign: 'center', color: '#666' }}>
      <p style={{ fontWeight: 600, marginBottom: 8 }}>{title}</p>
      {children}
    </div>
  );
}
