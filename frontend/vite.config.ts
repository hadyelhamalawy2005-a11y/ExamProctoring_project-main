/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Two ways to reach the API, chosen by .env:
// - VITE_API_BASE_URL set and VITE_DEV_PROXY_TARGET empty (staging): the browser calls the API directly. CORS on the
//   server allows http://localhost:5173 only, so the dev server must run on that exact port.
// - VITE_DEV_PROXY_TARGET set (local backend): the dev server forwards /api, so the browser only talks to its own origin.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const proxyTarget = env.VITE_DEV_PROXY_TARGET;

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: proxyTarget
        ? {
            '/api': {
              target: proxyTarget,
              changeOrigin: true,
              // The ASP.NET Core development certificate is trusted by Windows, not by Node.js, so the local proxy
              // skips the check by default; the browser still uses the dev server over its own origin.
              secure: env.VITE_DEV_PROXY_VERIFY_TLS === 'true',
            },
          }
        : undefined,
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      // jsdom pages with many fields are slow on a busy machine; generous limits avoid false failures, not real ones.
      testTimeout: 20000,
      restoreMocks: true,
      unstubGlobals: true,
    },
  };
});
