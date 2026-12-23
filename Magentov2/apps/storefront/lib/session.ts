import 'server-only';
import { cookies } from 'next/headers';

// Tokens live in HttpOnly cookies, so browser JavaScript never sees them.
const CART_COOKIE = 'mv2_cart';
const TOKEN_COOKIE = 'mv2_customer_token';

const baseCookie = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
};

export async function getCartId(): Promise<string | undefined> {
  return (await cookies()).get(CART_COOKIE)?.value;
}

export async function setCartId(id: string): Promise<void> {
  (await cookies()).set(CART_COOKIE, id, { ...baseCookie, maxAge: 60 * 60 * 24 * 30 });
}

export async function clearCartId(): Promise<void> {
  (await cookies()).delete(CART_COOKIE);
}

export async function getCustomerToken(): Promise<string | undefined> {
  return (await cookies()).get(TOKEN_COOKIE)?.value;
}

export async function setCustomerToken(token: string): Promise<void> {
  // Magento customer tokens last 1 hour by default (Stores > Configuration > Services > OAuth).
  (await cookies()).set(TOKEN_COOKIE, token, { ...baseCookie, maxAge: 60 * 60 });
}

export async function clearCustomerToken(): Promise<void> {
  (await cookies()).delete(TOKEN_COOKIE);
}
