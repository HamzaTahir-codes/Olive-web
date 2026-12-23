'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Circle } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/field';
import { authApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import { useSessionActions } from '@/lib/auth/hooks';
import { safeNext } from '@/lib/safe-next';
import { cn } from '@/lib/utils';
import { emailField, newPasswordField } from '@/lib/validation';
import { PasswordInput } from './password-input';
import { useHydrated } from '@/lib/use-hydrated';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(100),
  email: emailField,
  password: newPasswordField,
  newsletter: z.boolean().optional(),
});
type Values = z.infer<typeof schema>;

export function RegisterForm() {
  const hydrated = useHydrated();
  const router = useRouter();
  const sp = useSearchParams();
  const next = safeNext(sp.get('next'));
  const { completeAuth } = useSessionActions();
  const [error, setError] = useState<React.ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: '', email: '', password: '', newsletter: false } });
  const pw = form.watch('password') ?? '';
  const q = sp.get('next') ? `?next=${encodeURIComponent(next)}` : '';

  const onSubmit = form.handleSubmit(async ({ name, email, password }) => {
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.register({ name, email, password });
      await completeAuth(res, { next, welcome: 'register' });
      router.replace(next);
    } catch (e) {
      setBusy(false);
      if (isApiError(e) && (e.status === 409 || e.code === 'EMAIL_TAKEN'))
        setError(
          <>
            An account with this email already exists.{' '}
            <Link href={`/login${q}`} className="font-medium underline">
              Sign in instead
            </Link>
          </>,
        );
      else if (isApiError(e) && e.status === 429) setError('Too many attempts. Try again in a few minutes.');
      else {
        const fe = isApiError(e) ? e.fieldErrors() : {};
        for (const [k, msg] of Object.entries(fe)) if (k in form.getValues()) form.setError(k as keyof Values, { message: msg });
        setError(errorMessage(e));
      }
    }
  });

  const rules = [
    ['8+ characters', pw.length >= 8],
    ['a number', /[0-9]/.test(pw)],
  ] as const;

  return (
    <div>
      <h1 className="text-display-sm font-medium">{next.startsWith('/sell') ? 'Create your account to open a store' : 'Create your account'}</h1>
      <p className="mt-1 text-sm text-fg-muted">Track orders, save favorites and hear about new harvests.</p>
      <form noValidate method="post" onSubmit={onSubmit} className="mt-8 space-y-5">
        {error ? (
          <Alert variant="danger" live>
            {error}
          </Alert>
        ) : null}
        <Input label="Name" autoComplete="name" {...form.register('name')} error={form.formState.errors.name?.message} required />
        <Input label="Email" type="email" autoComplete="email" {...form.register('email')} error={form.formState.errors.email?.message} required />
        <div>
          <PasswordInput label="Password" autoComplete="new-password" {...form.register('password')} error={form.formState.errors.password?.message} required />
          <ul className="mt-2 flex gap-4 text-xs" aria-label="Password requirements">
            {rules.map(([label, ok]) => (
              <li key={label} className={cn('flex items-center gap-1', ok ? 'text-success-text' : 'text-fg-muted')}>
                {ok ? <Check className="size-3.5" aria-hidden="true" /> : <Circle className="size-3" aria-hidden="true" />}
                {label}
                <span className="sr-only">{ok ? ' (met)' : ' (not met)'}</span>
              </li>
            ))}
          </ul>
        </div>
        <Checkbox label="Email me harvest news" {...form.register('newsletter')} />
        <p className="text-xs text-fg-muted">By creating an account you agree to our Terms and Privacy Policy.</p>
        <Button type="submit" size="lg" block loading={busy} disabled={!hydrated}>
          Create account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-fg-muted">
        Already have an account?{' '}
        <Link href={`/login${q}`} className="font-medium text-link underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
