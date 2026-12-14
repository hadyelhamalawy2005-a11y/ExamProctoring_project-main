import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { tokenStore } from '../auth/tokenStore';

// The tests mock fetch with paths like "/api/exams", so the API base URL must be empty here whatever .env says for
// development (staging calls https://examora-api.runasp.net directly). This runs before any test module is imported,
// which is when src/api/client.ts reads the variable.
import.meta.env.VITE_API_BASE_URL = '';

// findBy*/waitFor wait up to 4 s (the default is 1 s), enough for a busy machine.
configure({ asyncUtilTimeout: 4000 });

afterEach(() => {
  cleanup();
  tokenStore.clear();
  tokenStore.dismissEndReason();
  window.sessionStorage.clear();
  window.localStorage.clear();
  document.documentElement.removeAttribute('lang');
  document.documentElement.removeAttribute('dir');
});
