import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest runs without globals here, so Testing Library's automatic
// cleanup is not registered — unmount after every test so queries in
// the next test only see the current render.
afterEach(() => {
  cleanup();
});
