'use client';

import { AlertCircle } from 'lucide-react';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export const controlClass =
  'h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base sm:text-sm text-fg placeholder:text-fg-subtle shadow-xs transition-colors hover:border-fg-muted focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 disabled:bg-surface-sunken disabled:text-fg-subtle disabled:cursor-not-allowed read-only:bg-surface-sunken aria-[invalid=true]:border-danger aria-[invalid=true]:ring-danger';

interface FieldShellProps {
  id: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  srOnlyLabel?: boolean;
  children: ReactNode;
  counter?: ReactNode;
}

export function FieldShell({ id, label, hint, error, required, className, srOnlyLabel, children, counter }: FieldShellProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label ? (
        <label htmlFor={id} className={cn('block text-sm font-medium text-fg', srOnlyLabel && 'sr-only')}>
          {label}
          {required ? (
            <span aria-hidden="true" className="text-danger-text">
              {' '}
              *
            </span>
          ) : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} className="flex items-center gap-1 text-xs text-danger-text">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : hint || counter ? (
        <div className="flex justify-between gap-2">
          {hint ? (
            <p id={`${id}-hint`} className="text-xs text-fg-muted">
              {hint}
            </p>
          ) : (
            <span />
          )}
          {counter ? <span className="text-xs text-fg-subtle tabular-nums">{counter}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function describedBy(id: string, error?: string, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  prefixText?: string;
  containerClassName?: string;
  srOnlyLabel?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, leading, trailing, prefixText, className, containerClassName, id, required, srOnlyLabel, ...props },
  ref,
) {
  const auto = useId();
  const inputId = id ?? auto;
  return (
    <FieldShell id={inputId} label={label} hint={hint} error={error} required={required} className={containerClassName} srOnlyLabel={srOnlyLabel}>
      <div className="relative flex items-center">
        {leading ? <span className="pointer-events-none absolute left-3 text-fg-subtle [&>svg]:size-5">{leading}</span> : null}
        {prefixText ? (
          <span className="pointer-events-none absolute left-3 text-sm text-fg-muted" aria-hidden="true">
            {prefixText}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={describedBy(inputId, error, hint)}
          className={cn(controlClass, leading && 'pl-10', prefixText && 'pl-7', trailing && 'pr-12', className)}
          {...props}
        />
        {trailing ? <span className="absolute right-0">{trailing}</span> : null}
      </div>
    </FieldShell>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  showCount?: boolean;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, className, containerClassName, id, required, showCount, maxLength, value, ...props },
  ref,
) {
  const auto = useId();
  const tid = id ?? auto;
  const len = typeof value === 'string' ? value.length : undefined;
  return (
    <FieldShell
      id={tid}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={containerClassName}
      counter={showCount && maxLength && len !== undefined ? `${len}/${maxLength}` : undefined}
    >
      <textarea
        ref={ref}
        id={tid}
        value={value}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
        aria-describedby={describedBy(tid, error, hint)}
        className={cn(controlClass, 'h-auto min-h-28 py-2.5 resize-y', className)}
        {...props}
      />
    </FieldShell>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  options?: { value: string; label: string; disabled?: boolean }[];
  placeholder?: string;
  containerClassName?: string;
  srOnlyLabel?: boolean;
}

/** Native <select> styled like Input (DESIGN_SYSTEM §5.3): best a11y & mobile UX. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, options, placeholder, className, containerClassName, id, required, children, srOnlyLabel, ...props },
  ref,
) {
  const auto = useId();
  const sid = id ?? auto;
  return (
    <FieldShell id={sid} label={label} hint={hint} error={error} required={required} className={containerClassName} srOnlyLabel={srOnlyLabel}>
      <div className="relative">
        <select
          ref={ref}
          id={sid}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={describedBy(sid, error, hint)}
          className={cn(controlClass, 'appearance-none pr-10', className)}
          {...props}
        >
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options?.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted" aria-hidden="true" />
      </div>
    </FieldShell>
  );
});
