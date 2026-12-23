import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MagentoOffline } from '@/components/MagentoOffline';
import { ProductGrid } from '@/components/ProductGrid';
import { getCategory, getCategoryProducts } from '@/lib/magento';

export const revalidate = 300;

interface Props {
  params: Promise<{ uid: string }>;
}

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { uid } = await params;
  const { data } = await getCategory(decodeURIComponent(uid));
  return data ? { title: data.name } : {};
}

export default async function CategoryPage({ params }: Props) {
  const uid = decodeURIComponent((await params).uid);
  const [category, products] = await Promise.all([getCategory(uid), getCategoryProducts(uid)]);
  if (!category.ok) return <MagentoOffline error={category.error} />;
  if (!category.data) notFound();
  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{category.data.name}</h1>
      {!products.ok ? (
        <MagentoOffline error={products.error} />
      ) : (
        <ProductGrid products={products.data.items} />
      )}
    </section>
  );
}
