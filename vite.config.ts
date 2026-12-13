import { defineConfig, type Plugin } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8'));

/** Service worker for the web build: network-first HTML, cache-first hashed assets and songs. */
function serviceWorker(): Plugin {
  return {
    name: 'ib-sw',
    apply: 'build',
    writeBundle(opts, bundle) {
      const files = Object.keys(bundle).filter((f) => /\.(js|css|woff2)$/.test(f));
      const sw = `// IB Hero service worker v${pkg.version}
const V = 'ibhero-${pkg.version}';
const PRE = ${JSON.stringify(['play/', ...files])};
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(V).then((c) => c.addAll(PRE)).catch(() => undefined)); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k.startsWith('ibhero-')).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('/') || u.pathname.endsWith('version.json')) {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('play/'))));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok && r.status === 200) { const c = r.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); } return r; })));
});
`;
      writeFileSync(resolve(opts.dir!, 'sw.js'), sw);
      writeFileSync(resolve(opts.dir!, 'version.json'), JSON.stringify({ version: pkg.version }));
    },
  };
}

export default defineConfig(({ mode }) => {
  const define = { __APP_VERSION__: JSON.stringify(pkg.version) };
  if (mode === 'app') {
    // Electron + Capacitor: only the game, at the root of dist-app, relative paths
    return {
      root: resolve(__dirname, 'play'),
      base: './',
      publicDir: resolve(__dirname, 'public'),
      define,
      build: { outDir: resolve(__dirname, 'dist-app'), emptyOutDir: true, target: 'es2020', chunkSizeWarningLimit: 1500 },
      worker: { format: 'es' },
    };
  }
  return {
    base: '/ib-hero/',
    define,
    plugins: [serviceWorker()],
    server: { port: 4330 },
    preview: { port: 4330 },
    build: {
      outDir: 'dist', target: 'es2020', chunkSizeWarningLimit: 1500,
      rollupOptions: { input: { index: resolve(__dirname, 'index.html'), play: resolve(__dirname, 'play/index.html') } },
    },
    worker: { format: 'es' },
  };
});
