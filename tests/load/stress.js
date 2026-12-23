// Stress test: ramps to 10,000 concurrent VUs (95% browsing, 5% checking out).
//
// A single k6 instance tops out around 3-6k VUs for this script depending on
// hardware - for the full 10k use Grafana Cloud k6 or distributed k6
// (see README.md "Running 10,000 VUs").
//
//   k6 run -e BASE_URL=https://staging.example.com tests/load/stress.js
//   k6 cloud run -e BASE_URL=... tests/load/stress.js
//
// Env: PEAK_VUS (10000), CHECKOUT_RATIO (0.05), HOLD (10m),
//      INSTANCE_COUNT / INSTANCE_INDEX for manual distribution (splits VUs).
import { BASE_OPTIONS, SLO_THRESHOLDS, cloudOptions } from './lib/config.js';
import { catalogSnapshot } from './lib/catalog.js';
import { browseFlow, checkoutFlow } from './lib/flows.js';

const INSTANCES = parseInt(__ENV.INSTANCE_COUNT || '1', 10);
const PEAK = Math.ceil(parseInt(__ENV.PEAK_VUS || '10000', 10) / INSTANCES);
const CHECKOUT_RATIO = parseFloat(__ENV.CHECKOUT_RATIO || '0.05');
const HOLD = __ENV.HOLD || '10m';

function stages(peak) {
  return [
    { duration: '2m', target: Math.ceil(peak * 0.1) }, // warm caches / HPA baseline
    { duration: '5m', target: Math.ceil(peak * 0.5) },
    { duration: '5m', target: peak }, // HPA must keep up here
    { duration: HOLD, target: peak },
    { duration: '3m', target: 0 },
  ];
}

const checkoutPeak = Math.max(1, Math.round(PEAK * CHECKOUT_RATIO));
const browsePeak = Math.max(1, PEAK - checkoutPeak);

export const options = Object.assign({}, BASE_OPTIONS, cloudOptions('stress 10k'), {
  setupTimeout: '2m',
  scenarios: {
    browse: { executor: 'ramping-vus', exec: 'browse', startVUs: 0, stages: stages(browsePeak), gracefulRampDown: '30s' },
    checkout: { executor: 'ramping-vus', exec: 'checkout', startVUs: 0, stages: stages(checkoutPeak), gracefulRampDown: '60s' },
  },
  thresholds: Object.assign({}, SLO_THRESHOLDS, {
    // Abort early if the system is clearly failing (saves cost on 10k runs).
    http_req_failed: [{ threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '2m' }],
    'http_req_duration{scenario:browse}': ['p(95)<500', 'p(99)<1500'],
    'http_req_duration{scenario:checkout}': ['p(95)<1000', 'p(99)<2500'],
    'http_req_failed{scenario:checkout}': ['rate<0.02'],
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
