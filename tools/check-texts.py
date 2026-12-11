"""Проверка текстов (data/texts/) и диалогов (data/dialogues/).

Запуск из папки проекта:  python3 tools/check-texts.py

Проверяет: у каждого предложения есть перевод, каждое слово текста
находится в словарике текста (gloss) или в общем словаре (dictionary.json),
у каждого вопроса 3 варианта, тема «after» существует, файлы есть в sw.js.
В диалогах: реплики от известных собеседников, у «моей» роли не меньше 3 реплик.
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

def items():
    """(папка, вещь, список предложений) для всех текстов и диалогов"""
    for folder, key in (("texts", "texts"), ("dialogues", "dialogues")):
        for file in sorted((ROOT / "data" / folder).glob("*.json")):
            if file.name == "dictionary.json":
                continue
            if f"data/{folder}/{file.name}" not in sw:
                errors.append(f"{folder}/{file.name}: нет в списке FILES в sw.js")
            pack = json.loads(file.read_text(encoding="utf-8"))
            for item in pack[key]:
                if key == "texts":
                    yield key, item, [s for para in item.get("paragraphs", []) for s in para]
                else:
                    yield key, item, item.get("lines", [])


NEED = {
    "texts": ("title", "titleIt", "emoji", "after", "paragraphs", "gloss", "questions"),
    "dialogues": ("title", "titleIt", "emoji", "after", "situation", "speakers", "me", "lines", "gloss", "questions"),
}
total_dialogues = 0

for kind, text, sentences in items():
    tid = text["id"]
    if kind == "texts":
        total_texts += 1
    else:
        total_dialogues += 1
        sp = text.get("speakers", {})
        if text.get("me") not in sp:
            errors.append(f"{tid}: роль me={text.get('me')!r} не среди собеседников")
        for line in sentences:
            if line.get("who") not in sp:
                errors.append(f"{tid}: реплика от неизвестного собеседника: {line}")
        if sum(1 for l in sentences if l.get("who") == text.get("me")) < 3:
            errors.append(f"{tid}: у моей роли меньше 3 реплик — не из чего делать варианты")
    if tid in ids:
        errors.append(f"{tid}: повтор id")
    ids.add(tid)
    for key in NEED[kind]:
        if key not in text:
            errors.append(f"{tid}: нет поля {key}")
    if text.get("after") not in topics:
        errors.append(f"{tid}: тема after={text.get('after')!r} не найдена")
    gloss = text.get("gloss", {})
    used = set()
    for s in sentences:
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

# Письмо: поля, тема after, у проверок есть варианты (строчными, без ударений)
writing = json.loads((ROOT / "data" / "writing.json").read_text(encoding="utf-8"))["tasks"]
if "data/writing.json" not in sw:
    errors.append("writing.json: нет в списке FILES в sw.js")
for t in writing:
    for key in ("id", "level", "after", "emoji", "title", "task", "plan", "phrases", "words", "check"):
        if key not in t:
            errors.append(f"{t.get('id')}: нет поля {key}")
    if t.get("after") not in topics:
        errors.append(f"{t.get('id')}: тема after={t.get('after')!r} не найдена")
    if t["id"] in ids:
        errors.append(f"{t['id']}: повтор id")
    ids.add(t["id"])
    for c in t.get("check", []):
        for w in c.get("any", []):
            if w != w.lower() or re.search(r"[àèéìòù]", w):
                errors.append(f"{t['id']}: вариант проверки «{w}» должен быть строчными и без ударений")

# Итоговые работы: части на месте, у вопросов по 3 разных варианта, проверки письма — строчными без ударений
exams = json.loads((ROOT / "data" / "exams.json").read_text(encoding="utf-8"))
if "data/exams.json" not in sw:
    errors.append("exams.json: нет в списке FILES в sw.js")
level_ids = {lv["id"] for lv in levels["levels"]}
for ex in exams["exams"]:
    lv = ex.get("level")
    if lv not in level_ids:
        errors.append(f"итоговая {lv}: нет такого уровня")
    qs = ex.get("grammar", []) + ex.get("reading", {}).get("questions", []) + ex.get("listening", {}).get("questions", [])
    for q in qs:
        if len(q.get("opts", [])) != 3 or len(set(q["opts"])) != 3:
            errors.append(f"итоговая {lv}: у вопроса «{q.get('q')}» должно быть 3 разных варианта")
    for key in ("text",):
        if not ex.get("reading", {}).get(key) or not ex.get("listening", {}).get(key):
            errors.append(f"итоговая {lv}: нет текста для чтения или аудирования")
    for c in ex.get("writing", {}).get("check", []):
        for w in c.get("any", []):
            if w != w.lower() or re.search(r"[àèéìòù]", w):
                errors.append(f"итоговая {lv}: вариант проверки «{w}» должен быть строчными и без ударений")
    if len(ex.get("oral", [])) < 3:
        errors.append(f"итоговая {lv}: мало вопросов устного экзамена")

if errors:
    print("❌ Найдены ошибки:")
    for e in errors:
        print("  -", e)
    raise SystemExit(1)
print(f"✅ Всё в порядке: {total_texts} текстов, {total_dialogues} диалогов, {len(writing)} заданий на письмо, {len(exams['exams'])} итоговые работы, {total_words} слов — все есть в словаре.")
