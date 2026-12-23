/* eslint-disable */
// Production entrypoint for the standalone image.
//
// Pages using ISR are prerendered during `next build`, where the API is unreachable, so the
// baked-in HTML is an empty "catalog unavailable" state. Without this warm-up every replica
// would serve that empty page to its first visitors after each deploy. Here we boot the Next
// server, then revalidate the whole app and pre-render the hottest pages with live data.
'use strict';
const crypto = require('node:crypto');
const path = require('node:path');

if (!process.env.REVALIDATE_SECRET) process.env.REVALIDATE_SECRET = crypto.randomBytes(24).toString('hex');

const port = Number(process.env.PORT || 3000);
const base = `http://127.0.0.1:${port}`;
const warmPaths = (process.env.WARM_PATHS || '/,/shop,/growers')
  .split(',')
  .map((p) => p.trim())
  .filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function warmUp() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${base}/api/health`)).ok) break;
    } catch {}
    await sleep(500);
  }
  try {
    const res = await fetch(`${base}/api/revalidate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-revalidate-secret': process.env.REVALIDATE_SECRET },
      body: '{}',
    });
    if (!res.ok) throw new Error(`revalidate HTTP ${res.status}`);
    // First request triggers regeneration; the second confirms the fresh page is cached.
    for (let round = 0; round < 2; round++) {
      await Promise.all(warmPaths.map((p) => fetch(base + p).then((r) => r.arrayBuffer()).catch(() => undefined)));
      await sleep(1500);
    }
    console.log(`[warmup] revalidated and warmed: ${warmPaths.join(', ')}`);
  } catch (err) {
    console.warn('[warmup] skipped:', err && err.message ? err.message : err);
  }
}

require(path.join(__dirname, 'server.js'));
if (process.env.WARMUP !== '0') warmUp();
