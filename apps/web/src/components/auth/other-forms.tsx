'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, MailCheck, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { authApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/hooks';
import { toast } from '@/lib/toast';
import { emailField, newPasswordField } from '@/lib/validation';
import { PasswordInput } from './password-input';

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm<{ email: string }>({ resolver: zodResolver(z.object({ email: emailField })), defaultValues: { email: '' } });
  const onSubmit = form.handleSubmit(async ({ email }) => {
    setError(null);
    try {
      await authApi.forgot(email);
      setSent(true);
    } catch (e) {
      if (isApiError(e) && e.status === 429) setError('Too many attempts. Try again in a few minutes.');
      else setError(errorMessage(e));
    }
  });
  return (
    <div>
      <h1 className="text-display-sm font-medium">Reset your password</h1>
      {sent ? (
        <Alert variant="success" className="mt-6" live title="Check your inbox">
          If an account exists for that email, we&apos;ve sent a reset link.
        </Alert>
      ) : (
        <form noValidate method="post" onSubmit={onSubmit} className="mt-8 space-y-5">
          <p className="text-sm text-fg-muted">Enter the email you use for Olivia Market and we&apos;ll send you a link to reset your password.</p>
          {error ? (
            <Alert variant="danger" live>
              {error}
            </Alert>
          ) : null}
          <Input label="Email" type="email" autoComplete="email" {...form.register('email')} error={form.formState.errors.email?.message} />
          <Button type="submit" size="lg" block loading={form.formState.isSubmitting}>
            Send reset link
          </Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm">
        <Link href="/login" className="font-medium text-link underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

const resetSchema = z
  .object({ password: newPasswordField, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match.", path: ['confirm'] });

export function ResetPasswordForm() {
  const sp = useSearchParams();
  const router = useRouter();
  const token = sp.get('token') ?? '';
  const [error, setError] = useState<React.ReactNode>(null);
  const form = useForm<{ password: string; confirm: string }>({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } });
  const onSubmit = form.handleSubmit(async ({ password }) => {
    setError(null);
    try {
      await authApi.reset(token, password);
      toast.success('Password updated.', { body: 'Sign in with your new password.' });
      router.replace('/login');
    } catch (e) {
      if (isApiError(e) && (e.code === 'INVALID_TOKEN' || e.status === 400))
        setError(
          <>
            This reset link has expired.{' '}
            <Link href="/forgot-password" className="font-medium underline">
              Send a new link
            </Link>
          </>,
        );
      else setError(errorMessage(e));
    }
  });
  if (!token)
    return (
      <Alert variant="danger" title="This reset link is incomplete.">
        <Link href="/forgot-password" className="underline">
          Send a new link
        </Link>
      </Alert>
    );
  return (
    <div>
      <h1 className="text-display-sm font-medium">Choose a new password</h1>
      <form noValidate method="post" onSubmit={onSubmit} className="mt-8 space-y-5">
        {error ? (
          <Alert variant="danger" live>
            {error}
          </Alert>
        ) : null}
        <PasswordInput label="New password" autoComplete="new-password" {...form.register('password')} error={form.formState.errors.password?.message} hint="At least 8 characters, including a number." />
        <PasswordInput label="Confirm new password" autoComplete="new-password" {...form.register('confirm')} error={form.formState.errors.confirm?.message} />
        <Button type="submit" size="lg" block loading={form.formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </div>
  );
}

function ResendVerification() {
  const { isAuthenticated } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!isAuthenticated)
    return (
      <Button asChild className="mt-6">
        <Link href="/login?next=/account/profile">Sign in to resend</Link>
      </Button>
    );
  return (
    <Button
      className="mt-6"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await authApi.resendVerification();
          toast.success('Email sent', { body: 'Check your inbox for a confirmation link.' });
        } catch (e) {
          toast.error("Couldn't send email", { body: errorMessage(e) });
        } finally {
          setBusy(false);
        }
      }}
    >
      Resend email
    </Button>
  );
}

export function VerifyEmail() {
  const sp = useSearchParams();
  const token = sp.get('token') ?? '';
  const [state, setState] = useState<'loading' | 'ok' | 'error' | 'missing'>(token ? 'loading' : 'missing');
  const ran = useRef(false);
  useEffect(() => {
    if (!token || ran.current) return;
    ran.current = true;
    authApi
      .verifyEmail(token)
      .then(() => setState('ok'))
      .catch(() => setState('error'));
  }, [token]);
  return (
    <div className="text-center">
      {state === 'loading' ? (
        <>
          <Spinner className="mx-auto size-8" label="Confirming your email…" />
          <h1 className="mt-4 text-display-sm font-medium">Confirming your email…</h1>
        </>
      ) : state === 'ok' ? (
        <>
          <CheckCircle2 className="mx-auto size-16 text-success-text" aria-hidden="true" />
          <h1 className="mt-4 text-display-sm font-medium">Email confirmed</h1>
          <p className="mt-2 text-fg-muted">You&apos;ll now get order updates in your inbox.</p>
          <Button asChild className="mt-6">
            <Link href="/">Start shopping</Link>
          </Button>
        </>
      ) : state === 'missing' ? (
        <>
          <MailCheck className="mx-auto size-16 text-primary" aria-hidden="true" />
          <h1 className="mt-4 text-display-sm font-medium">Check your inbox</h1>
          <p className="mt-2 text-fg-muted">Open the link we emailed you to confirm your address.</p>
        </>
      ) : (
        <>
          <XCircle className="mx-auto size-16 text-danger-text" aria-hidden="true" />
          <h1 className="mt-4 text-display-sm font-medium">This link has expired</h1>
          <p className="mt-2 text-fg-muted">Request a new confirmation email and use the latest link.</p>
          <ResendVerification />

        </>
      )}
    </div>
  );
}
