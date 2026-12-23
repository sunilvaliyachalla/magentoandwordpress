import Link from 'next/link';
import type { Product } from '@magentov2/shared-types';
import { Price, StockBadge } from '@magentov2/ui-kit';

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/products/${product.urlKey}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white transition hover:shadow-md"
    >
      <div className="aspect-square bg-neutral-100">
        {product.image?.url && (
          // Plain <img> so any Magento media host works without next/image config.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image.url}
            alt={product.image.label ?? product.name}
            className="h-full w-full object-cover transition group-hover:scale-105"
            loading="lazy"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 font-medium">{product.name}</h3>
        <Price price={product.price} regular={product.regularPrice} />
        <div className="mt-auto">
          <StockBadge status={product.stockStatus} />
        </div>
      </div>
    </Link>
  );
}
