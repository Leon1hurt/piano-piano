"""Проверка учебного контента в папке data/.

Запуск из папки проекта:  python3 tools/check-content.py

Проверяет: JSON без ошибок, у каждого слова есть it и ru,
пример есть вместе с переводом, нет повторов слов между темами,
id темы совпадает с путём к файлу, все темы есть в sw.js. В конце — сколько слов на уровне.
"""
import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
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
        for key in ("title", "titleIt", "emoji", "words"):
            if key not in topic:
                errors.append(f"{topic_path}: нет поля {key}")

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
            if not w.get("it") or not w.get("ru"):
                errors.append(f"{topic_path}: слово без it/ru: {w}")
            if bool(w.get("ex")) != bool(w.get("exRu")):
                errors.append(f"{topic_path}: {w.get('it')}: пример без перевода (или наоборот)")
            key = w.get("it")
            if key in seen:
                errors.append(f"{topic_path}: «{key}» уже есть в {seen[key]}")
            seen[key] = topic_path
        total += len(topic.get("words", []))
        print(f"  {topic_path:28} {len(topic.get('words', [])):3} слов")
    print(f"{level['id']}: {total} слов\n")

# Все файлы тем должны быть в списке офлайн-кэша sw.js
sw = (DATA.parent / "sw.js").read_text(encoding="utf-8")
for level in levels["levels"]:
    for topic_path in level["topics"]:
        if f"'data/{topic_path}.json'" not in sw:
            errors.append(f"{topic_path}: нет в списке FILES в sw.js (без него не будет работать офлайн)")

print(f"Всего: {len(seen)} слов, {drills_total[0]} грамматических упражнений")
if errors:
    print(f"\n❌ Найдено проблем: {len(errors)}")
    for e in errors:
        print("  -", e)
    sys.exit(1)
print("✅ Всё в порядке")
