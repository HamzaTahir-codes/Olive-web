// Spike test: sudden surge (e.g. a flash sale / newsletter blast) from a low
// baseline to PEAK_VUS in 30s, hold, drop, and verify recovery.
//
//   k6 run -e BASE_URL=https://staging.example.com tests/load/spike.js
//
// Env: BASELINE_VUS (100), PEAK_VUS (5000), HOLD (2m), CHECKOUT_RATIO (0.05)
import { BASE_OPTIONS, cloudOptions } from './lib/config.js';
import { catalogSnapshot } from './lib/catalog.js';
import { browseFlow, checkoutFlow } from './lib/flows.js';

const INSTANCES = parseInt(__ENV.INSTANCE_COUNT || '1', 10);
const BASE = Math.ceil(parseInt(__ENV.BASELINE_VUS || '100', 10) / INSTANCES);
const PEAK = Math.ceil(parseInt(__ENV.PEAK_VUS || '5000', 10) / INSTANCES);
const RATIO = parseFloat(__ENV.CHECKOUT_RATIO || '0.05');

function stages(base, peak) {
  return [
    { duration: '1m', target: base },
    { duration: '30s', target: peak }, // spike
    { duration: __ENV.HOLD || '2m', target: peak },
    { duration: '30s', target: base }, // drop
    { duration: '3m', target: base }, // recovery window
    { duration: '30s', target: 0 },
  ];
}

export const options = Object.assign({}, BASE_OPTIONS, cloudOptions('spike'), {
  scenarios: {
    browse: {
      executor: 'ramping-vus',
      exec: 'browse',
      stages: stages(Math.ceil(BASE * (1 - RATIO)), Math.ceil(PEAK * (1 - RATIO))),
      gracefulRampDown: '30s',
    },
    checkout: {
      executor: 'ramping-vus',
      exec: 'checkout',
      stages: stages(Math.max(1, Math.round(BASE * RATIO)), Math.max(1, Math.round(PEAK * RATIO))),
      gracefulRampDown: '60s',
    },
  },
  // During a spike we accept degraded latency but not errors; autoscaling
  // (HPA + cache) should absorb the surge.
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<1500', 'p(99)<3000'],
    checks: ['rate>0.97'],
  },
});

export function setup() {
  return catalogSnapshot(96);
}

export function browse(data) {
  browseFlow(data);
}

export function checkout(data) {
  checkoutFlow(data);
}
