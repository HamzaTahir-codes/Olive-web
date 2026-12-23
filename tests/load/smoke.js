// Smoke test: a handful of VUs hit every critical endpoint. Runs after every
// deploy in CD (staging + production) and against the API in CI.
//
//   k6 run -e BASE_URL=http://localhost tests/load/smoke.js
//
// Env: SMOKE_VUS (2), SMOKE_DURATION (30s), SMOKE_READ_ONLY (false - skip cart/login writes),
//      SMOKE_WEB (true - also GET web pages through the LB).
import { BASE_OPTIONS, cloudOptions } from './lib/config.js';
import { catalogSnapshot } from './lib/catalog.js';
import { smokeFlow } from './lib/flows.js';

const READ_ONLY = (__ENV.SMOKE_READ_ONLY || 'false') === 'true';
const WEB = (__ENV.SMOKE_WEB || 'true') !== 'false';

export const options = Object.assign({}, BASE_OPTIONS, cloudOptions('smoke'), {
  scenarios: {
    smoke: {
      executor: 'constant-vus',
      vus: parseInt(__ENV.SMOKE_VUS || '2', 10),
      duration: __ENV.SMOKE_DURATION || '30s',
    },
  },
  thresholds: {
    // Smoke must be essentially error-free; latency is checked loosely (cold caches).
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    http_req_duration: ['p(95)<1000'],
    'http_req_duration{name:GET /health}': ['p(95)<300'],
  },
});

export function setup() {
  return catalogSnapshot(24);
}

export default function (data) {
  smokeFlow(data, { readOnly: READ_ONLY, web: WEB });
}
