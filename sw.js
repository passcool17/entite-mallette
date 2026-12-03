// sw.js : service worker versionné, écrit à la main. Changer VERSION à chaque publication.
const VERSION = '0.8.3';
// 0.8.3-case (2 déc. 2026) : 15 English placeholder mp3s in voix/en/. Nouveau nom : les téléphones en v0.8.2-case passent à cette version.
const CACHE = `entite-mallette-v${VERSION}-case`;
const MEDIA = ['./fonts/chakra-petch-latin-500-normal.woff2', './fonts/chakra-petch-latin-700-normal.woff2', './fonts/jetbrains-mono-latin-500-normal.woff2'];
// Keep VOICE_EN_VER in sync with js/v08/voice-en.js VOICE_VER.
const VOICE_EN_VER = '0.8.3-en1';
const VOICE_EN_IDS = ['game_outcomeWin', 'game_outcomeBoom', 'codebreaker_voice', 'nextinline_voice', 'jacklogic_voice', 'wordlock_voice', 'barflip_voice', 'safecracker_voice', 'simon_voice', 'gaze_voice', 'clocklock_voice', 'lastcut_voice', 'handshake_voice', 'gaze_claimL', 'gaze_claimR'];
const VOICE_EN = [`./voix/en/manifest.json?v=${VOICE_EN_VER}`, ...VOICE_EN_IDS.map((id) => `./voix/en/${id}.mp3?v=${VOICE_EN_VER}`)];
const V08 = ['case', 'case-views', 'case-hw', 'core', 'voice-en', 'views', 'hints', 'rng', 'wordlock-sets',
  'ep-codebreaker', 'ep-liar', 'ep-nextinline', 'ep-jacklogic', 'ep-wordlock', 'ep-barflip',
  'ep-safecracker', 'ep-simon', 'ep-gaze', 'ep-clocklock', 'ep-lastcut', 'ep-handshake'];
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  `./css/app.css?v=${VERSION}`, `./css/case08.css?v=${VERSION}`,
  './strings/en.json',
  `./js/eye.js?v=${VERSION}`, `./js/eye-config.js?v=${VERSION}`,
  `./js/v08/case.js?v=${VERSION}`,
  ...V08.map((m) => `./js/v08/${m}.js`),
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all([
    c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))),
    c.addAll(MEDIA),
    c.addAll(VOICE_EN.map((u) => new Request(u, { cache: 'reload' }))),
  ])));
});
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // anciens caches de l'app principale seulement ; jamais les archives Prototypes (même origine)
    const keep = ['entite-mallette-v015-', 'entite-mallette-v016-', 'entite-mallette-v026a-', 'entite-mallette-v032-', 'entite-mallette-v040-', 'entite-mallette-v054-', 'entite-mallette-v062-', 'entite-mallette-v070-', 'entite-mallette-v075-', 'entite-mallette-v080-', 'entite-mallette-v081-', 'entite-mallette-v082-'];
    await Promise.all(keys.filter((k) => k.startsWith('entite-mallette-') && !keep.some((p) => k.startsWith(p)) && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const path = new URL(req.url).pathname;
  if (/\.(js|css|json|webmanifest)$/.test(path)) { e.respondWith(networkFirst(req)); return; }
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return res; })
      .catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
function networkFirst(req) {
  return fetch(req, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || Response.error()));
}
