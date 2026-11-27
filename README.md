# Piano piano 🐌

Личное PWA-приложение для изучения итальянского: от A0 до B2.
Обычные HTML, CSS и JavaScript, без фреймворков и без сборки.

## Как запустить на Mac

В Терминале, из папки проекта:

```bash
python3 -m http.server 8000
```

Затем открой в браузере http://localhost:8000.
Остановить сервер: `Ctrl + C`.

> Просто дважды щёлкнуть по `index.html` нельзя: service worker работает только через сервер.

## Структура

| Путь | Что там |
|---|---|
| `index.html` | оболочка приложения |
| `manifest.json` | название, иконка и цвета для установки на «Домой» |
| `sw.js` | service worker: работа без интернета (позже ещё и push) |
| `css/style.css` | весь дизайн |
| `js/app.js` | запуск и переключение экранов |
| `js/storage.js` | сохранение прогресса на устройстве |
| `js/content.js` | загрузка тем из `data/`, деление на уроки, что открыто/закрыто |
| `js/exercises.js` | 4 типа упражнений: выбор, вписать, собрать фразу, пары |
| `js/check.js` | мягкая проверка ввода (ударения, одна опечатка, артикль) |
| `js/sound.js` | звуки за ответы |
| `js/ui/` | экраны: карта (`path.js`), тема (`topic.js`), урок (`lesson.js`) |
| `data/levels.json` | список уровней и порядок тем |
| `data/a0/`, `data/a1/` | темы: слова, примеры, грамматика (один файл — одна тема) |
| `icons/` | иконка: `icon.svg` — исходник, PNG сделаны из него |
| `tools/make-icons.swift` | пересоздать PNG-иконки: `swift tools/make-icons.swift` |
| `tools/check-content.py` | проверить контент: `python3 tools/check-content.py` |

## Как устроен файл темы

```json
{
  "id": "a1/09-cibo",
  "title": "Еда и напитки",
  "titleIt": "Il cibo",
  "emoji": "🍝",
  "grammar": { "title": "…", "text": ["…"], "table": { "head": ["…"], "rows": [["…"]] } },
  "words": [
    { "it": "il pane", "ru": "хлеб", "ex": "Il pane è fresco.", "exRu": "Хлеб свежий." }
  ]
}
```

Слова автоматически делятся на уроки по 6 штук (`lessonSize` в `levels.json`).

**Добавить тему:** создать файл в `data/…`, вписать его в `levels.json` и в список `FILES` в `sw.js`,
затем запустить `python3 tools/check-content.py`.

## Обновление на iPhone

Изменил файлы — увеличь `VERSION` в `sw.js` (`v4` → `v5`). Тогда iPhone скачает новую версию.
