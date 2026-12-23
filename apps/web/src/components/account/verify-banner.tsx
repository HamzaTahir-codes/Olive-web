'use client';

import { useMutation } from '@tanstack/react-query';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { authApi } from '@/lib/api/endpoints';
import { errorMessage } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/hooks';
import { toast } from '@/lib/toast';

export function VerifyBanner() {
  const { user } = useAuth();
  const m = useMutation({
    mutationFn: authApi.resendVerification,
    onSuccess: () => toast.success('Email sent', { body: 'Check your inbox for a confirmation link.' }),
    onError: (e) => toast.error("Couldn't send email", { body: errorMessage(e) }),
  });
  if (!user || user.emailVerified) return null;
  return (
    <Alert
      variant="info"
      action={
        <Button variant="secondary" size="sm" onClick={() => m.mutate()} loading={m.isPending}>
          Resend email
        </Button>
      }
    >
      Confirm your email to get order updates.
    </Alert>
  );
}
