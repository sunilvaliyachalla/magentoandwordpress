'use client';

import { useActionState } from 'react';
import { login, register, type AuthState } from '@/app/actions/auth';

const initial: AuthState = { error: null };
const input = 'rounded-lg border border-neutral-300 px-3 py-2';
const button = 'rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white disabled:opacity-50';

export function AuthForms() {
  const [loginState, loginAction, loggingIn] = useActionState(login, initial);
  const [registerState, registerAction, registering] = useActionState(register, initial);

  return (
    <div className="grid gap-10 md:grid-cols-2">
      <form action={loginAction} className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">Sign in</h1>
        <input name="email" type="email" placeholder="Email" required className={input} />
        <input name="password" type="password" placeholder="Password" required className={input} />
        {loginState.error && <p className="text-sm text-red-700">{loginState.error}</p>}
        <button disabled={loggingIn} className={button}>
          {loggingIn ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <form action={registerAction} className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">Create an account</h2>
        <div className="grid grid-cols-2 gap-3">
          <input name="firstname" placeholder="First name" required className={input} />
          <input name="lastname" placeholder="Last name" required className={input} />
        </div>
        <input name="email" type="email" placeholder="Email" required className={input} />
        <input name="password" type="password" placeholder="Password" required className={input} />
        {registerState.error && <p className="text-sm text-red-700">{registerState.error}</p>}
        <button disabled={registering} className={button}>
          {registering ? 'Creating…' : 'Create account'}
        </button>
      </form>
    </div>
  );
}
