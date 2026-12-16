// ============ Service worker ============
// Работает «в фоне» отдельно от страницы:
// 1) сохраняет файлы приложения в кэш, чтобы Aeterna открывалась без интернета;
// 2) показывает напоминания (push-уведомления), даже когда приложение закрыто.

// ВАЖНО: при каждом изменении файлов увеличивай версию — иначе iPhone покажет старую.
const VERSION = 'v84';
const CACHE = `piano-piano-${VERSION}`;

const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'js/app.js',
  'js/lang.js',
  'js/storage.js',
  'js/content.js',
  'js/check.js',
  'js/sound.js',
  'js/exercises.js',
  'js/srs.js',
  'js/session.js',
  'js/speech.js',
  'js/voice.js',
  'js/progress.js',
  'js/mywords.js',
  'js/merge.js',
  'js/sync.js',
  'js/sync-config.js',
  'js/ui/sync.js',
  'js/push.js',
  'js/ui/push.js',
  'js/ui/util.js',
  'js/ui/path.js',
  'js/ui/topic.js',
  'js/ui/lesson.js',
  'js/ui/review.js',
  'js/ui/feedback.js',
  'js/ui/progress.js',
  'js/ui/mywords.js',
  'js/ui/phonetics.js',
  'js/ui/practice.js',
  'js/ui/articles.js',
  'js/ui/cases.js',
  'js/ui/plurals.js',
  'js/ui/wordorder.js',
  'js/ui/verbs.js',
  'js/ui/search.js',
  'js/ui/pairs.js',
  'js/ui/bridges.js',
  'js/ui/mistake.js',
  'js/ui/handsfree.js',
  'js/facts.js',
  'js/boot.js',
  'js/ui/groups.js',
  'js/theme.js',
  'js/ui/month.js',
  'js/ui/reactions.js',
  'js/ui/shadowing.js',
  'js/talk.js',
  'js/weak.js',
  'js/silent.js',
  'js/timer.js',
  'js/wordfile.js',
  'js/explain.js',
  'js/achievements.js',
  'js/ui/reading.js',
  'js/ui/dialogues.js',
  'js/ui/writing.js',
  'js/ui/miccheck.js',
  'js/ui/exam.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'data/levels.json',
  'data/jokes.json',
  'data/phonetics.json',
  'data/pairs.json',
  'data/bridges.json',
  'data/texts/dictionary.json',
  'data/texts/a1.json',
  'data/texts/a2.json',
  'data/texts/b1.json',
  'data/texts/b2.json',
  'data/dialogues/a1.json',
  'data/dialogues/a2.json',
  'data/dialogues/b1.json',
  'data/writing.json',
  'data/exams.json',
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
  'data/a2/27-fine-settimana.json',
  'data/a2/28-gita.json',
  'data/a2/29-notizie.json',
  'data/a2/30-vacanze.json',
  'data/a2/31-infanzia.json',
  'data/a2/32-racconti.json',
  'data/a2/33-spesa.json',
  'data/a2/34-regali.json',
  'data/a2/35-ristorante.json',
  'data/a2/36-ricette.json',
  'data/a2/37-dal-medico.json',
  'data/a2/38-casa-nuova.json',
  'data/a2/39-progetti.json',
  'data/a2/40-desideri.json',
  'data/a2/41-confronti.json',
  'data/a2/42-superlativi.json',
  'data/a2/43-emozioni.json',
  'data/a2/44-al-telefono.json',
  'data/a2/45-colloquio.json',
  'data/a2/46-tecnologia.json',
  'data/a2/47-natura.json',
  'data/a2/48-feste.json',
  'data/a2/49-sport.json',
  'data/a2/50-italia.json',
  'data/b1/51-opinioni.json',
  'data/b1/52-ricordi.json',
  'data/b1/53-usanze.json',
  'data/b1/54-se.json',
  'data/b1/55-lavoro.json',
  'data/b1/56-ambiente.json',
  'data/b1/57-relazioni.json',
  'data/b1/58-media.json',
  'data/b1/59-reclami.json',
  'data/b1/60-scienza.json',
  'data/b1/61-arte.json',
  'data/b1/62-benessere.json',
  'data/b1/63-imprevisti.json',
  'data/b1/64-citta.json',
  'data/b1/65-soldi.json',
  'data/b1/66-vicini.json',
  'data/b1/67-universita.json',
  'data/b1/68-cucina.json',
  'data/b1/69-volontariato.json',
  'data/b1/70-estero.json',
  'data/b1/71-moda.json',
  'data/b1/72-politica.json',
  'data/b1/73-psicologia.json',
  'data/b1/74-la-mia-storia.json',
  'data/b2/75-carriera.json',
  'data/b2/76-tecnologia.json',
  'data/b2/77-sanita.json',
  'data/b2/78-istruzione.json',
  'data/b2/79-immigrazione.json',
  'data/b2/80-cinema-libri.json',
  'data/b2/81-giustizia.json',
  'data/b2/82-economia.json',
  'data/b2/83-turismo-sostenibile.json',
  'data/b2/84-citta-futuro.json',
  'data/b2/85-famiglia-oggi.json',
  'data/b2/86-pubblicita.json',
  'data/b2/87-informazione.json',
  'data/b2/88-animali.json',
  'data/b2/89-sport-societa.json',
  'data/b2/90-lingue-dialetti.json',
  'data/b2/91-energia-clima.json',
  'data/b2/92-benessere-digitale.json',
  'data/b2/93-musica.json',
  'data/b2/94-europa.json',
  'data/b2/95-spazio.json',
  'data/b2/96-patrimonio.json',
  'data/b2/97-alimentazione.json',
  'data/b2/98-argomentare.json',
  'data/c1/99-parlato.json',
  'data/c1/100-giornali.json',
  'data/c1/101-letteratura.json',
  'data/c1/102-carattere.json',
  'data/c1/103-burocrazia.json',
  'data/c1/104-intelligenza-artificiale.json',
  'data/c1/105-storia.json',
  'data/c1/106-modi-di-dire.json',
  'data/c1/107-mente.json',
  'data/c1/108-catastrofi.json',
  'data/c1/109-design.json',
  'data/c1/110-filosofia.json',
  // Немецкий (data/de/)
  'data/de/levels.json',
  'data/de/plurals.json',
  'data/de/wordorder.json',
  'data/de/verbs.json',
  'data/de/phonetics.json',
  'data/de/pairs.json',
  'data/de/texts/dictionary.json',
  'data/de/texts/a1.json',
  'data/de/texts/a2.json',
  'data/de/texts/b1.json',
  'data/de/texts/b2.json',
  'data/de/dialogues/a1.json',
  'data/de/dialogues/a2.json',
  'data/de/dialogues/b1.json',
  'data/de/writing.json',
  'data/de/exams.json',
  'data/de/a0/01-hallo.json',
  'data/de/a0/02-zahlen.json',
  'data/de/a0/03-ich-bin.json',
  'data/de/a0/04-dinge.json',
  'data/de/a1/05-familie.json',
  'data/de/a1/06-haben.json',
  'data/de/a1/07-fragen.json',
  'data/de/a1/08-farben.json',
  'data/de/a1/09-essen.json',
  'data/de/a1/10-im-cafe.json',
  'data/de/a1/11-preise.json',
  'data/de/a1/12-wohnung.json',
  'data/de/a1/13-stadt.json',
  'data/de/a1/14-verben.json',
  'data/de/a1/15-starke-verben.json',
  'data/de/a1/16-uhrzeit.json',
  'data/de/a1/17-kalender.json',
  'data/de/a1/18-tagesablauf.json',
  'data/de/a1/19-unterwegs.json',
  'data/de/a1/20-arbeit.json',
  'data/de/a1/21-koerper.json',
  'data/de/a1/22-kleidung.json',
  'data/de/a1/23-wetter.json',
  'data/de/a1/24-reisen.json',
  'data/de/a1/25-freizeit.json',
  'data/de/a1/26-modalverben.json',
  'data/de/a2/27-wochenende.json',
  'data/de/a2/28-ausflug.json',
  'data/de/a2/29-nachrichten.json',
  'data/de/a2/30-urlaub.json',
  'data/de/a2/31-kindheit.json',
  'data/de/a2/32-geschichten.json',
  'data/de/a2/33-einkaufen.json',
  'data/de/a2/34-geschenke.json',
  'data/de/a2/35-restaurant.json',
  'data/de/a2/36-rezepte.json',
  'data/de/a2/37-beim-arzt.json',
  'data/de/a2/38-umzug.json',
  'data/de/a2/39-plaene.json',
  'data/de/a2/40-wuensche.json',
  'data/de/a2/41-vergleiche.json',
  'data/de/a2/42-superlative.json',
  'data/de/a2/43-gefuehle.json',
  'data/de/a2/44-telefon.json',
  'data/de/a2/45-bewerbung.json',
  'data/de/a2/46-technik.json',
  'data/de/a2/47-natur.json',
  'data/de/a2/48-feste.json',
  'data/de/a2/49-sport.json',
  'data/de/a2/50-dach.json',
  'data/de/b1/51-meinungen.json',
  'data/de/b1/52-erinnerungen.json',
  'data/de/b1/53-sitten.json',
  'data/de/b1/54-wenn-ich.json',
  'data/de/b1/55-beruf.json',
  'data/de/b1/56-umwelt.json',
  'data/de/b1/57-beziehungen.json',
  'data/de/b1/58-medien.json',
  'data/de/b1/59-beschwerden.json',
  'data/de/b1/60-wissenschaft.json',
  'data/de/b1/61-kunst.json',
  'data/de/b1/62-gesund-leben.json',
  'data/de/b1/63-reisepannen.json',
  'data/de/b1/64-stadtleben.json',
  'data/de/b1/65-geld.json',
  'data/de/b1/66-nachbarn.json',
  'data/de/b1/67-studium.json',
  'data/de/b1/68-kueche.json',
  'data/de/b1/69-ehrenamt.json',
  'data/de/b1/70-ausland.json',
  'data/de/b1/71-mode.json',
  'data/de/b1/72-politik.json',
  'data/de/b1/73-psychologie.json',
  'data/de/b1/74-meine-geschichte.json',
  'data/de/b2/75-karriere.json',
  'data/de/b2/76-technik.json',
  'data/de/b2/77-gesundheitssystem.json',
  'data/de/b2/78-bildung.json',
  'data/de/b2/79-migration.json',
  'data/de/b2/80-film-literatur.json',
  'data/de/b2/81-justiz.json',
  'data/de/b2/82-wirtschaft.json',
  'data/de/b2/83-tourismus.json',
  'data/de/b2/84-stadt-zukunft.json',
  'data/de/b2/85-familie-heute.json',
  'data/de/b2/86-werbung.json',
  'data/de/b2/87-fake-news.json',
  'data/de/b2/88-tierschutz.json',
  'data/de/b2/89-sport-gesellschaft.json',
  'data/de/b2/90-sprachen-dialekte.json',
  'data/de/b2/91-energie-klima.json',
  'data/de/b2/92-digital-detox.json',
  'data/de/b2/93-musik.json',
  'data/de/b2/94-europa.json',
  'data/de/b2/95-weltraum.json',
  'data/de/b2/96-kulturerbe.json',
  'data/de/b2/97-ernaehrung.json',
  'data/de/b2/98-argumentieren.json',
  'data/de/c1/99-umgangssprache.json',
  'data/de/c1/100-presse.json',
  'data/de/c1/101-literatur.json',
  'data/de/c1/102-charakter.json',
  'data/de/c1/103-buerokratie.json',
  'data/de/c1/104-kuenstliche-intelligenz.json',
  'data/de/c1/105-geschichte.json',
  'data/de/c1/106-redewendungen.json',
  'data/de/c1/107-gehirn.json',
  'data/de/c1/108-naturkatastrophen.json',
  'data/de/c1/109-design.json',
  'data/de/c1/110-philosophie.json',
];

// Какой язык учим — из адреса sw.js?lang=de (его передаёт app.js).
// Заранее скачиваем код, общие файлы и данные только этого языка: так установка и каждое обновление
// легче на ~650 КБ. Сменил язык — app.js регистрирует sw.js?lang=it, браузер обновляет service worker,
// и он докачивает второй язык в тот же кэш. Без ?lang (старая регистрация) — скачиваем всё, как раньше.
const LANG = new URL(location).searchParams.get('lang');
const SHARED = new Set(['data/bridges.json', 'data/jokes.json']); // общие для обоих языков
const isGerman = (f) => f.startsWith('data/de/');
const isItalian = (f) => f.startsWith('data/') && !isGerman(f) && !SHARED.has(f);
const PRECACHE = FILES.filter((f) => !(LANG === 'de' && isItalian(f)) && !(LANG === 'it' && isGerman(f)));

// Установка: скачиваем файлы в кэш
self.addEventListener('install', (event) => {
  // cache: 'reload' — берём файлы с сервера, а не из кэша браузера: иначе новая версия могла смешаться со старыми файлами
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

// Активация: удаляем кэши старых версий
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Запросы: сначала берём из кэша (мгновенно, даже при плохой связи), если файла там нет — из сети
// и запоминаем. Свежесть не страдает: при каждой новой VERSION установка заново скачивает
// все файлы с сервера (cache: 'reload'), а браузер сам проверяет sw.js при каждом открытии.
self.addEventListener('fetch', (event) => {
  // Кэшируем только свои файлы (запросы к базе данных и т.п. не трогаем)
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(event.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(event.request, copy));
          }
          return res;
        })
    )
  );
});

// ---------- Напоминания ----------
// Пришло уведомление от сервера — показываем его (iPhone требует показать каждое)
self.addEventListener('push', (event) => {
  let msg = {};
  try { msg = event.data ? event.data.json() : {}; } catch { msg = { body: event.data?.text() }; }
  event.waitUntil(
    self.registration.showNotification(msg.title || 'Aeterna', {
      body: msg.body || 'Пора позаниматься!',
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: 'reminder', // новое напоминание заменяет старое, а не копится
      data: { url: msg.url || './' },
    })
  );
});

// Нажали на уведомление — открываем приложение (или переключаемся на уже открытое)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './', self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const win = wins.find((w) => w.url.startsWith(self.registration.scope));
      return win ? win.focus() : self.clients.openWindow(url);
    })
  );
});
