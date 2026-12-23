import type { FullConfig } from '@playwright/test';

/** Wait until the API (through the LB) and the web app respond before running specs. */
export default async function globalSetup(config: FullConfig) {
  const baseURL = (config.projects[0]?.use?.baseURL ?? 'http://localhost').replace(/\/+$/, '');
  const targets = [`${baseURL}/api/v1/health`, `${baseURL}/`];
  const deadline = Date.now() + Number(process.env.E2E_WAIT_TIMEOUT_MS ?? 120_000);

  for (const url of targets) {
    let lastError = '';
    for (;;) {
      try {
        const res = await fetch(url, { redirect: 'manual' });
        if (res.status < 400) break;
        lastError = `HTTP ${res.status}`;
      } catch (err) {
        lastError = (err as Error).message;
      }
      if (Date.now() > deadline) throw new Error(`E2E target not ready: ${url} (${lastError})`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}
