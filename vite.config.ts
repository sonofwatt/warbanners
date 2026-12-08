/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// The day of the commit being built (its own date, so the same commit always gives the same day). 'dev' outside CI.
function buildDate(): string {
  const sha = process.env.GITHUB_SHA;
  if (sha === undefined || !/^[0-9a-f]{7,40}$/i.test(sha)) return 'dev';
  try {
    return execFileSync('git', ['show', '-s', '--format=%cs', sha], { encoding: 'utf8' }).trim() || 'dev';
  } catch {
    return 'dev';
  }
}

// The older rules versions the site keeps a copy of under rules/<n>/ (src/app/archive.ts). The deploy builds each
// copy from the branch archive/rules.json names. A rules copy's own build sets VITE_ARCHIVE instead.
function archivedRules(): string {
  try {
    const list: unknown = JSON.parse(readFileSync(new URL('./archive/rules.json', import.meta.url), 'utf8'));
    return typeof list === 'object' && list !== null ? Object.keys(list).filter((k) => /^\d+$/.test(k)).join(',') : '';
  } catch {
    return '';
  }
}
process.env.VITE_ARCHIVED_RULES ??= archivedRules();

export default defineConfig({
  base: process.env.GITHUB_PAGES_BASE ?? '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: 'warbanners',
        name: 'Warbanners',
        short_name: 'Warbanners',
        description: 'A turn-based hex strategy game for two players: lead your army across the map and take the field.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        // Android draws its gesture bar in the installed app's colours, which a page cannot change while it runs (the
        // meta theme-color only colours the status bar). The sea, so the bar under a match continues the water.
        background_color: '#3E80AE',
        theme_color: '#3E80AE',
        icons: [
          { src: 'icon-180.png', sizes: '180x180', type: 'image/png' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,m4a}'],
        // The 3D terrain chunk (three.js) is not precached: a device that never turns the option on never downloads
        // it. Once fetched it is kept, so the option still works offline.
        globIgnores: ['**/terrain3d-*.js'],
        runtimeCaching: [{
          // Not a rules copy's chunk, which would push this game's out of the two kept.
          urlPattern: /^(?!.*\/rules\/\d+\/).*\/assets\/terrain3d-[^/]*\.js$/,
          handler: 'CacheFirst',
          // Each release names the chunk anew: keep the newest two, so old ones do not pile up.
          options: { cacheName: 'terrain3d', expiration: { maxEntries: 2 } },
        }],
        navigateFallback: 'index.html',
        // The rules copies under rules/<n>/ are their own pages: never answer them with this game's page.
        navigateFallbackDenylist: [/\/rules\/\d+\//],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  worker: { format: 'es' },
  define: {
    __BUILD__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)),
    __BUILD_DATE__: JSON.stringify(buildDate()),
  },
  // expect.poll waits up to 10 s: a CI runner is several times slower than a desk machine.
  test: { environment: 'node', include: ['src/**/*.test.{ts,tsx}'], expect: { poll: { timeout: 10_000 } } },
});
