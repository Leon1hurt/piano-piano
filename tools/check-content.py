"""Проверка учебного контента в папке data/.

Запуск из папки проекта:  python3 tools/check-content.py        (оба языка)
                          python3 tools/check-content.py de     (только немецкий)

Итальянский — в data/, немецкий — в data/de/ (там слово лежит в поле "de", а не "it").
Проверяет: JSON без ошибок, у каждого слова есть слово и ru,
пример есть вместе с переводом, нет повторов слов между темами,
id темы совпадает с путём к файлу, все темы есть в sw.js. В конце — сколько слов на уровне.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def placeholders(x, path=""):
    """Где в теме остались «…» из заготовки (строка, которая целиком — многоточие)"""
    if isinstance(x, dict):
        return [p for k, v in x.items() for p in placeholders(v, f"{path}.{k}" if path else k)]
    if isinstance(x, list):
        return [p for i, v in enumerate(x) for p in placeholders(v, f"{path}[{i}]")]
    return [path] if isinstance(x, str) and x.strip() in ("…", "...") else []


def check(lang):
    """Проверить контент одного языка. Возвращает True, если всё в порядке."""
    DATA = ROOT / "data" if lang == "it" else ROOT / "data" / lang
    W = "it" if lang == "it" else "de"           # поле со словом
    T = "titleIt" if lang == "it" else "titleDe"
    PREFIX = "data/" if lang == "it" else f"data/{lang}/"
    print(f"===== {'Итальянский' if lang == 'it' else 'Немецкий'} ({DATA.relative_to(ROOT)}) =====")
    errors = []
    seen = {}  # слово -> тема, где оно уже было
    drills_total = [0]  # сколько грамматических упражнений

    levels = json.loads((DATA / "levels.json").read_text(encoding="utf-8"))

    for level in levels["levels"]:
        total = 0
        for topic_path in level["topics"]:
            file = DATA / f"{topic_path}.json"
            if not file.exists():
                errors.append(f"{topic_path}: файл не найден")
                continue
            try:
                topic = json.loads(file.read_text(encoding="utf-8"))
            except json.JSONDecodeError as e:
                errors.append(f"{topic_path}: ошибка JSON — {e}")
                continue

            if topic.get("id") != topic_path:
                errors.append(f"{topic_path}: id в файле = {topic.get('id')!r}")
            for key in ("title", T, "emoji", "words"):
                if key not in topic:
                    errors.append(f"{topic_path}: нет поля {key}")

            # Незаполненная заготовка из tools/new-topic.py: где-то остались «…»
            blanks = placeholders(topic)
            if blanks:
                errors.append(f"{topic_path}: не заполнено «…» в {len(blanks)} местах, например: {', '.join(blanks[:3])}")

            # Сценка для «Поговорить с Claude» (необязательна: без неё — общий разговор на тему)
            talk = topic.get("talk")
            if talk is not None and not (talk.get("role") and talk.get("scene") and len(talk.get("tasks", [])) >= 2):
                errors.append(f"{topic_path}: в talk нужны role, scene и хотя бы 2 задачи (tasks)")

            g = topic.get("grammar")
            if g:
                width = len(g["table"]["head"])
                for row in g["table"]["rows"]:
                    if len(row) != width:
                        errors.append(f"{topic_path}: строка таблицы {row} — не {width} колонок")
                # Упражнения «вставь пропущенное»: один пропуск, 4 разных варианта, правильный — первый
                for d in g.get("drills", []):
                    where = f"{topic_path}: упражнение «{d.get('q')}»"
                    if d.get("q", "").count("___") != 1:
                        errors.append(f"{where}: нужен ровно один пропуск ___")
                    opts = d.get("opts", [])
                    if len(opts) != 4 or len(set(opts)) != 4:
                        errors.append(f"{where}: нужно 4 разных варианта")
                    if not opts or opts[0] != d.get("a"):
                        errors.append(f"{where}: первый вариант должен совпадать с ответом")
                    if not d.get("ru"):
                        errors.append(f"{where}: нет перевода")
                drills_total[0] += len(g.get("drills", []))

            for w in topic.get("words", []):
                if not w.get(W) or not w.get("ru"):
                    errors.append(f"{topic_path}: слово без {W}/ru: {w}")
                if bool(w.get("ex")) != bool(w.get("exRu")):
                    errors.append(f"{topic_path}: {w.get(W)}: пример без перевода (или наоборот)")
                key = w.get(W)
                if key in seen:
                    errors.append(f"{topic_path}: «{key}» уже есть в {seen[key]}")
                seen[key] = topic_path
            total += len(topic.get("words", []))
            print(f"  {topic_path:28} {len(topic.get('words', [])):3} слов")
        print(f"{level['id']}: {total} слов\n")

    # Все файлы тем должны быть в списке офлайн-кэша sw.js
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    for level in levels["levels"]:
        for topic_path in level["topics"]:
            if f"'{PREFIX}{topic_path}.json'" not in sw:
                errors.append(f"{topic_path}: нет в списке FILES в sw.js (без него не будет работать офлайн)")

    print(f"Всего: {len(seen)} слов, {drills_total[0]} грамматических упражнений")
    if errors:
        print(f"\n❌ Найдено проблем: {len(errors)}")
        for e in errors:
            print("  -", e)
        return False
    print("✅ Всё в порядке\n")
    return True


langs = sys.argv[1:] or ["it", "de"]
results = [check(lang) for lang in langs]
if not all(results):
    sys.exit(1)
