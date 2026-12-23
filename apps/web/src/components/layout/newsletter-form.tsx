'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { toast } from '@/lib/toast';

export function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^\S+@\S+\.\S+$/.test(email)) {
          setError('Enter an email like name@example.com.');
          return;
        }
        setError('');
        setEmail('');
        toast.success("You're on the list", { body: "We'll send harvest news a few times a season." });
      }}
      className="mt-4"
    >
      <label htmlFor="newsletter-email" className="text-sm font-medium text-fg">
        Harvest news, a few times a season
      </label>
      <div className="mt-1.5 flex gap-2">
        <input
          id="newsletter-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'newsletter-error' : undefined}
          placeholder="you@example.com"
          className="h-11 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-3 text-base text-fg placeholder:text-fg-subtle focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        />
        <Button type="submit">Subscribe</Button>
      </div>
      {error ? (
        <p id="newsletter-error" className="mt-1 text-xs text-danger-text">
          {error}
        </p>
      ) : null}
    </form>
  );
}
