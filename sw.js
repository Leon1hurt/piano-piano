// ============ Service worker ============
// Работает «в фоне» отдельно от страницы. Сейчас он делает одно:
// сохраняет файлы приложения в кэш, чтобы Piano piano открывался без интернета.
// Позже сюда добавятся push-уведомления.

// ВАЖНО: при каждом изменении файлов увеличивай версию — иначе iPhone покажет старую.
const VERSION = 'v10';
const CACHE = `piano-piano-${VERSION}`;

const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'js/storage.js',
  'js/content.js',
  'js/check.js',
  'js/sound.js',
  'js/exercises.js',
  'js/srs.js',
  'js/session.js',
  'js/speech.js',
  'js/progress.js',
  'js/mywords.js',
  'js/merge.js',
  'js/sync.js',
  'js/sync-config.js',
  'js/ui/sync.js',
  'js/ui/util.js',
  'js/ui/path.js',
  'js/ui/topic.js',
  'js/ui/lesson.js',
  'js/ui/review.js',
  'js/ui/feedback.js',
  'js/ui/progress.js',
  'js/ui/mywords.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'data/levels.json',
  'data/a0/01-saluti.json',
  'data/a0/02-numeri.json',
  'data/a0/03-chi-sono.json',
  'data/a0/04-oggetti.json',
  'data/a1/05-famiglia.json',
  'data/a1/06-avere.json',
  'data/a1/07-domande.json',
  'data/a1/08-colori.json',
  'data/a1/09-cibo.json',
  'data/a1/10-al-bar.json',
  'data/a1/11-numeri-prezzi.json',
  'data/a1/12-casa.json',
  'data/a1/13-citta.json',
  'data/a1/14-verbi-are.json',
  'data/a1/15-verbi-ere-ire.json',
  'data/a1/16-ore.json',
  'data/a1/17-calendario.json',
  'data/a1/18-routine.json',
  'data/a1/19-irregolari.json',
  'data/a1/20-lavoro.json',
  'data/a1/21-corpo.json',
  'data/a1/22-vestiti.json',
  'data/a1/23-meteo.json',
  'data/a1/24-viaggi.json',
  'data/a1/25-tempo-libero.json',
  'data/a1/26-modali.json',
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
