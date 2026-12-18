const CACHE = 'suji-garden-v2a-1';
const FILES = [
  './', './index.html', './css/garden.css', './js/activities.js', './js/storage.js', './js/voice.js', './js/garden.js',
  './js/puzzles.js', './js/session.js', './js/parent.js', './sw.js', './manifest.webmanifest', './.nojekyll',
  './assets/CREDITS.md', './assets/fonts/Lexend-latin.woff2',
  ...['rose.png', 'tulip.png', 'marigold.png', 'hibiscus.png', 'lotus.png', 'lavender.png', 'mangoTree.png', 'appleTree.png', 'orangeTree.png', 'bananaPlant.png', 'strawberry.png', 'duck.png', 'bird.png', 'pond.png', 'can.png', 'garden.jpg', 'tortoise.png', 'weed.png', 'sunflower.png', 'dahlia.png', 'tree.png', 'rabbit.png',
    'butterfly.png', 'unicorn.png', 'apple.jpg', 'banana.jpg', 'grapes.jpg', 'mango.jpg'].map(file => `./assets/photos/${file}`),
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key =>
    key.startsWith('suji-garden-v') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).catch(error => {
    if (event.request.mode === 'navigate') return caches.match('./index.html');
    throw error;
  })));
});
