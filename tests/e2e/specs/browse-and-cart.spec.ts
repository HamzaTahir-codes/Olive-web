import { expect, test } from '@playwright/test';
import { findPurchasableProduct } from '../support/api';
import { openCart } from '../support/ui';

test.describe('Storefront browsing (guest)', () => {
  test('home -> category listing -> product detail', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Seeded category (docs/API_CONTRACT.md)
    await page.getByRole('link', { name: /table olives/i }).first().click();
    await expect(page.getByRole('heading', { name: /table olives/i }).first()).toBeVisible();

    // Open the first product from the listing
    const productLinks = page.getByRole('main').getByRole('link').filter({ has: page.getByRole('heading') });
    await expect(productLinks.first()).toBeVisible();
    await productLinks.first().click();
    await expect(page).toHaveURL(/\/products\//);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('button', { name: /add to cart/i })).toBeVisible();
  });

  test('search finds olive products', async ({ page }) => {
    await page.goto('/');
    const search = page
      .getByRole('searchbox')
      .or(page.getByRole('combobox', { name: /search/i }))
      .or(page.getByLabel(/search/i))
      .first();
    await search.fill('olive');
    await search.press('Enter');
    await expect(page).toHaveURL(/[?&]q=olive|\/search/i);
    await expect(page.getByRole('main').getByRole('link', { name: /olive/i }).first()).toBeVisible();
  });

  test('add a product to the cart as a guest', async ({ page, request }) => {
    const product = await findPurchasableProduct(request);

    await page.goto(`/products/${product.slug}`);
    await expect(page.getByRole('heading', { level: 1, name: product.title })).toBeVisible();

    // Select the variant if the page offers a choice (radio group or select)
    const variantRadio = page.getByRole('radio', { name: new RegExp(product.variantName, 'i') });
    if (await variantRadio.count()) await variantRadio.first().check();

    await page.getByRole('button', { name: /add to cart/i }).click();

    // Feedback: a status/alert region or updated cart count in the header
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: /added|cart/i })
        .or(page.getByRole('banner').getByRole('link', { name: /cart.*[1-9]/i }))
        .or(page.getByRole('banner').getByRole('button', { name: /cart.*[1-9]/i }))
        .first(),
    ).toBeVisible();

    await openCart(page);
    await expect(page.getByText(product.title).first()).toBeVisible();

    // Guest cart survives a reload (x-cart-session persisted client-side)
    await page.reload();
    await expect(page.getByText(product.title).first()).toBeVisible();
  });
});
