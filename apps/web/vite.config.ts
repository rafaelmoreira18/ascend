import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

const root = path.dirname(fileURLToPath(import.meta.url));
const api = { '/api': { target: 'http://localhost:3200', changeOrigin: false } };

// The manifest lives outside `src`, so these two literals are the only colors not read from tokens.css.
// They mirror `--bg` (dark) because the splash and the installed title bar are painted before any CSS loads.
const BRAND_BG = '#070a12';

// The path the app is served under: `/` behind CloudFront, `/ascend/` for the hosted demo on GitHub Pages.
// Everything that names an address of the app itself (manifest, offline fallback, router) derives from it.
const base = `/${(process.env.ASCEND_BASE ?? '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'Ascend',
        short_name: 'Ascend',
        description: 'Goals, habits, a life wheel and a morning ritual: run your life on purpose.',
        lang: 'en',
        start_url: `${base}today`,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: BRAND_BG,
        theme_color: BRAND_BG,
        categories: ['productivity', 'lifestyle', 'health'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Today', url: `${base}today` },
          { name: 'Habits', url: `${base}habits` },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        // The very first worker takes the page that installed it, so the first visit already reads through
        // the cache (src/app/pwa.ts asks the reads on screen again at that moment). `skipWaiting` stays
        // off: a newer worker still waits for the user to accept the update prompt, and claiming only
        // happens when a worker activates, so an update is never applied behind the user's back.
        clientsClaim: true,
        skipWaiting: false,
        runtimeCaching: [
          {
            // Reads stay usable offline: the network answers when it can, the last good copy otherwise.
            // The cache is per browser profile and is cleared on sign-out (see src/api/session.ts).
            urlPattern: ({ url, request }) => request.method === 'GET' && url.pathname.startsWith('/api/v1/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'ascend-api',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 60, maxAgeSeconds: 7 * 24 * 60 * 60 },
            },
          },
          {
            // Fonts are precached with the shell; this covers a font requested before the precache finished.
            urlPattern: ({ request }) => request.destination === 'font',
            handler: 'CacheFirst',
            options: {
              cacheName: 'ascend-fonts',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 12, maxAgeSeconds: 365 * 24 * 60 * 60 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: { '@': path.join(root, 'src') },
    // `@ascend/domain` exposes its TypeScript under the `source` condition: no build step between packages.
    conditions: ['source', 'module', 'browser', 'development|production'],
  },
  server: { port: 4400, strictPort: true, proxy: api },
  preview: { port: 4400, strictPort: true, proxy: api },
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 400 },
  test: {
    environment: 'jsdom',
    // Unit tests live next to the code; `e2e/` belongs to Playwright.
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,mjs}'],
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    restoreMocks: true,
  },
});
