// Each Pages release gets a separate complete game. A new worker waits until
// the previous release has no open tabs, so it never swaps art mid-match.
const BUILD = 'local-v1';
const base = self.registration.scope;
const prefix = 'vaista:' + base + ':';
const cacheName = prefix + BUILD;
const files = [
  'index.html', 'manifest.webmanifest', 'style.css', 'platform.js',
  'stages.js', 'climb.js', 'platform-art.js', 'lava.js', 'assets/tulikoe.mp3',
  'assets/linna.webp', 'assets/maki.webp', 'assets/satama.webp',
  'engine.js', 'season.js', 'solo.js', 'replay.js', 'online.js', 'fighters.js', 'sound.js',
  'regalia.js', 'power-art.js', 'render.js', 'input.js', 'pad-art.js', 'gamepads.js',
  'key-preview.js', 'keyboard.js', 'touch-layout.js', 'touch-editor.js', 'game.js',
  'assets/cone.svg', 'assets/icon-192.png', 'assets/icon-512.png',
  'assets/icon-maskable.png', 'assets/apple-touch-icon.png',
  'assets/pasila.png', 'assets/bridge.png', 'assets/rain.mp3', 'assets/vaista.mp3',
  'assets/condensed.ttf', 'assets/score.ttf', 'assets/body.ttf'
];
const urls = new Set(files.map(path => new URL(path, base).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...urls].map(url => new Request(url, {cache: 'reload'})));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Range')) return;
  const url = new URL(request.url);
  if (request.mode === 'navigate') { url.search = ''; url.hash = ''; }
  const key = url.href === base ? new URL('index.html', base).href : url.href;
  // Only serve the game files, even when other projects share this origin.
  if (!urls.has(key)) return;
  event.respondWith(caches.match(key, {cacheName}).then(hit => hit || fetch(request)));
});
