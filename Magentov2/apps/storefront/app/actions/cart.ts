'use server';

import { revalidatePath } from 'next/cache';
import { magentoMutation } from '@/lib/graphql/client';
import {
  ADD_PRODUCTS_TO_CART,
  CREATE_EMPTY_CART,
  REMOVE_ITEM_FROM_CART,
  UPDATE_CART_ITEMS,
} from '@/lib/graphql/mutations';
import { getCustomerCartId } from '@/lib/magento';
import { clearCartId, getCartId, getCustomerToken, setCartId } from '@/lib/session';

export interface CartActionState {
  ok: boolean;
  message: string;
}

/** Use the cart in the cookie, or create one (customer cart when logged in). */
async function ensureCartId(token?: string): Promise<string> {
  const existing = await getCartId();
  if (existing) return existing;
  const id = token
    ? await getCustomerCartId(token)
    : (await magentoMutation<{ createEmptyCart: string }>(CREATE_EMPTY_CART)).createEmptyCart;
  await setCartId(id);
  return id;
}

export async function addToCart(_prev: CartActionState, formData: FormData): Promise<CartActionState> {
  const sku = String(formData.get('sku') ?? '');
  const quantity = Math.max(1, Number(formData.get('quantity') ?? 1));
  if (!sku) return { ok: false, message: 'Missing product.' };

  const token = await getCustomerToken();
  try {
    const cartId = await ensureCartId(token);
    const result = await magentoMutation<{
      addProductsToCart: { user_errors: { code: string; message: string }[] };
    }>(ADD_PRODUCTS_TO_CART, {
      variables: { cartId, items: [{ sku, quantity }] },
      token,
    });
    const [firstError] = result.addProductsToCart.user_errors;
    if (firstError) return { ok: false, message: firstError.message };
    revalidatePath('/cart');
    return { ok: true, message: 'Added to cart.' };
  } catch (err) {
    // A stale cart id (expired or already ordered) gets replaced on the next try.
    await clearCartId();
    return { ok: false, message: err instanceof Error ? err.message : 'Could not add to cart.' };
  }
}

export async function updateCartItem(formData: FormData): Promise<void> {
  const cartId = await getCartId();
  if (!cartId) return;
  const uid = String(formData.get('uid'));
  const quantity = Number(formData.get('quantity'));
  const token = await getCustomerToken();
  if (quantity <= 0) {
    await magentoMutation(REMOVE_ITEM_FROM_CART, { variables: { cartId, uid }, token });
  } else {
    await magentoMutation(UPDATE_CART_ITEMS, { variables: { cartId, uid, quantity }, token });
  }
  revalidatePath('/cart');
}
