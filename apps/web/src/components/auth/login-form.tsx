'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { authApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import { useAuth, useSessionActions } from '@/lib/auth/hooks';
import { safeNext } from '@/lib/safe-next';
import { emailField } from '@/lib/validation';
import { PasswordInput } from './password-input';
import { useHydrated } from '@/lib/use-hydrated';

const schema = z.object({ email: emailField, password: z.string().min(1, 'Enter your password.') });
type Values = z.infer<typeof schema>;

export function LoginForm() {
  const hydrated = useHydrated();
  const router = useRouter();
  const sp = useSearchParams();
  const next = safeNext(sp.get('next'));
  const { completeAuth } = useSessionActions();
  const { isAuthenticated } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  useEffect(() => {
    if (isAuthenticated && !busy) router.replace(next);
  }, [isAuthenticated, busy, next, router]);

  const onSubmit = form.handleSubmit(async (v) => {
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.login(v);
      await completeAuth(res, { next, welcome: 'login' });
      router.replace(next);
    } catch (e) {
      setBusy(false);
      if (isApiError(e) && e.status === 401) setError('Email or password is incorrect.');
      else if (isApiError(e) && e.status === 429) setError('Too many attempts. Try again in a few minutes.');
      else if (isApiError(e) && e.code === 'ACCOUNT_DISABLED') setError('This account has been disabled. Contact support for help.');
      else setError(errorMessage(e));
    }
  });

  const q = sp.get('next') ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <div>
      <h1 className="text-display-sm font-medium">Welcome back</h1>
      <p className="mt-1 text-sm text-fg-muted">Sign in to track orders, save favorites and check out faster.</p>
      <form noValidate method="post" onSubmit={onSubmit} className="mt-8 space-y-5">
        {error ? (
          <Alert variant="danger" live>
            {error}
          </Alert>
        ) : null}
        <Input label="Email" type="email" autoComplete="email" inputMode="email" {...form.register('email')} error={form.formState.errors.email?.message} />
        <PasswordInput label="Password" autoComplete="current-password" {...form.register('password')} error={form.formState.errors.password?.message} />
        <div className="text-right">
          <Link href={`/forgot-password${q}`} className="text-sm font-medium text-link underline underline-offset-4">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" size="lg" block loading={busy} disabled={!hydrated}>
          Sign in
        </Button>
      </form>
      <div className="my-8 flex items-center gap-3 text-xs text-fg-muted">
        <span className="h-px flex-1 bg-line" /> New to Olivia Market? <span className="h-px flex-1 bg-line" />
      </div>
      <Button asChild variant="secondary" size="lg" block>
        <Link href={`/register${q}`}>Create an account</Link>
      </Button>
    </div>
  );
}
