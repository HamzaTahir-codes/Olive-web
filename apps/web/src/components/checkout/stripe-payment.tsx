'use client';

import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatPrice } from '@/lib/format';

let stripePromise: Promise<Stripe | null> | null = null;
export function getStripe() {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (!key) return null;
  if (!stripePromise) stripePromise = loadStripe(key);
  return stripePromise;
}

function PayForm({ orderId, totalCents, onPaid }: { orderId: string; totalCents?: number; onPaid: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!stripe || !elements || busy) return;
        setBusy(true);
        setError(null);
        const { error: err } = await stripe.confirmPayment({
          elements,
          redirect: 'if_required',
          confirmParams: { return_url: `${window.location.origin}/checkout/confirmation/${orderId}` },
        });
        if (err) {
          setError(
            err.type === 'card_error'
              ? `Your card was declined. Try another payment method. ${err.message ?? ''}`.trim()
              : "We couldn't process your payment. You haven't been charged. Please try again.",
          );
          setBusy(false);
          return;
        }
        onPaid();
      }}
      className="space-y-4"
    >
      <PaymentElement options={{ layout: 'tabs' }} />
      {error ? (
        <Alert variant="danger" live>
          {error}
        </Alert>
      ) : null}
      <Button type="submit" size="lg" block loading={busy} disabled={!stripe}>
        {busy ? 'Processing payment…' : `Pay ${totalCents !== undefined ? formatPrice(totalCents) : 'now'}`}
      </Button>
    </form>
  );
}

/** Stripe Payment Element — loaded lazily (next/dynamic) only on the payment step. */
export default function StripePayment({ clientSecret, orderId, totalCents, onPaid }: { clientSecret: string; orderId: string; totalCents?: number; onPaid: () => void }) {
  const stripe = getStripe();
  if (!stripe) return null;
  return (
    <Elements
      stripe={stripe}
      options={{
        clientSecret,
        appearance: { theme: 'stripe', variables: { colorPrimary: '#4b582a', borderRadius: '8px', fontFamily: 'Inter, system-ui, sans-serif' } },
      }}
    >
      <PayForm orderId={orderId} totalCents={totalCents} onPaid={onPaid} />
    </Elements>
  );
}
