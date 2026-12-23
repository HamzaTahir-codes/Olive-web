import { expect, type Page } from '@playwright/test';
import type { Account } from './accounts';

/**
 * UI helpers built only on accessible roles/labels so they survive markup and
 * styling changes. The web app must expose:
 *   - a login form with labelled "Email" and "Password" fields and a "Sign in"/"Log in" button
 *   - an "Add to cart" button on product pages
 *   - a cart link/button whose accessible name contains "Cart"
 */
export async function loginViaUI(page: Page, account: Account) {
  await page.getByLabel(/^email/i).fill(account.email);
  await page.getByLabel(/^password/i).fill(account.password);
  await page.getByRole('button', { name: /^(sign in|log in|login)$/i }).click();
  await expect(page).not.toHaveURL(/\/(login|sign-?in)(\?|$)/, { timeout: 15_000 });
}

export async function gotoLoginAndSignIn(page: Page, account: Account, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  await loginViaUI(page, account);
}

export async function openCart(page: Page) {
  // Header cart control (link or button), e.g. "Cart (2 items)"
  await page
    .getByRole('banner')
    .getByRole('link', { name: /cart/i })
    .or(page.getByRole('banner').getByRole('button', { name: /cart/i }))
    .first()
    .click();
  // Cart may be a page or a drawer/dialog; either way a "Checkout" action appears
  await expect(page.getByRole('link', { name: /checkout/i }).or(page.getByRole('button', { name: /checkout/i })).first()).toBeVisible();
}

/** Click a "Checkout" link or button wherever the cart renders it. */
export async function startCheckout(page: Page) {
  await page
    .getByRole('link', { name: /^(proceed to )?checkout$/i })
    .or(page.getByRole('button', { name: /^(proceed to )?checkout$/i }))
    .first()
    .click();
}

/** Fill a form field if it is present & empty (e.g. address may be pre-filled from a saved default). */
export async function fillIfEmpty(page: Page, label: RegExp, value: string) {
  const field = page.getByLabel(label).first();
  if ((await field.count()) === 0) return;
  if (!(await field.isVisible())) return;
  const tag = await field.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'select') {
    const current = await field.inputValue();
    if (!current) await field.selectOption({ value }).catch(() => field.selectOption({ label: value }));
    return;
  }
  if (!(await field.inputValue())) await field.fill(value);
}
