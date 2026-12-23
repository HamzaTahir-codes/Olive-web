'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Lock, ShoppingBag, TestTube2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AddressFields, cleanAddress, emptyAddress } from '@/components/forms/address-fields';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox, RadioCard } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { CartLineSkeleton, Skeleton } from '@/components/ui/skeleton';
import { SmartImage } from '@/components/ui/smart-image';
import { Spinner } from '@/components/ui/spinner';
import { type StepState, Stepper } from '@/components/ui/stepper';
import { addressApi, checkoutApi } from '@/lib/api/endpoints';
import { errorMessage, isApiError } from '@/lib/api/client';
import type { Address, Cart, CheckoutBody, Quote } from '@/lib/api/types';
import { bootstrapAuth, useAuth } from '@/lib/auth/hooks';
import { useCart } from '@/lib/cart/hooks';
import { groupByVendor } from '@/lib/cart/logic';
import { useCheckoutStore } from '@/lib/checkout-store';
import { formatPrice } from '@/lib/format';
import { qk } from '@/lib/query-client';
import { cn, uuid } from '@/lib/utils';
import { type AddressFormValues, addressSchema } from '@/lib/validation';
import { getStripe } from './stripe-payment';
import { useHydrated } from '@/lib/use-hydrated';

const StripePayment = dynamic(() => import('./stripe-payment'), {
  ssr: false,
  loading: () => <Skeleton className="h-48 w-full rounded-lg" />,
});

const NEW = '__new__';
const SNAP_KEY = 'olivia-checkout-cart';
function readSnapshot(): Cart | null {
  try {
    return typeof window === 'undefined' ? null : (JSON.parse(sessionStorage.getItem(SNAP_KEY) ?? 'null') as Cart | null);
  } catch {
    return null;
  }
}
function writeSnapshot(c: Cart | null) {
  try {
    if (c) sessionStorage.setItem(SNAP_KEY, JSON.stringify(c));
    else sessionStorage.removeItem(SNAP_KEY);
  } catch {
    /* ignore */
  }
}

function couponMessage(e: unknown, subtotalCents = 0): string {
  if (!isApiError(e)) return errorMessage(e);
  const d = (e.details ?? {}) as { endsAt?: string; minSubtotalCents?: number; missingCents?: number };
  const missing = d.missingCents ?? (d.minSubtotalCents ? Math.max(0, d.minSubtotalCents - subtotalCents) : 0);
  switch (e.code) {
    case 'COUPON_EXPIRED':
      return d.endsAt ? `This code expired on ${new Date(d.endsAt).toLocaleDateString('en-US')}.` : 'This code has expired.';
    case 'COUPON_MIN_SUBTOTAL':
      return missing ? `Add ${formatPrice(missing)} more to use this code.` : e.message;
    case 'COUPON_USAGE_LIMIT':
    case 'COUPON_EXHAUSTED':
      return 'This code has reached its usage limit.';
    case 'COUPON_NOT_STARTED':
      return "This code isn't active yet.";
    case 'COUPON_NOT_APPLICABLE':
      return "This code doesn't apply to the items in your cart.";
    case 'COUPON_INVALID':
    case 'COUPON_NOT_FOUND':
      return "This code isn't valid. Check the spelling and try again.";
    default:
      return e.message || "This code isn't valid. Check the spelling and try again.";
  }
}

function GuestGate({ redirect = false }: { redirect?: boolean }) {
  const next = encodeURIComponent('/checkout');
  const router = useRouter();
  // Checkout requires an account: go straight to sign-in (cart is merged after login). The gate stays as a no-JS/slow fallback.
  useEffect(() => {
    if (redirect) router.replace(`/login?next=${next}`);
  }, [redirect, router, next]);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-display-sm font-medium">How would you like to check out?</h1>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="font-sans text-lg font-semibold">Sign in</h2>
          <p className="mt-1 text-sm text-fg-muted">Use your Olivia Market account to check out faster.</p>
          <Button asChild block className="mt-4">
            <Link href={`/login?next=${next}`}>Sign in</Link>
          </Button>
          <Link href={`/forgot-password?next=${next}`} className="mt-3 inline-block text-sm text-link underline underline-offset-4">
            Forgot password?
          </Link>
        </Card>
        <Card>
          <h2 className="font-sans text-lg font-semibold">New here?</h2>
          <p className="mt-1 text-sm text-fg-muted">Create an account to track orders.</p>
          <Button asChild variant="secondary" block className="mt-4">
            <Link href={`/register?next=${next}`}>Create account</Link>
          </Button>
        </Card>
      </div>
      <p className="mt-4 text-sm text-fg-muted">Your cart will be saved to your account.</p>
    </div>
  );
}

export function CheckoutView() {
  const hydrated = useHydrated();
  const { status, user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: liveCart, isLoading: cartLoading } = useCart();
  const [snapshot, setSnapshot] = useState<Cart | null>(() => readSnapshot());
  const authed = status === 'authenticated';
  const order = useCheckoutStore((s) => s.order);
  const setOrder = useCheckoutStore((s) => s.setOrder);
  const resetOrder = useCheckoutStore((s) => s.reset);

  useEffect(() => {
    void bootstrapAuth(true);
  }, []);

  const addresses = useQuery({ queryKey: qk.addresses, queryFn: addressApi.list, enabled: authed });
  const saved = useMemo(() => addresses.data ?? [], [addresses.data]);
  const [choice, setChoice] = useState<string | null>(null);
  useEffect(() => {
    if (choice !== null || !addresses.isSuccess) return;
    setChoice(saved.find((a) => a.isDefault)?.id ?? saved[0]?.id ?? NEW);
  }, [addresses.isSuccess, saved, choice]);
  const useNew = choice === NEW;
  const [saveAddress, setSaveAddress] = useState(true);

  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: { ...emptyAddress, name: user?.name ?? '' },
    mode: 'onTouched',
  });
  const watched = form.watch();
  const newAddrValid = useMemo(() => addressSchema.safeParse(watched).success, [watched]);

  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState<string | undefined>();
  const [couponError, setCouponError] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [priceChanged, setPriceChanged] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);

  const body = useMemo<CheckoutBody | null>(() => {
    if (!useNew && choice) return { addressId: choice, couponCode: coupon };
    if (useNew && newAddrValid) return { address: cleanAddress(watched), couponCode: coupon };
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice, useNew, newAddrValid, coupon, JSON.stringify(watched)]);
  const cart = order && snapshot ? snapshot : liveCart;
  // Order staleness depends on address/coupon only; the cart itself is emptied server-side once the order exists.
  const signature = useMemo(() => JSON.stringify(body), [body]);
  const itemsKey = useMemo(() => JSON.stringify(liveCart?.items.map((i) => [i.variant.id, i.quantity])), [liveCart?.items]);

  // An order created for a different address/cart/coupon is stale: go back to step 2 and re-quote.
  useEffect(() => {
    if (order && order.signature && order.signature !== signature && !placing) resetOrder();
  }, [signature, order, placing, resetOrder]);

  // Auto-quote (debounced) whenever the address / coupon / cart changes.
  const quoteMut = useMutation({ mutationFn: (b: CheckoutBody) => checkoutApi.quote(b) });
  useEffect(() => {
    if (!authed || !body || order || !liveCart?.items.length) return;
    const t = setTimeout(() => {
      quoteMut.mutate(body, {
        onSuccess: (q) => {
          setQuote(q);
          setQuoteError(null);
          if (body.couponCode) setCouponError(null);
          void getStripe(); // warm Stripe.js on step 2 so payment renders instantly
        },
        onError: (e) => {
          if (body.couponCode && isApiError(e) && /COUPON/i.test(e.code)) {
            setCouponError(couponMessage(e, cart?.subtotalCents));
            setCoupon(undefined);
          } else setQuoteError(errorMessage(e, "Couldn't calculate shipping."));
        },
      });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, itemsKey, authed, !!order]);

  const step: 1 | 2 | 3 = order ? 3 : quote && body ? 2 : 1;
  const steps: { label: string; state: StepState }[] = [
    { label: 'Address', state: step > 1 ? 'complete' : 'current' },
    { label: 'Shipping & review', state: step > 2 ? 'complete' : step === 2 ? 'current' : 'upcoming' },
    { label: 'Payment', state: step === 3 ? 'current' : 'upcoming' },
  ];

  const goConfirmation = (orderId: string) => {
    writeSnapshot(null);
    resetOrder();
    void qc.invalidateQueries({ queryKey: qk.cart });
    router.push(`/checkout/confirmation/${orderId}`);
  };

  const mockConfirm = useMutation({
    mutationFn: (orderId: string) => checkoutApi.mockConfirm(orderId),
    onSuccess: (_r, orderId) => goConfirmation(orderId),
    onError: (e) => setPlaceError(errorMessage(e, "We couldn't process your payment. You haven't been charged. Please try again.")),
  });

  const placeOrder = async () => {
    if (placing) return;
    setPlaceError(null);
    let checkoutBody = body;
    if (useNew) {
      const ok = await form.trigger(undefined, { shouldFocus: true });
      if (!ok) return;
      checkoutBody = { address: cleanAddress(form.getValues()), couponCode: coupon };
    }
    if (!checkoutBody) {
      setPlaceError('Choose a shipping address.');
      return;
    }
    setPlacing(true);
    try {
      if (useNew && saveAddress) {
        try {
          const created = await addressApi.create({ ...cleanAddress(form.getValues()), isDefault: saved.length === 0 });
          void qc.invalidateQueries({ queryKey: qk.addresses });
          if (created?.id) checkoutBody = { addressId: created.id, couponCode: coupon };
        } catch {
          /* saving is optional — continue with the inline address */
        }
      }
      const store = useCheckoutStore.getState();
      const key = store.idempotencyKey ?? uuid();
      store.setKey(key);
      const res = await checkoutApi.create(checkoutBody, key);
      if (quote && res.totalCents !== undefined && res.totalCents !== quote.totalCents)
        setPriceChanged(`Prices updated since you started checkout. New total: ${formatPrice(res.totalCents)}.`);
      if (liveCart) {
        setSnapshot(liveCart);
        writeSnapshot(liveCart);
      }
      setOrder({ ...res, totalCents: res.totalCents ?? quote?.totalCents, signature });
      // Mock payment mode (no Stripe key on the API): confirm immediately; the panel stays as a retry fallback.
      if (res.mockPayment || (!res.clientSecret && !process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY)) mockConfirm.mutate(res.orderId);
      void qc.invalidateQueries({ queryKey: qk.cart });
      store.setKey(null);
    } catch (e) {
      const msg = isApiError(e) && e.status === 409 ? `${e.message} Review your cart and try again.` : errorMessage(e);
      setPlaceError(msg);
      void qc.invalidateQueries({ queryKey: qk.cart });
      setTimeout(() => errorRef.current?.focus(), 0);
    } finally {
      setPlacing(false);
    }
  };

  if (status === 'idle' || status === 'loading')
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Spinner className="size-8 text-primary" label="Loading checkout…" />
      </div>
    );
  if (!authed) return <GuestGate redirect />;
  if (!cartLoading && !order && !cart?.items.length)
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Your cart is empty"
        description="Fresh harvests are waiting. Start with our growers' favorites."
        action={
          <Button asChild>
            <Link href="/shop">Shop bestsellers</Link>
          </Button>
        }
      />
    );

  const totals = quote ?? {
    subtotalCents: cart?.subtotalCents ?? 0,
    shippingCents: 0,
    discountCents: 0,
    taxCents: 0,
    totalCents: cart?.subtotalCents ?? 0,
    vendorBreakdown: [],
  };
  const groups = groupByVendor(cart?.items ?? []);
  const stripeReady = !!order?.clientSecret && !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY && !order.mockPayment;

  const summary = (
    <div className="space-y-4">
      <ul className="divide-y divide-line">
        {(cart?.items ?? []).map((l) => (
          <li key={l.id} className="flex items-center gap-3 py-3">
            <span className="relative size-14 shrink-0 overflow-hidden rounded-md bg-surface-sunken">
              <SmartImage src={l.product.imageUrl} alt="" fill sizes="56px" className="object-cover" />
              <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-pill bg-fg text-2xs font-bold text-fg-inverse">{l.quantity}</span>
            </span>
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium text-fg">{l.product.title}</span>
              <span className="block text-fg-muted">{l.variant.name}</span>
            </span>
            <span className="text-sm tabular-nums">{formatPrice(l.lineTotalCents)}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between">
          <dt className="text-fg-muted">Subtotal</dt>
          <dd className="tabular-nums">{formatPrice(totals.subtotalCents)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-fg-muted">Shipping</dt>
          <dd className="tabular-nums">{quote ? formatPrice(totals.shippingCents) : 'Calculated next'}</dd>
        </div>
        {totals.discountCents ? (
          <div className="flex justify-between text-success-text">
            <dt>Discount{coupon ? ` (${coupon})` : ''}</dt>
            <dd className="tabular-nums">−{formatPrice(totals.discountCents)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between">
          <dt className="text-fg-muted">Tax</dt>
          <dd className="tabular-nums">{quote ? formatPrice(totals.taxCents) : '—'}</dd>
        </div>
        <div className="flex justify-between border-t border-line pt-3 text-base font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatPrice(order?.totalCents ?? totals.totalCents)}</dd>
        </div>
      </dl>
      <p className="text-xs text-fg-muted">Items ship separately from each grower.</p>
    </div>
  );

  return (
    <div>
      <Stepper steps={steps} label="Checkout progress" className="mb-8" />
      {/* Mobile: collapsible summary bar */}
      <div className="mb-6 rounded-lg border border-line bg-surface lg:hidden">
        <button type="button" aria-expanded={summaryOpen} onClick={() => setSummaryOpen((o) => !o)} className="flex h-12 w-full items-center justify-between px-4 text-sm font-medium">
          <span className="flex items-center gap-1">
            {summaryOpen ? 'Hide' : 'Show'} order summary <ChevronDown className={cn('size-4 transition-transform', summaryOpen && 'rotate-180')} aria-hidden="true" />
          </span>
          <span className="tabular-nums">{formatPrice(order?.totalCents ?? totals.totalCents)}</span>
        </button>
        {summaryOpen ? <div className="border-t border-line px-4 pb-4">{summary}</div> : null}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-7">
          {/* 1 — Address */}
          <section id="address" aria-labelledby="addr-h" className="scroll-mt-24">
            <h2 id="addr-h" className="text-display-sm font-medium">
              Where should we send it?
            </h2>
            <fieldset disabled={!!order} className="mt-4 space-y-3">
              <legend className="sr-only">Shipping address</legend>
              {addresses.isLoading ? (
                <Skeleton className="h-20 w-full rounded-lg" />
              ) : saved.length ? (
                <div className="space-y-3">
                  {saved.map((a: Address) => (
                    <RadioCard
                      key={a.id}
                      name="ship-address"
                      checked={choice === a.id}
                      onChange={() => setChoice(a.id)}
                      label={`${a.label || a.name || 'Address'}${a.isDefault ? ' · Default' : ''}`}
                      description={[a.line1, a.line2, `${a.city}${a.state ? ` ${a.state}` : ''} ${a.postalCode}`, a.country].filter(Boolean).join(', ')}
                    />
                  ))}
                  <RadioCard name="ship-address" checked={useNew} onChange={() => setChoice(NEW)} label="+ Add a new address" />
                </div>
              ) : null}
              {useNew || (!addresses.isLoading && !saved.length) ? (
                <div className="rounded-lg border border-line bg-surface p-4 md:p-6">
                  <AddressFields register={form.register} errors={form.formState.errors} idPrefix="ship" />
                  <Checkbox className="mt-4" label="Save to my addresses" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                </div>
              ) : null}
            </fieldset>
          </section>

          {/* 2 — Shipping & review */}
          <section id="review" aria-labelledby="review-h" className="scroll-mt-24">
            <h2 id="review-h" className="text-display-sm font-medium">
              Shipping &amp; review
            </h2>
            {quoteError ? (
              <Alert variant="danger" className="mt-4" live>
                {quoteError}
              </Alert>
            ) : null}
            <div className="mt-4 space-y-4" aria-busy={quoteMut.isPending || undefined}>
              {cartLoading ? (
                <CartLineSkeleton />
              ) : (
                groups.map((g, i) => {
                  const vb = quote?.vendorBreakdown.find((b) => (b.vendorId ?? b.vendor?.id) === g.vendor.id);
                  return (
                    <div key={g.vendor.id} className="rounded-lg border border-line bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <p className="font-semibold">
                          Package {i + 1} of {groups.length} · {g.vendor.name}
                        </p>
                        <p className="text-fg-muted">
                          {vb ? `Shipping ${formatPrice(vb.shippingCents)}` : quoteMut.isPending ? 'Calculating…' : 'Shipping calculated after address'}
                        </p>
                      </div>
                      <ul className="mt-2 space-y-1 text-sm text-fg-muted">
                        {g.items.map((l) => (
                          <li key={l.id} className="flex justify-between gap-3">
                            <span>
                              {l.product.title} · {l.variant.name} ×{l.quantity}
                              {l.available === false ? <span className="block text-danger-text">Only {l.variant.stock} left — quantity will be updated.</span> : null}
                            </span>
                            <span className="tabular-nums text-fg">{formatPrice(l.lineTotalCents)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              )}
              <form
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  const code = couponInput.trim().toUpperCase();
                  if (!code) return;
                  setCouponError(null);
                  setCoupon(code);
                }}
                className="flex items-start gap-2"
              >
                <div className="flex-1">
                  <label htmlFor="coupon" className="text-sm font-medium">
                    Coupon code
                  </label>
                  <input
                    id="coupon"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    disabled={!!order}
                    aria-invalid={couponError ? true : undefined}
                    aria-describedby={couponError ? 'coupon-err' : undefined}
                    className="mt-1.5 h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
                  />
                  {couponError ? (
                    <p id="coupon-err" className="mt-1 text-xs text-danger-text">
                      {couponError}
                    </p>
                  ) : coupon && quote?.discountCents ? (
                    <p className="mt-1 flex items-center gap-2 text-xs text-success-text">
                      ✓ {coupon} applied −{formatPrice(quote.discountCents)}
                      <button
                        type="button"
                        className="underline"
                        onClick={() => {
                          setCoupon(undefined);
                          setCouponInput('');
                        }}
                      >
                        Remove
                      </button>
                    </p>
                  ) : null}
                </div>
                <Button type="submit" variant="secondary" className="mt-7" disabled={!!order} loading={quoteMut.isPending && !!coupon}>
                  Apply
                </Button>
              </form>
            </div>
          </section>

          {/* 3 — Payment */}
          <section id="payment" aria-labelledby="pay-h" className="scroll-mt-24">
            <h2 id="pay-h" className="text-display-sm font-medium">
              Payment
            </h2>
            <div className="mt-4 space-y-4">
              {priceChanged ? <Alert variant="warning">{priceChanged}</Alert> : null}
              <div ref={errorRef} tabIndex={-1} className="focus:outline-none">
                {placeError ? (
                  <Alert variant="danger" live>
                    {placeError}
                  </Alert>
                ) : null}
              </div>
              {!order ? (
                <>
                  <p className="text-sm text-fg-muted">By placing your order you agree to the Terms &amp; Privacy Policy.</p>
                  <Button size="lg" block onClick={placeOrder} loading={placing} disabled={!hydrated}>
                    Place order · {formatPrice(totals.totalCents)}
                  </Button>
                </>
              ) : stripeReady ? (
                <Card>
                  <StripePayment clientSecret={order.clientSecret!} orderId={order.orderId} totalCents={order.totalCents} onPaid={() => goConfirmation(order.orderId)} />
                </Card>
              ) : order.mockPayment || !order.clientSecret ? (
                <Card className="border-warning/40">
                  <p className="flex items-center gap-2 font-semibold">
                    <TestTube2 className="size-5 text-warning-text" aria-hidden="true" /> Test payment mode
                  </p>
                  <p className="mt-1 text-sm text-fg-muted">
                    Order #{order.orderNumber} is reserved. Payments are simulated in this environment — no card is charged.
                  </p>
                  <Button size="lg" block className="mt-4" loading={mockConfirm.isPending} onClick={() => mockConfirm.mutate(order.orderId)}>
                    Confirm test payment · {formatPrice(order.totalCents ?? totals.totalCents)}
                  </Button>
                </Card>
              ) : (
                <Alert variant="danger">Card payments aren&apos;t configured for this site yet. Please contact support.</Alert>
              )}
              {order ? (
                <button
                  type="button"
                  onClick={() => {
                    resetOrder();
                    setPriceChanged(null);
                  }}
                  className="text-sm text-link underline underline-offset-4"
                >
                  Change address or coupon
                </button>
              ) : null}
              <p className="flex items-center justify-center gap-1 text-xs text-fg-muted">
                <Lock className="size-3" aria-hidden="true" /> Payments are encrypted and processed by Stripe.
              </p>
            </div>
          </section>
          {quoteMut.isPending ? <span className="sr-only" role="status">Updating totals…</span> : null}
          {mockConfirm.isPending ? <span className="sr-only">Processing payment…</span> : null}
        </div>
        <aside aria-labelledby="sum-h" className="hidden lg:col-span-5 lg:block">
          <div className="sticky top-6 rounded-lg border border-line bg-surface p-6">
            <h2 id="sum-h" className="font-sans text-lg font-semibold">
              Order summary
            </h2>
            <div className="mt-2">{summary}</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
