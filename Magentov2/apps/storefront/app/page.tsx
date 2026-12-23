import { MagentoOffline } from '@/components/MagentoOffline';
import { ProductGrid } from '@/components/ProductGrid';
import { getFeaturedProducts } from '@/lib/magento';

// Incremental Static Regeneration: rebuild the home page at most once a minute.
export const revalidate = 60;

export default async function HomePage() {
  const { ok, data, error } = await getFeaturedProducts();
  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-bold">Shop the catalog</h1>
        <p className="text-neutral-600">Server-rendered from Magento GraphQL.</p>
      </div>
      {!ok ? <MagentoOffline error={error} /> : <ProductGrid products={data.items} />}
    </section>
  );
}
