import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  // Node ≥ 22 ships its own (flag-gated) Web Storage global that can shadow jsdom's; guard it.
  try {
    window.localStorage?.clear?.();
  } catch {
    /* storage unavailable */
  }
});
