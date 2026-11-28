/* SOBO TERMINAL app-shell cache. The sealed feed, accounts API and live data are never cached. */
const V = 'sobo-terminal-v1';
const SHELL = ['./', 'index.html', 'sobot.css', 'play.css', 'terminal.css', 'tutorial-video.css', 'legal.css', 'config.js', 'vendor/supabase.min.js', 'acct.js', 'feed.js', 'markets_x.js', 'world.js', 'live.js', 'chi.js', 'play.js', 'coins.js', 'teach.js', 'tutorial-video.js', 'chi9.js', 'plans.js', 'app.js',
  'privacy.html', 'terms.html', 'refund.html', 'responsible.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/geist.woff2', 'fonts/geistmono.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sobo-terminal-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  if (!u.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (/\.mp4$|feed\.json$|\/admin\//i.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
