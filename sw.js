// ============ Service worker ============
// Работает «в фоне» отдельно от страницы. Сейчас он делает одно:
// сохраняет файлы приложения в кэш, чтобы Piano piano открывался без интернета.
// Позже сюда добавятся push-уведомления.

// ВАЖНО: при каждом изменении файлов увеличивай версию — иначе iPhone покажет старую.
const VERSION = 'v1';
const CACHE = `piano-piano-${VERSION}`;

const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

// Установка: скачиваем все файлы в кэш
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
  self.skipWaiting();
});

// Активация: удаляем кэши старых версий
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Запросы: сначала пробуем сеть (чтобы получать свежую версию),
// если интернета нет — берём из кэша.
self.addEventListener('fetch', (event) => {
  // Кэшируем только свои файлы (запросы к базе данных и т.п. не трогаем)
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(event.request, copy));
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
