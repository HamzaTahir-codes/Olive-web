// Soak test: sustained moderate load for hours to surface memory leaks,
// connection-pool exhaustion (PgBouncer), Redis growth, log/disk pressure.
//
//   k6 run -e BASE_URL=https://staging.example.com -e SOAK_DURATION=4h tests/load/soak.js
//
// Env: PEAK_VUS (1500), SOAK_DURATION / HOLD (2h), CHECKOUT_RATIO (0.05)
import { BASE_OPTIONS, SLO_THRESHOLDS, cloudOptions } from './lib/config.js';
import { catalogSnapshot } from './lib/catalog.js';
import { browseFlow, checkoutFlow } from './lib/flows.js';

const INSTANCES = parseInt(__ENV.INSTANCE_COUNT || '1', 10);
const VUS = Math.ceil(parseInt(__ENV.PEAK_VUS || '1500', 10) / INSTANCES);
const RATIO = parseFloat(__ENV.CHECKOUT_RATIO || '0.05');
const DURATION = __ENV.SOAK_DURATION || __ENV.HOLD || '2h';

function stages(target) {
  return [
    { duration: '5m', target },
    { duration: DURATION, target },
    { duration: '5m', target: 0 },
  ];
}

export const options = Object.assign({}, BASE_OPTIONS, cloudOptions('soak'), {
  scenarios: {
    browse: { executor: 'ramping-vus', exec: 'browse', stages: stages(Math.max(1, Math.round(VUS * (1 - RATIO)))) },
    checkout: { executor: 'ramping-vus', exec: 'checkout', stages: stages(Math.max(1, Math.round(VUS * RATIO))) },
  },
  thresholds: Object.assign({}, SLO_THRESHOLDS, {
    checkout_success: ['rate>0.97'],
  }),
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
