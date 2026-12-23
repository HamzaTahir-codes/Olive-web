import { expect, test } from '@playwright/test';
import { accounts, uniqueId } from '../support/accounts';
import { apiRegister, applyAsVendor, getVendorMe } from '../support/api';
import { gotoLoginAndSignIn } from '../support/ui';

test.describe('Admin', () => {
  test('admin approves a pending vendor', async ({ page, request }) => {
    // Arrange: a brand-new applicant with a PENDING store (via the API)
    const id = uniqueId();
    const applicant = { email: `e2e.vendor.${id}@olivia.test`, password: 'E2eVendor123!', name: `E2E Applicant ${id}` };
    const storeName = `E2E Grove ${id}`;
    const applicantToken = await apiRegister(request, applicant);
    const applied = await applyAsVendor(request, applicantToken, {
      name: storeName,
      description: 'Family olive grove created by the e2e suite.',
      supportEmail: applicant.email,
      country: 'GR',
    });
    // /vendor/apply upgrades the role to VENDOR and returns a fresh access token carrying it.
    const vendorToken: string = (applied as { accessToken?: string }).accessToken ?? applicantToken;
    expect((await getVendorMe(request, vendorToken)).status).toBe('PENDING');

    // Act: admin approves through the admin UI
    await gotoLoginAndSignIn(page, accounts.admin);
    await page.goto('/admin');
    await page.getByRole('link', { name: /^vendors$/i }).first().click();
    await expect(page).toHaveURL(/\/admin\/vendors/);

    // Narrow to pending applications if a filter is offered
    const pendingTab = page.getByRole('tab', { name: /pending/i }).or(page.getByRole('link', { name: /^pending/i }));
    if (await pendingTab.count()) await pendingTab.first().click();
    const statusFilter = page.getByLabel(/^status/i);
    if (await statusFilter.count()) await statusFilter.first().selectOption({ label: 'Pending' }).catch(() => undefined);

    const row = page
      .getByRole('row', { name: new RegExp(storeName) })
      .or(page.getByRole('listitem').filter({ hasText: storeName }))
      .or(page.getByRole('article').filter({ hasText: storeName }))
      .first();
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: /^approve/i }).click();

    // Optional confirmation dialog
    const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'));
    if (await dialog.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await dialog.getByRole('button', { name: /^(approve|confirm|yes)/i }).click();
    }

    // Assert: UI feedback, then the vendor is APPROVED server-side and public
    await expect(
      page
        .getByRole('status')
        .or(page.getByRole('alert'))
        .filter({ hasText: /approved/i })
        .first()
        .or(row.getByText(/approved/i)),
    ).toBeVisible();

    await expect.poll(async () => (await getVendorMe(request, vendorToken)).status, { timeout: 15_000 }).toBe('APPROVED');

    const vendor = await getVendorMe(request, vendorToken);
    const publicRes = await request.get(`/api/v1/vendors/${vendor.slug}`);
    expect(publicRes.status(), 'approved vendor is publicly visible').toBe(200);
  });
});
