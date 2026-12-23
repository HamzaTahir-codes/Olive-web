/** Seeded accounts - docs/API_CONTRACT.md "Seed data". */
export const accounts = {
  admin: {
    email: process.env.E2E_ADMIN_EMAIL ?? 'admin@olivia.test',
    password: process.env.E2E_ADMIN_PASSWORD ?? 'Admin123!',
  },
  vendor: {
    email: process.env.E2E_VENDOR_EMAIL ?? 'vendor@olivia.test',
    password: process.env.E2E_VENDOR_PASSWORD ?? 'Vendor123!',
    store: 'Kalamata Groves',
  },
  customer: {
    email: process.env.E2E_CUSTOMER_EMAIL ?? 'customer@olivia.test',
    password: process.env.E2E_CUSTOMER_PASSWORD ?? 'Customer123!',
  },
} as const;

export type Account = { email: string; password: string };

/** Unique suffix for test data so parallel/retried runs never collide. */
export function uniqueId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
