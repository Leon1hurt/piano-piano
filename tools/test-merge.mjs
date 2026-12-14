// Проверка склейки прогресса двух устройств.
// Запуск: открыть http://localhost:8000/tools/test-merge.html (или  node tools/test-merge.mjs, если есть Node)
import { merge, same, syncable } from '../js/merge.js';

const assert = {
  ok(v, msg) { if (!v) throw new Error(`❌ ${msg}`); },
  equal(a, b, msg) { if (a !== b) throw new Error(`❌ ${msg}: ${a} ≠ ${b}`); },
  deepEqual(a, b, msg) { if (!same(a, b)) throw new Error(`❌ ${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); },
};

const card = (it, t, due, reps = 1, topic = 'a0/01') => ({ topic, it, ef: 2.5, reps, interval: 1, due, lapses: 0, t });

const iphone = {
  version: 1,
  lessonsDone: { 'a0/01': 3, 'a0/02': 1 },
  theorySeen: { 'a0/01': true },
  srs: {
    'a0/01|ciao': card('ciao', 200, '2026-12-05', 3),   // повторял на iPhone позже
    'a0/01|grazie': card('grazie', 100, '2026-11-30'),
    'my|la spiaggia': card('la spiaggia', 150, '2026-11-29', 1, 'my'),
  },
  myWords: [{ it: 'la spiaggia', ru: 'пляж', added: '2026-11-28', t: 150 }],
  deleted: {},
  writing: { 'write/a1-01': { text: 'Mi chiamo Ivan, ho 30 anni.', t: 500 } }, // дописал на iPhone позже
  exams: { A1: { best: 0.82, last: { date: '2026-12-01', score: 0.6 }, t: 700 } }, // лучший результат — на iPhone
  log: { '2026-11-27': { learned: 6, reviewed: 0, session: true }, '2026-11-28': { learned: 0, reviewed: 20, session: false } },
  weak: { '2026-11-28': { article: 2, g: { 'a1/09': 1 } } },
  settings: { sounds: false, plan: '2y' },
  settingsAt: 300,
  startDate: '2026-11-27',
  lastExport: '2026-11-28T10:00:00Z',
};

const mac = {
  version: 1,
  lessonsDone: { 'a0/01': 2, 'a0/03': 1 },
  theorySeen: { 'a0/03': true },
  srs: {
    'a0/01|ciao': card('ciao', 120, '2026-11-29', 1),
    'a0/03|io': card('io', 180, '2026-11-30'),
    'my|la spiaggia': card('la spiaggia', 150, '2026-11-29', 1, 'my'),
    'my|il gelato': card('il gelato', 160, '2026-11-29', 1, 'my'),
  },
  // Mac удалил «la spiaggia» после того, как она была добавлена, и добавил «il gelato»
  myWords: [{ it: 'il gelato', ru: 'мороженое', added: '2026-11-28', t: 160 }],
  deleted: { 'la spiaggia': 250 },
  writing: { 'write/a1-01': { text: 'Mi chiamo Ivan.', t: 400 }, 'write/a1-02': { text: 'Abito a Mosca.', t: 300 } },
  exams: { A1: { best: 0.75, last: { date: '2026-12-02', score: 0.75 }, oral: '2026-12-02', t: 800 } }, // устный сдан на Mac
  log: { '2026-11-28': { learned: 4, reviewed: 10, listened: 3, translated: 2, read: 1, dialogs: 1, written: 1, spoken: 2, session: true } },
  weak: { '2026-11-28': { article: 1, accents: 3, g: { 'a1/09': 2, 'a1/13': 1 } }, '2026-11-29': { spelling: 1 } },
  settings: { sounds: true, plan: '1y' },
  settingsAt: 100,
  startDate: '2026-11-28',
};

const m = merge(syncable(iphone), mac);

assert.deepEqual(m.lessonsDone, { 'a0/01': 3, 'a0/02': 1, 'a0/03': 1 }, 'уроки — максимум');
assert.deepEqual(m.theorySeen, { 'a0/01': true, 'a0/03': true }, 'теория — объединение');
assert.equal(m.srs['a0/01|ciao'].t, 200, 'карточка — более свежая');
assert.ok(m.srs['a0/01|grazie'] && m.srs['a0/03|io'], 'карточки с обоих устройств');
assert.ok(!m.srs['my|la spiaggia'], 'удалённое слово не воскресает (карточка)');
assert.deepEqual(m.myWords.map((w) => w.it), ['il gelato'], 'удалённое слово не воскресает (список)');
assert.ok(m.srs['my|il gelato'], 'новое слово с Mac на месте');
assert.deepEqual(m.log['2026-11-28'], { learned: 4, reviewed: 20, listened: 3, translated: 2, read: 1, dialogs: 1, written: 1, spoken: 2, articles: 0, cases: 0, plurals: 0, wordorder: 0, verbs: 0, sec: 0, session: true }, 'дневник — максимум');
assert.ok(m.log['2026-11-27'], 'день с iPhone не потерялся');
assert.deepEqual(m.weak, { '2026-11-28': { article: 2, accents: 3, g: { 'a1/09': 2, 'a1/13': 1 } }, '2026-11-29': { spelling: 1 } }, 'слабые места — максимум по дню и виду');
assert.deepEqual(m.settings, { sounds: false, plan: '2y' }, 'настройки — более свежие (iPhone)');
assert.equal(m.writing['write/a1-01'].text, 'Mi chiamo Ivan, ho 30 anni.', 'письмо — более свежий черновик');
assert.ok(m.writing['write/a1-02'], 'письмо с Mac не потерялось');
assert.equal(m.exams.A1.best, 0.82, 'итоговая — лучший результат');
assert.equal(m.exams.A1.oral, '2026-12-02', 'устный сдан — не теряется');
assert.equal(m.startDate, '2026-11-27', 'старт — самый ранний');
assert.ok(!('lastExport' in m), 'дата копии в облако не уезжает');

// Склейка не зависит от порядка и повторная ничего не меняет
assert.ok(same(m, merge(mac, syncable(iphone))), 'порядок не важен');
assert.ok(same(m, merge(m, mac)), 'повторная склейка ничего не меняет');
assert.ok(same(m, merge(m, m)), 'склейка с собой — то же самое');

// Слово добавили заново после удаления — остаётся
const readd = merge(m, { myWords: [{ it: 'la spiaggia', ru: 'пляж', t: 400 }], srs: { 'my|la spiaggia': card('la spiaggia', 400, '2026-12-01', 1, 'my') } });
assert.ok(readd.myWords.some((w) => w.it === 'la spiaggia') && readd.srs['my|la spiaggia'], 'повторное добавление после удаления');

// Пустое облако (первая синхронизация)
assert.ok(same(merge(syncable(iphone), {}), merge(syncable(iphone), syncable(iphone))), 'с пустым облаком — свой прогресс');

export const result = '✅ Склейка работает: все проверки пройдены';
console.log(result);
