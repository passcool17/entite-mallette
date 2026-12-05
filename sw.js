// sw.js : service worker versionné, écrit à la main. Changer VERSION à chaque publication.
const VERSION = '0.9.5';
// 0.9.5-fr-case2 (4 déc. 2026) : gain à la lecture pour 17 répliques FR hors niveau (mp3 inchangés) ; pas de préchargement des voix en mode TTS.
// 0.9.5-fr-case (4 déc. 2026) : voix françaises enregistrées (audio-fr/v/, même noms que audio/v/). Cache nouveau pour prendre le chemin FR.
// 0.9.5-case : version française (Québec) par défaut, anglais en option, manuel dans l'application (voix encore EN).
// Nouveau nom de cache : les téléphones en v0.9.4-case et v0.9.5-case passent à cette version.
// 0.9.4-case (4 déc. 2026) : voix chargées par étape (+ nouvel essai si un fichier échoue, 404 retenu), musique décodée à 32 kHz,
// zones tactiles CYD 2 écrites seulement quand elles changent, muet retenu, disposition paysage large (44 px dès 915 px de large).
// Nouveau nom : les téléphones en v0.9.4-case passent à cette version. L'archive v0.9.4 reste à /entite-mallette-v094/ (cache v094-).
const CACHE = 'entite-mallette-v0.9.5-fr-case2';
const MEDIA = ['./fonts/chakra-petch-latin-500-normal.woff2', './fonts/chakra-petch-latin-700-normal.woff2', './fonts/jetbrains-mono-latin-500-normal.woff2'];
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  `./css/case09.css?v=${VERSION}`,
  `./js/v09/sim.js?v=${VERSION}`,
  `./js/v09/engine.js?v=${VERSION}`,
  `./js/v09/audio.js?v=${VERSION}`,
  `./js/v09/voice-gain.js?v=${VERSION}`,
  `./js/v09/prefetch.js?v=${VERSION}`,
  `./js/v09/manual.js?v=${VERSION}`,
  `./js/v09/caption.js?v=${VERSION}`,
  `./js/v09/protocol.json?v=${VERSION}`,
  './js/v08/rng.js',
  './js/eye.js?v=0.8.3',
  './js/eye-config.js?v=0.8.3',
  `./strings/v09-en.json?v=${VERSION}`,
  `./strings/v09-fr.json?v=${VERSION}`,
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all([
    c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))),
    c.addAll(MEDIA),
  ])));
});
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    // anciens caches de l'app principale seulement ; jamais les archives Prototypes (même origine)
    const keep = ['entite-mallette-v015-', 'entite-mallette-v016-', 'entite-mallette-v026a-', 'entite-mallette-v032-', 'entite-mallette-v040-', 'entite-mallette-v054-', 'entite-mallette-v062-', 'entite-mallette-v070-', 'entite-mallette-v075-', 'entite-mallette-v080-', 'entite-mallette-v081-', 'entite-mallette-v082-', 'entite-mallette-v083-', 'entite-mallette-v092-', 'entite-mallette-v093-', 'entite-mallette-v094-'];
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
    e.respondWith(fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); } return res; })   // 0.9.4: never cache a failed page
      .catch(() => caches.match('./index.html')));
    return;
  }
  // runtime cache: fonts, icons, music, sfx, and voice files (audio/v/ in EN, audio-fr/v/ in FR). Not all 119 voices are pre-cached.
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
