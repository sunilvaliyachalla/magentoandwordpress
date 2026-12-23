'use server';

import { redirect } from 'next/navigation';
import { isValidEmail } from '@magentov2/shared-utils';
import { magentoMutation } from '@/lib/graphql/client';
import {
  CREATE_CUSTOMER,
  GENERATE_CUSTOMER_TOKEN,
  MERGE_CARTS,
  REVOKE_CUSTOMER_TOKEN,
} from '@/lib/graphql/mutations';
import { getCustomerCartId } from '@/lib/magento';
import {
  clearCartId,
  clearCustomerToken,
  getCartId,
  getCustomerToken,
  setCartId,
  setCustomerToken,
} from '@/lib/session';

export interface AuthState {
  error: string | null;
}

async function signIn(email: string, password: string): Promise<void> {
  const { generateCustomerToken } = await magentoMutation<{
    generateCustomerToken: { token: string };
  }>(GENERATE_CUSTOMER_TOKEN, { variables: { email, password } });
  const token = generateCustomerToken.token;
  await setCustomerToken(token);

  // Move the guest cart into the customer's cart.
  const customerCartId = await getCustomerCartId(token);
  const guestCartId = await getCartId();
  if (guestCartId && guestCartId !== customerCartId) {
    try {
      await magentoMutation(MERGE_CARTS, {
        variables: { source: guestCartId, destination: customerCartId },
        token,
      });
    } catch (err) {
      console.error('[auth] cart merge failed', err);
    }
  }
  await setCartId(customerCartId);
}

export async function login(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!isValidEmail(email) || !password) return { error: 'Enter your email and password.' };
  try {
    await signIn(email, password);
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Login failed.' };
  }
  redirect('/account');
}

export async function register(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const input = {
    firstname: String(formData.get('firstname') ?? '').trim(),
    lastname: String(formData.get('lastname') ?? '').trim(),
    email: String(formData.get('email') ?? '').trim(),
    password: String(formData.get('password') ?? ''),
  };
  if (!input.firstname || !input.lastname || !isValidEmail(input.email) || !input.password) {
    return { error: 'Fill in every field.' };
  }
  try {
    await magentoMutation(CREATE_CUSTOMER, { variables: { input } });
    await signIn(input.email, input.password);
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Registration failed.' };
  }
  redirect('/account');
}

export async function logout(): Promise<void> {
  const token = await getCustomerToken();
  if (token) {
    try {
      await magentoMutation(REVOKE_CUSTOMER_TOKEN, { token });
    } catch {
      // Token may already be expired; clearing the cookie is enough.
    }
  }
  await clearCustomerToken();
  await clearCartId();
  redirect('/');
}
