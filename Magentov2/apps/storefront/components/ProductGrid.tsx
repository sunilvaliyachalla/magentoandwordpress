import type { Product } from '@magentov2/shared-types';
import { EmptyState } from '@magentov2/ui-kit';
import { ProductCard } from './ProductCard';

export function ProductGrid({ products }: { products: Product[] }) {
  if (products.length === 0) return <EmptyState title="No products found" />;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
      {products.map((p) => (
        <ProductCard key={p.uid} product={p} />
      ))}
    </div>
  );
}
