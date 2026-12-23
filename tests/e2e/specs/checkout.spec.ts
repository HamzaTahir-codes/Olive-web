import { expect, test } from '@playwright/test';
import { accounts, uniqueId, type Account } from '../support/accounts';
import { apiLogin, apiRegister, findPurchasableProduct } from '../support/api';
import { fillIfEmpty, loginViaUI, openCart, startCheckout } from '../support/ui';

/**
 * Guest adds to cart -> proceeds to checkout -> is asked to sign in -> guest cart
 * is merged -> places the order with Stripe in MOCK mode -> sees confirmation.
 *
 * The seeded customer has a single server-side cart, so only the "chromium"
 * project uses it; other browser projects register a fresh customer to keep
 * parallel runs independent.
 */
test.describe('Checkout', () => {
  test('guest to login checkout with mock payment', async ({ page, request }, testInfo) => {
    let customer: Account = accounts.customer;
    if (testInfo.project.name !== 'chromium') {
      customer = { email: `e2e.${uniqueId()}@olivia.test`, password: 'E2eCustomer123!' };
      await apiRegister(request, { ...customer, name: 'E2E Customer' });
    }

    // Start from an empty server-side cart for this customer
    const token = await apiLogin(request, customer);
    const cartRes = await request.get('/api/v1/cart', { headers: { Authorization: `Bearer ${token}` } });
    const cart = await cartRes.json();
    for (const item of (cart.data ?? cart).items ?? []) {
      await request.delete(`/api/v1/cart/items/${item.id}`, { headers: { Authorization: `Bearer ${token}` } });
    }

    const product = await findPurchasableProduct(request);

    // 1. Guest adds to cart
    await page.goto(`/products/${product.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: product.title })).toBeVisible();
    await page.getByRole('button', { name: /add to cart/i }).click();
    await openCart(page);
    await expect(page.getByText(product.title).first()).toBeVisible();

    // 2. Checkout requires authentication
    await startCheckout(page);
    const signInLink = page.getByRole('link', { name: /^(sign in|log in)/i });
    if (!/\/(login|sign-?in)/.test(page.url()) && (await signInLink.count())) {
      await signInLink.first().click();
    }
    await expect(page).toHaveURL(/\/(login|sign-?in)/);
    await loginViaUI(page, customer);

    // 3. After login the guest cart is merged; get to the checkout page
    if (!/\/checkout/.test(page.url())) {
      await openCart(page);
      await expect(page.getByText(product.title).first()).toBeVisible();
      await startCheckout(page);
    }
    await expect(page).toHaveURL(/\/checkout/);
    await expect(page.getByText(product.title).first()).toBeVisible();

    // 4. Shipping address (may be pre-filled from a saved default address)
    await fillIfEmpty(page, /full name|recipient/i, 'E2E Customer');
    await fillIfEmpty(page, /address line 1|street address|^address$/i, '1 Olive Grove Way');
    await fillIfEmpty(page, /^city/i, 'Austin');
    await fillIfEmpty(page, /state|province|region/i, 'TX');
    await fillIfEmpty(page, /postal code|zip/i, '78701');
    await fillIfEmpty(page, /^country/i, 'US');
    await fillIfEmpty(page, /phone/i, '+15125550100');

    // Order summary shows a total
    await expect(page.getByText(/total/i).first()).toBeVisible();

    // 5. Place order (mock payment mode - no card form)
    await page.getByRole('button', { name: /place order|pay now|^pay\b|complete (order|purchase)/i }).click();

    // Some UIs show an explicit "mock payment" confirmation step
    const mockConfirm = page.getByRole('button', { name: /confirm (mock |test )?payment|simulate payment/i });
    if (await mockConfirm.isVisible({ timeout: 5_000 }).catch(() => false)) await mockConfirm.click();

    // 6. Confirmation
    await expect(page.getByRole('heading', { name: /thank you|order (confirmed|placed|received)/i })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/order\s*(#|number|no\.?)/i).first()).toBeVisible();

    // 7. Order is recorded server-side
    await expect
      .poll(
        async () => {
          const res = await request.get('/api/v1/orders', { headers: { Authorization: `Bearer ${token}` } });
          const body = await res.json();
          const orders = body.data ?? body;
          return orders.some((o: { status: string }) => ['PAID', 'PENDING_PAYMENT'].includes(o.status));
        },
        { timeout: 15_000 },
      )
      .toBe(true);
  });
});
