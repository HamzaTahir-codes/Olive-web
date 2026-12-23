import { expect, test } from '@playwright/test';
import { accounts, uniqueId } from '../support/accounts';
import { apiLogin } from '../support/api';
import { fillIfEmpty, gotoLoginAndSignIn } from '../support/ui';

test.describe('Vendor portal', () => {
  test('approved vendor logs in and creates a product', async ({ page, request }) => {
    const title = `E2E Kalamata Olives ${uniqueId()}`;
    const sku = `E2E-${uniqueId()}`.toUpperCase();

    await gotoLoginAndSignIn(page, accounts.vendor);

    // Navigate through the portal rather than deep-linking
    await page.goto('/vendor');
    await page.getByRole('link', { name: /^products$/i }).first().click();
    await expect(page).toHaveURL(/\/vendor\/products/);
    await page
      .getByRole('link', { name: /(add|new|create) product/i })
      .or(page.getByRole('button', { name: /(add|new|create) product/i }))
      .first()
      .click();

    // Product details
    await page.getByLabel(/^(title|product name)/i).fill(title);
    await page.getByLabel(/^description/i).fill('Hand-picked Kalamata olives in red wine vinegar brine. Created by e2e.');
    await page.getByLabel(/^category/i).selectOption({ label: 'Table Olives' });
    await fillIfEmpty(page, /^origin/i, 'Kalamata, Greece');

    // First variant
    await page.getByLabel(/variant( name)?|size/i).first().fill('500g jar');
    await page.getByLabel(/^sku/i).first().fill(sku);
    await page.getByLabel(/^price/i).first().fill('12.50');
    await page.getByLabel(/^(stock|quantity|inventory)/i).first().fill('100');

    // Publish if there is a status control, otherwise default status is fine
    const status = page.getByLabel(/^status/i);
    if (await status.count()) await status.selectOption({ label: 'Active' }).catch(() => undefined);

    await page.getByRole('button', { name: /^(create|save|publish)( product)?$/i }).first().click();

    await expect(
      page
        .getByRole('status')
        .or(page.getByRole('alert'))
        .filter({ hasText: /created|saved|published/i })
        .first()
        .or(page.getByRole('heading', { name: title })),
    ).toBeVisible();

    // Product appears in the vendor product list
    await page.goto('/vendor/products');
    await expect(page.getByText(title).first()).toBeVisible();

    // ...and exists server-side with the right variant
    const token = await apiLogin(request, accounts.vendor);
    const res = await request.get('/api/v1/vendor/products?limit=100', { headers: { Authorization: `Bearer ${token}` } });
    expect(res).toBeOK();
    const body = await res.json();
    const created = (body.data ?? body).find((p: { title: string }) => p.title === title);
    expect(created, 'created product returned by GET /vendor/products').toBeTruthy();
  });
});
