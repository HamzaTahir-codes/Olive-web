'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PasswordInput } from '@/components/auth/password-input';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { authApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/hooks';
import { useAuthStore } from '@/lib/auth/store';
import { toast } from '@/lib/toast';
import { uploadImage } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { newPasswordField } from '@/lib/validation';

function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[0-9]/.test(pw) && /[A-Za-z]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s;
}

const pwSchema = z
  .object({ currentPassword: z.string().min(1, 'Enter your current password.'), newPassword: newPasswordField, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, { message: "Passwords don't match.", path: ['confirm'] });

export default function ProfilePage() {
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const info = useForm<{ name: string }>({
    resolver: zodResolver(z.object({ name: z.string().trim().min(1, 'Enter your name.').max(100) })),
    values: { name: user?.name ?? '' },
  });
  const saveInfo = useMutation({
    mutationFn: (body: { name?: string; avatarUrl?: string | null }) => authApi.updateMe(body),
    onSuccess: (u) => {
      useAuthStore.getState().setUser(u);
      toast.success('Profile saved.');
    },
    onError: (e) => toast.error("Couldn't save changes", { body: errorMessage(e) }),
  });
  const pw = useForm<z.infer<typeof pwSchema>>({ resolver: zodResolver(pwSchema), defaultValues: { currentPassword: '', newPassword: '', confirm: '' } });
  const changePw = useMutation({
    mutationFn: (v: z.infer<typeof pwSchema>) => authApi.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword }),
    onSuccess: () => {
      toast.success('Password updated.');
      pw.reset();
    },
    onError: (e) => {
      if (isApiError(e) && e.code === 'INVALID_PASSWORD') pw.setError('currentPassword', { message: 'Current password is incorrect.' });
      else toast.error("Couldn't update password", { body: errorMessage(e) });
    },
  });
  const resend = useMutation({
    mutationFn: authApi.resendVerification,
    onSuccess: () => toast.success('Email sent', { body: 'Check your inbox for a confirmation link.' }),
  });
  const s = strength(pw.watch('newPassword') ?? '');

  if (!user) return null;
  return (
    <div className="max-w-narrow space-y-6">
      <h1 className="text-display-sm font-medium">Profile</h1>
      <Card>
        <CardHeader title="Personal info" />
        <div className="flex items-center gap-4">
          <Avatar name={user.name} src={user.avatarUrl} size={96} />
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Upload a profile photo"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setUploading(true);
                try {
                  const { url } = await uploadImage(f, 'avatar');
                  saveInfo.mutate({ avatarUrl: url });
                } catch (err) {
                  toast.error('Upload failed', { body: errorMessage(err) });
                } finally {
                  setUploading(false);
                  e.target.value = '';
                }
              }}
            />
            <Button variant="secondary" size="sm" loading={uploading} onClick={() => fileRef.current?.click()}>
              Change photo
            </Button>
          </div>
        </div>
        <form noValidate onSubmit={info.handleSubmit((v) => saveInfo.mutate(v))} className="mt-6 space-y-4">
          <Input label="Name" autoComplete="name" {...info.register('name')} error={info.formState.errors.name?.message} />
          <div className="space-y-1.5">
            <Input label="Email" value={user.email} readOnly />
            {user.emailVerified ? (
              <Badge variant="success">Verified</Badge>
            ) : (
              <p className="flex items-center gap-2 text-xs text-fg-muted">
                Not verified yet.
                <Button variant="link" size="sm" onClick={() => resend.mutate()}>
                  Resend verification
                </Button>
              </p>
            )}
          </div>
          <Button type="submit" loading={saveInfo.isPending}>
            Save changes
          </Button>
        </form>
      </Card>
      <Card>
        <CardHeader title="Password" description="Changing your password signs you out on other devices." />
        <form noValidate onSubmit={pw.handleSubmit((v) => changePw.mutate(v))} className="space-y-4">
          <PasswordInput label="Current password" autoComplete="current-password" {...pw.register('currentPassword')} error={pw.formState.errors.currentPassword?.message} />
          <div>
            <PasswordInput label="New password" autoComplete="new-password" {...pw.register('newPassword')} error={pw.formState.errors.newPassword?.message} />
            <div className="mt-2 flex gap-1" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={cn('h-1 flex-1 rounded-pill', i < s ? (s >= 3 ? 'bg-success' : 'bg-warning') : 'bg-line')} />
              ))}
            </div>
            <p className="mt-1 text-xs text-fg-muted">Strength: {['too short', 'weak', 'okay', 'good', 'strong'][s]}</p>
          </div>
          <PasswordInput label="Confirm new password" autoComplete="new-password" {...pw.register('confirm')} error={pw.formState.errors.confirm?.message} />
          <Button type="submit" loading={changePw.isPending}>
            Update password
          </Button>
        </form>
      </Card>
      <Card>
        <CardHeader title="Appearance" />
        <ThemeToggle />
      </Card>
      <Card>
        <CardHeader title="Danger zone" />
        <Alert variant="danger">
          To delete your account, please{' '}
          <a href="mailto:support@olivia.market" className="underline">
            contact support
          </a>
          .
        </Alert>
      </Card>
    </div>
  );
}
