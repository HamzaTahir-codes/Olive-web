/* Dev entry for the idempotent seed (the implementation lives in src/seed.ts so it ships in dist/). */
import { disconnectSeed, runSeed } from '../src/seed';

runSeed()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => disconnectSeed());
