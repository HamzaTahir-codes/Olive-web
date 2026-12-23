'use client';

import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import { Input, Select } from '@/components/ui/field';
import { COUNTRIES } from '@/lib/status';
import type { AddressFormValues } from '@/lib/validation';

/** Address inputs with visible labels + autocomplete tokens (shared by checkout and account). */
export function AddressFields({
  register,
  errors,
  showLabel = false,
  idPrefix = 'addr',
}: {
  register: UseFormRegister<AddressFormValues>;
  errors: FieldErrors<AddressFormValues>;
  showLabel?: boolean;
  idPrefix?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {showLabel ? (
        <Input id={`${idPrefix}-label`} label="Label (optional)" placeholder="Home, Work…" containerClassName="sm:col-span-2" {...register('label')} />
      ) : null}
      <Input id={`${idPrefix}-name`} label="Full name" autoComplete="name" required {...register('name')} error={errors.name?.message} />
      <Input id={`${idPrefix}-phone`} label="Phone" type="tel" autoComplete="tel" required {...register('phone')} error={errors.phone?.message} />
      <Select
        id={`${idPrefix}-country`}
        label="Country"
        autoComplete="country"
        required
        containerClassName="sm:col-span-2"
        {...register('country')}
        error={errors.country?.message}
        options={COUNTRIES.map((c) => ({ value: c.code, label: c.name }))}
      />
      <Input
        id={`${idPrefix}-line1`}
        label="Address line 1"
        autoComplete="address-line1"
        required
        containerClassName="sm:col-span-2"
        {...register('line1')}
        error={errors.line1?.message}
      />
      <Input id={`${idPrefix}-line2`} label="Address line 2 (optional)" autoComplete="address-line2" containerClassName="sm:col-span-2" {...register('line2')} />
      <Input id={`${idPrefix}-city`} label="City" autoComplete="address-level2" required {...register('city')} error={errors.city?.message} />
      <Input id={`${idPrefix}-state`} label="State / region" autoComplete="address-level1" {...register('state')} error={errors.state?.message} />
      <Input id={`${idPrefix}-postal`} label="Postal code" autoComplete="postal-code" required {...register('postalCode')} error={errors.postalCode?.message} />
    </div>
  );
}

export const emptyAddress: AddressFormValues = { name: '', phone: '', country: 'US', line1: '', line2: '', city: '', state: '', postalCode: '', label: '' };

export function cleanAddress(v: AddressFormValues) {
  return {
    name: v.name,
    phone: v.phone,
    country: v.country.toUpperCase(),
    line1: v.line1,
    line2: v.line2 || null,
    city: v.city,
    state: v.state || null,
    postalCode: v.postalCode,
    label: v.label || null,
  };
}
