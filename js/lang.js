// ============ Какой язык учим: итальянский или немецкий ============
// Всё, что зависит от языка, собрано здесь: папка с контентом, голос, распознавание речи,
// буквы для кнопок над полем ввода, артикли для мягкой проверки, график к C1.
// У каждого языка свой прогресс (отдельный ключ в памяти браузера и отдельная строка в облаке),
// а код синхронизации — один на оба языка.
//
// Язык выбирается на этом устройстве и не синхронизируется: на iPhone можно учить немецкий,
// а на Mac в это время открыт итальянский. Переключение перезагружает приложение.
//
// В файлах немецкого контента слово на изучаемом языке лежит в поле "de" (и "titleDe").
// При загрузке они переименовываются в общие "it"/"titleIt", с которыми работает весь код.

const LANG_KEY = 'piano-piano-lang';

export const LANGS = {
  it: {
    code: 'it',
    flag: '🇮🇹',
    name: 'Итальянский',
    acc: 'итальянский',      // учу (что?) итальянский
    gen: 'итальянского',     // голос для (чего?) итальянского
    dat: 'итальянским',      // заниматься (чем?) итальянским
    adv: 'по-итальянски',
    to: 'на итальянский',
    examiner: 'по итальянскому',
    speech: 'it-IT',
    dataDir: 'data/',
    storageKey: 'piano-piano-progress',
    appId: 'piano-piano',
    syncSalt: 'piano-piano',
    packs: ['a1', 'a2', 'b1', 'b2', 'c1'],  // тексты: data/texts/<имя>.json
    dialogues: ['a1', 'a2', 'b1'],    // диалоги: data/dialogues/<имя>.json (для B2 диалогов нет)
    accents: ['à', 'è', 'é', 'ì', 'ò', 'ù', "'"],
    accentWord: 'ударение',      // «Обрати внимание на ударение»
    article: /^(il|lo|la|i|gli|le|un|uno|una) |^(l'|un')/,
    subject: /^(io|tu|lui|lei|noi|voi|loro)\s+/i,
    subjectNote: 'Местоимение (io, tu, lui…) в итальянском можно не говорить.',
    hello: 'Ciao! Come stai?',
    bravo: 'bravo',
    // Похвала и прощания на изучаемом языке
    cheer: { bravo: 'Bravo', perfect: 'perfetto', congrats: 'complimenti', bye: 'A domani', weekend: 'buon fine settimana',
             praise: ['Верно! 🎉', 'Bravo! 👏', 'Perfetto! ✨', 'Esatto! 💪'] },
    write: 'Scrivi qui…',
    answer: 'La tua risposta…',
    exampleWord: 'la spiaggia',
    exampleRu: 'пляж',
    exampleSentence: 'Andiamo in spiaggia!',
    // «Человеческие» голоса Apple (на русском iPhone имена бывают по-русски)
    goodVoices: /alice|элис|federica|федерика|paola|паола|luca|лука/i,
    voiceNames: 'Alice или Federica',
    program: 'docs/program.md',
    // График к C1: месяцы на этап. 4 + 5 + 7 + 9 + 11 = 36 месяцев
    levels: [
      { id: 'A1', words: 600,  months: 4,  adds: 'базовые фразы, presente, essere/avere, артикли' },
      { id: 'A2', words: 1300, months: 5,  adds: 'passato prossimo, imperfetto, futuro, предлоги' },
      { id: 'B1', words: 2300, months: 7,  adds: 'condizionale, congiuntivo presente, тексты и диалоги' },
      { id: 'B2', words: 3750, months: 9,  adds: 'все формы congiuntivo, passato remoto, сложные тексты' },
      { id: 'C1', words: 5500, months: 11, adds: 'свободная речь, оттенки смысла, пресса, литература, перевод' },
    ],
    plans: {
      c1: { name: '3 года', hint: '~6–7 ч в неделю', speed: 1 },
      fast: { name: '2 года', hint: 'интенсив, ~9–10 ч в неделю', speed: 25 / 36 },
    },
  },

  de: {
    code: 'de',
    flag: '🇩🇪',
    name: 'Немецкий',
    acc: 'немецкий',
    gen: 'немецкого',
    dat: 'немецким',
    adv: 'по-немецки',
    to: 'на немецкий',
    examiner: 'по немецкому',
    speech: 'de-DE',
    dataDir: 'data/de/',
    storageKey: 'piano-piano-progress-de',
    appId: 'piano-piano-de',
    syncSalt: 'piano-piano-de',
    packs: ['a1', 'a2', 'b1', 'b2', 'c1'],
    dialogues: ['a1', 'a2', 'b1'],
    accents: ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'],
    accentWord: 'умлаут и ß',
    // der/die/das, ein/eine и формы, которые чаще всего встречаются в словаре и ответах
    article: /^(der|die|das|ein|eine|einen|einem|einer|den|dem|des) /,
    subject: null,               // в немецком подлежащее обязательно
    subjectNote: '',
    hello: 'Hallo! Wie geht es dir?',
    bravo: 'super',
    cheer: { bravo: 'Super', perfect: 'perfekt', congrats: 'toll gemacht', bye: 'Bis morgen', weekend: 'schönes Wochenende',
             praise: ['Верно! 🎉', 'Super! 👏', 'Perfekt! ✨', 'Genau! 💪'] },
    write: 'Schreib hier…',
    answer: 'Deine Antwort…',
    exampleWord: 'der Strand',
    exampleRu: 'пляж',
    exampleSentence: 'Wir gehen an den Strand!',
    goodVoices: /anna|анна|petra|петра|markus|маркус|helena|хелена|yannick|янник|martin|мартин/i,
    voiceNames: 'Anna или Petra',
    program: 'docs/program-de.md',
    // Немецкий длиннее итальянского (≈ на 30% часов): 5 + 6 + 9 + 13 + 15 = 48 месяцев
    levels: [
      { id: 'A1', words: 650,  months: 5,  adds: 'Präsens, артикли der/die/das, Akkusativ, модальные' },
      { id: 'A2', words: 1300, months: 6,  adds: 'Perfekt, Dativ, возвратные глаголы, придаточные с weil/dass' },
      { id: 'B1', words: 2400, months: 9,  adds: 'Präteritum, Konjunktiv II, пассив, относительные придаточные' },
      { id: 'B2', words: 4000, months: 13, adds: 'Genitiv, все типы придаточных, Konjunktiv I, Partizipialattribute' },
      { id: 'C1', words: 6000, months: 15, adds: 'свободная речь, Nominalstil, пресса, литература, перевод' },
    ],
    plans: {
      c1: { name: '4 года', hint: '~6–7 ч в неделю', speed: 1 },
      fast: { name: '3 года', hint: 'интенсив, ~9–10 ч в неделю', speed: 36 / 48 },
    },
  },
};

export const LANG = LANGS[localStorage.getItem(LANG_KEY)] || LANGS.it;

/** Переключить язык на этом устройстве (приложение перезапускается) */
export function setLang(code) {
  if (!LANGS[code] || code === LANG.code) return;
  localStorage.setItem(LANG_KEY, code);
  location.hash = '#path';
  location.reload();
}

/** Загрузить файл контента текущего языка: getData('levels.json') → data/de/levels.json */
export async function getData(path) {
  const url = LANG.dataDir + path;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Не удалось загрузить ${url}`);
  const json = await res.json();
  return LANG.code === 'de' ? renameFields(json) : json;
}

// "de" → "it", "titleDe" → "titleIt" (только строковые поля: ключи словарей-gloss не трогаем)
const RENAME = { de: 'it', titleDe: 'titleIt' };
function renameFields(x) {
  if (Array.isArray(x)) return x.map(renameFields);
  if (!x || typeof x !== 'object') return x;
  const out = {};
  for (const [k, v] of Object.entries(x)) {
    out[RENAME[k] && typeof v === 'string' ? RENAME[k] : k] = renameFields(v);
  }
  return out;
}
