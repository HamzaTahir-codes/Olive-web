// Checkout journey: login (seeded customer / per-VU users) -> cart -> quote ->
// checkout -> mock-confirm (Stripe mock mode) -> order detail.
//
//   k6 run -e BASE_URL=https://staging.example.com tests/load/checkout.js
//
// Env: VUS (50), HOLD (10m), CHECKOUT_USER_MODE (auto|seeded|register)
// NOTE: creates real orders and decrements stock - run against staging/load envs only.
import { BASE_OPTIONS, SLO_THRESHOLDS, cloudOptions } from './lib/config.js';
import { catalogSnapshot } from './lib/catalog.js';
import { checkoutFlow } from './lib/flows.js';

const VUS = parseInt(__ENV.PEAK_VUS || __ENV.VUS || '50', 10);

export const options = Object.assign({}, BASE_OPTIONS, cloudOptions('checkout'), {
  scenarios: {
    checkout: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP || '1m', target: VUS },
        { duration: __ENV.HOLD || '10m', target: VUS },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '60s',
    },
  },
  thresholds: Object.assign({}, SLO_THRESHOLDS, {
    // Writes are heavier (transactions, stock locking, bcrypt on login)
    'http_req_duration{name:POST /checkout}': ['p(95)<1500'],
    'http_req_duration{name:POST /checkout/quote}': ['p(95)<800'],
    'http_req_duration{name:POST /auth/login}': ['p(95)<800'],
    checkout_success: ['rate>0.95'],
  }),
});

export function setup() {
  const data = catalogSnapshot(48);
  if (!data.variants.length) throw new Error('No purchasable variants found in catalog');
  return data;
}

export default function (data) {
  checkoutFlow(data);
}
