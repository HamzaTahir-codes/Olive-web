// Realistic shopper: home -> category listing -> search -> product detail ->
// add to cart as a guest (x-cart-session header).
//
//   k6 run -e BASE_URL=https://staging.example.com tests/load/browse.js
//
// Env: VUS (200), RAMP (2m), HOLD (10m)
import { BASE_OPTIONS, SLO_THRESHOLDS, cloudOptions } from './lib/config.js';
import { catalogSnapshot } from './lib/catalog.js';
import { browseFlow } from './lib/flows.js';

const VUS = parseInt(__ENV.PEAK_VUS || __ENV.VUS || '200', 10);

export const options = Object.assign({}, BASE_OPTIONS, cloudOptions('browse'), {
  scenarios: {
    browse: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP || '2m', target: VUS },
        { duration: __ENV.HOLD || '10m', target: VUS },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: Object.assign({}, SLO_THRESHOLDS, {
    'http_req_duration{name:GET /products/:slug}': ['p(95)<400'],
    'http_req_duration{name:GET /products?category}': ['p(95)<400'],
    'http_req_duration{name:POST /cart/items}': ['p(95)<500'],
  }),
});

export function setup() {
  return catalogSnapshot(48);
}

export default function (data) {
  browseFlow(data);
}
