import { MagentoOffline } from '@/components/MagentoOffline';
import { ProductGrid } from '@/components/ProductGrid';
import { searchProducts } from '@/lib/magento';

export const metadata = { title: 'Search' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? '').trim();
  if (!q) return <p>Type something in the search box.</p>;
  const { ok, data, error } = await searchProducts(q);
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Results for “{q}”</h1>
      {!ok ? (
        <MagentoOffline error={error} />
      ) : (
        <>
          <p className="text-sm text-neutral-600">{data.totalCount} products</p>
          <ProductGrid products={data.items} />
        </>
      )}
    </section>
  );
}
