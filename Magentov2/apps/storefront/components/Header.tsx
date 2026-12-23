import Link from 'next/link';
import { getCategories } from '@/lib/magento';

const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME ?? 'Magentov2 Store';

export async function Header() {
  const { data: categories } = await getCategories();
  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-4 py-4">
        <Link href="/" className="text-xl font-bold text-[var(--brand)]">
          {SITE_NAME}
        </Link>
        <nav className="flex flex-1 flex-wrap gap-4 text-sm">
          {(categories ?? []).map((c) => (
            <Link key={c.uid} href={`/category/${encodeURIComponent(c.uid)}`} className="hover:underline">
              {c.name}
            </Link>
          ))}
        </nav>
        <form action="/search" className="flex">
          <input
            name="q"
            placeholder="Search products"
            className="rounded-l-lg border border-neutral-300 px-3 py-1.5 text-sm"
          />
          <button className="rounded-r-lg bg-neutral-900 px-3 text-sm text-white">Search</button>
        </form>
        <Link href="/account" className="text-sm hover:underline">
          Account
        </Link>
        <Link href="/cart" className="text-sm font-semibold hover:underline">
          Cart
        </Link>
      </div>
    </header>
  );
}
