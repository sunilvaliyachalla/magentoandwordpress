import Link from 'next/link';
import { formatMoney } from '@magentov2/shared-utils';
import { EmptyState } from '@magentov2/ui-kit';
import { updateCartItem } from '@/app/actions/cart';
import { MagentoOffline } from '@/components/MagentoOffline';
import { getCart } from '@/lib/magento';
import { getCartId, getCustomerToken } from '@/lib/session';

export const metadata = { title: 'Cart' };

export default async function CartPage() {
  const cartId = await getCartId();
  if (!cartId) {
    return (
      <EmptyState title="Your cart is empty">
        <Link href="/" className="underline">Continue shopping</Link>
      </EmptyState>
    );
  }
  const { ok, data: cart, error } = await getCart(cartId, await getCustomerToken());
  if (!ok) return <MagentoOffline error={error} />;
  if (cart.items.length === 0) return <EmptyState title="Your cart is empty" />;

  return (
    <section className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Cart</h1>
      <ul className="divide-y rounded-xl border bg-white">
        {cart.items.map((item) => (
          <li key={item.uid} className="flex items-center gap-4 p-4">
            <div className="flex-1">
              <p className="font-medium">{item.name}</p>
              <p className="text-xs text-neutral-500">{item.sku}</p>
            </div>
            <form action={updateCartItem} className="flex items-center gap-2">
              <input type="hidden" name="uid" value={item.uid} />
              <input
                type="number"
                name="quantity"
                min={0}
                defaultValue={item.quantity}
                className="w-16 rounded border px-2 py-1"
                aria-label={`Quantity of ${item.name}`}
              />
              <button className="text-sm underline">Update</button>
            </form>
            <p className="w-24 text-right">{formatMoney(item.rowTotal)}</p>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between">
        <p className="text-lg">
          Total: <strong>{formatMoney(cart.grandTotal)}</strong>
        </p>
        {/* Phase 3: shipping address, shipping method, payment and placeOrder */}
        <button disabled className="rounded-lg bg-neutral-300 px-6 py-2 text-neutral-600">
          Checkout (coming in Phase 3)
        </button>
      </div>
    </section>
  );
}
