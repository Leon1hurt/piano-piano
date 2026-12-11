"""Проверка текстов для чтения в папке data/texts/.

Запуск из папки проекта:  python3 tools/check-texts.py

Проверяет: у каждого предложения есть перевод, каждое слово текста
находится в словарике текста (gloss) или в общем словаре (dictionary.json),
у каждого вопроса 3 варианта, тема «after» существует, файлы есть в sw.js.
Слова режутся так же, как в приложении (js/ui/reading.js → tokenize).
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TEXTS = ROOT / "data" / "texts"
errors = []

# То же правило, что в reading.js: слово — буквы (с апострофом на конце: l', po', all')
WORD = re.compile(r"[A-Za-zÀ-ÿ]+'?")


def words(sentence):
    return [m.group(0).lower() for m in WORD.finditer(sentence.replace("’", "'"))]


dictionary = json.loads((TEXTS / "dictionary.json").read_text(encoding="utf-8"))["words"]
levels = json.loads((ROOT / "data" / "levels.json").read_text(encoding="utf-8"))
topics = {t for lv in levels["levels"] for t in lv["topics"]}
sw = (ROOT / "sw.js").read_text(encoding="utf-8")
ids = set()
total_texts = total_words = 0

for file in sorted(TEXTS.glob("*.json")):
    if file.name == "dictionary.json":
        continue
    if f"data/texts/{file.name}" not in sw:
        errors.append(f"{file.name}: нет в списке FILES в sw.js")
    pack = json.loads(file.read_text(encoding="utf-8"))
    for text in pack["texts"]:
        tid = text["id"]
        total_texts += 1
        if tid in ids:
            errors.append(f"{tid}: повтор id")
        ids.add(tid)
        for key in ("title", "titleIt", "emoji", "after", "paragraphs", "gloss", "questions"):
            if key not in text:
                errors.append(f"{tid}: нет поля {key}")
        if text.get("after") not in topics:
            errors.append(f"{tid}: тема after={text.get('after')!r} не найдена")
        gloss = text.get("gloss", {})
        used = set()
        for para in text.get("paragraphs", []):
            for s in para:
                if not s.get("it") or not s.get("ru"):
                    errors.append(f"{tid}: предложение без it/ru: {s}")
                    continue
                for w in words(s["it"]):
                    total_words += 1
                    used.add(w)
                    if w not in gloss and w not in dictionary:
                        errors.append(f"{tid}: слова «{w}» нет в словарике — «{s['it']}»")
        for w in gloss:
            if w not in used:
                errors.append(f"{tid}: в словарике лишнее слово «{w}»")
            if w != w.lower():
                errors.append(f"{tid}: ключ словарика не строчными «{w}»")
        for q in text.get("questions", []):
            if len(q.get("opts", [])) != 3 or len(set(q["opts"])) != 3:
                errors.append(f"{tid}: у вопроса «{q.get('q')}» должно быть 3 разных варианта")

if errors:
    print("❌ Найдены ошибки:")
    for e in errors:
        print("  -", e)
    raise SystemExit(1)
print(f"✅ Тексты в порядке: {total_texts} текстов, {total_words} слов, все слова есть в словаре.")
