'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Select, Textarea } from '@/components/ui/field';
import { authApi, vendorApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/hooks';
import { useAuthStore } from '@/lib/auth/store';
import { qk } from '@/lib/query-client';
import { COUNTRIES } from '@/lib/status';
import { slugify } from '@/lib/utils';

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your store name.').max(80),
  description: z.string().trim().min(50, 'Tell customers a bit more (at least 50 characters).').max(500),
  supportEmail: z.string().trim().email('Enter an email like name@example.com.'),
  country: z.string().length(2, 'Choose a country.'),
  terms: z.literal(true, { message: 'Agree to the Seller Terms to continue.' }),
});
type Values = z.infer<typeof schema>;

export default function ApplyPage() {
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', description: '', supportEmail: user?.email ?? '', country: 'GR', terms: false as unknown as true },
  });
  useEffect(() => {
    if (user?.vendor) router.replace('/sell/status');
  }, [user?.vendor, router]);
  const name = form.watch('name');
  const description = form.watch('description') ?? '';

  const onSubmit = form.handleSubmit(async ({ terms: _t, ...body }) => {
    setError(null);
    try {
      const res = await vendorApi.apply(body);
      const token = 'accessToken' in res && res.accessToken ? res.accessToken : null;
      if (token) useAuthStore.getState().setSession(token);
      // Role changed to VENDOR: refresh the user so nav shows "Vendor dashboard".
      const me = await authApi.me().catch(() => null);
      if (me) useAuthStore.getState().setUser(me);
      await qc.invalidateQueries({ queryKey: qk.vendorMe });
      router.push('/sell/profile');
    } catch (e) {
      if (isApiError(e) && e.status === 409)
        form.setError('name', { message: `That store name is taken. Try adding your region, e.g. “${body.name} Crete”.` });
      else setError(errorMessage(e));
    }
  });

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5">
      <div>
        <h1 className="text-display-sm font-medium">Tell us about your store</h1>
        <p className="mt-1 text-sm text-fg-muted">This takes about 2 minutes. We review every application within 1–2 business days.</p>
      </div>
      {error ? (
        <Alert variant="danger" live>
          {error}
        </Alert>
      ) : null}
      <Input
        label="Store name"
        required
        {...form.register('name')}
        error={form.formState.errors.name?.message}
        hint={name ? `olivia.market/store/${slugify(name)}` : 'Your store address is created from the name.'}
      />
      <Textarea
        label="What do you sell?"
        required
        maxLength={500}
        showCount
        value={description}
        {...form.register('description')}
        error={form.formState.errors.description?.message}
      />
      <Input label="Support email" type="email" required {...form.register('supportEmail')} error={form.formState.errors.supportEmail?.message} />
      <Select label="Country" required {...form.register('country')} options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))} error={form.formState.errors.country?.message} />
      <div>
        <Checkbox label="I agree to the Seller Terms & 10% commission" {...form.register('terms')} />
        {form.formState.errors.terms ? <p className="text-xs text-danger-text">{form.formState.errors.terms.message}</p> : null}
      </div>
      <Button type="submit" size="lg" block loading={form.formState.isSubmitting}>
        Continue
      </Button>
    </form>
  );
}
