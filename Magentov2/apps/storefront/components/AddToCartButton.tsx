'use client';

import { useActionState } from 'react';
import { addToCart, type CartActionState } from '@/app/actions/cart';

const initial: CartActionState = { ok: false, message: '' };

export function AddToCartButton({ sku, disabled }: { sku: string; disabled?: boolean }) {
  const [state, action, pending] = useActionState(addToCart, initial);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="sku" value={sku} />
      <div className="flex gap-2">
        <input
          type="number"
          name="quantity"
          min={1}
          defaultValue={1}
          className="w-20 rounded-lg border border-neutral-300 px-3 py-2"
          aria-label="Quantity"
        />
        <button
          type="submit"
          disabled={disabled || pending}
          className="rounded-lg bg-[var(--brand)] px-6 py-2 font-semibold text-white disabled:opacity-50"
        >
          {pending ? 'Adding…' : 'Add to cart'}
        </button>
      </div>
      {state.message && (
        <p className={state.ok ? 'text-sm text-green-700' : 'text-sm text-red-700'}>{state.message}</p>
      )}
    </form>
  );
}
