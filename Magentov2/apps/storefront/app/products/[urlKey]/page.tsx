import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Price, StockBadge } from '@magentov2/ui-kit';
import { AddToCartButton } from '@/components/AddToCartButton';
import { MagentoOffline } from '@/components/MagentoOffline';
import { getProduct } from '@/lib/magento';

export const revalidate = 300;

interface Props {
  params: Promise<{ urlKey: string }>;
}

// No pages are built ahead of time; each product page is generated on first visit, then cached.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { urlKey } = await params;
  const { data } = await getProduct(urlKey);
  if (!data) return {};
  return {
    title: data.metaTitle ?? data.name,
    description: data.metaDescription,
    openGraph: data.image ? { images: [data.image.url] } : undefined,
  };
}

export default async function ProductPage({ params }: Props) {
  const { urlKey } = await params;
  const { ok, data: product, error } = await getProduct(urlKey);
  if (!ok) return <MagentoOffline error={error} />;
  if (!product) notFound();

  const mainImage = product.gallery[0] ?? product.image;
  return (
    <article className="grid gap-8 md:grid-cols-2">
      <div className="aspect-square overflow-hidden rounded-xl bg-neutral-100">
        {mainImage?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mainImage.url} alt={mainImage.label ?? product.name} className="h-full w-full object-cover" />
        )}
      </div>
      <div className="flex flex-col gap-4">
        <h1 className="text-3xl font-bold">{product.name}</h1>
        <p className="text-sm text-neutral-500">SKU {product.sku}</p>
        <div className="text-2xl">
          <Price price={product.price} regular={product.regularPrice} />
        </div>
        <StockBadge status={product.stockStatus} />
        {product.shortDescription && (
          <div className="prose" dangerouslySetInnerHTML={{ __html: product.shortDescription }} />
        )}
        <AddToCartButton sku={product.sku} disabled={product.stockStatus !== 'IN_STOCK'} />
        {product.description && (
          <div className="prose mt-6 border-t pt-6" dangerouslySetInnerHTML={{ __html: product.description }} />
        )}
      </div>
    </article>
  );
}
