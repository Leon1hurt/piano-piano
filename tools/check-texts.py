"""Проверка текстов (data/texts/) и диалогов (data/dialogues/).

Запуск из папки проекта:  python3 tools/check-texts.py        (оба языка)
                          python3 tools/check-texts.py de     (только немецкий)
Немецкий лежит в data/de/ (слово — в поле "de", заголовок — "titleDe").

Проверяет: у каждого предложения есть перевод, каждое слово текста
находится в словарике текста (gloss) или в общем словаре (dictionary.json),
у каждого вопроса 3 варианта, тема «after» существует, файлы есть в sw.js.
В диалогах: реплики от известных собеседников, у «моей» роли не меньше 3 реплик.
Слова режутся так же, как в приложении (js/ui/reading.js → tokenize).
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# То же правило, что в reading.js: слово — буквы (с апострофом на конце: l', po', all')
WORD = re.compile(r"[A-Za-zÀ-ÿ]+'?")


def words(sentence):
    return [m.group(0).lower() for m in WORD.finditer(sentence.replace("’", "'"))]


def check(lang):
    """Проверить тексты, диалоги, письмо и итоговые работы одного языка."""
    DATA = ROOT / "data" if lang == "it" else ROOT / "data" / lang
    TEXTS = DATA / "texts"
    W = "it" if lang == "it" else "de"
    T = "titleIt" if lang == "it" else "titleDe"
    PREFIX = "data/" if lang == "it" else f"data/{lang}/"
    ACCENTS = r"[àèéìòù]" if lang == "it" else r"[äöüß]"
    errors = []
    print(f"===== {'Итальянский' if lang == 'it' else 'Немецкий'} =====")
    dictionary = json.loads((TEXTS / "dictionary.json").read_text(encoding="utf-8"))["words"]
    levels = json.loads((DATA / "levels.json").read_text(encoding="utf-8"))
    topics = {t for lv in levels["levels"] for t in lv["topics"]}
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    ids = set()
    total_texts = total_words = 0

    def items():
        """(папка, вещь, список предложений) для всех текстов и диалогов"""
        for folder, key in (("texts", "texts"), ("dialogues", "dialogues")):
            for file in sorted((DATA / folder).glob("*.json")):
                if file.name == "dictionary.json":
                    continue
                if f"{PREFIX}{folder}/{file.name}" not in sw:
                    errors.append(f"{folder}/{file.name}: нет в списке FILES в sw.js")
                pack = json.loads(file.read_text(encoding="utf-8"))
                for item in pack[key]:
                    if key == "texts":
                        yield key, item, [s for para in item.get("paragraphs", []) for s in para]
                    else:
                        yield key, item, item.get("lines", [])


    NEED = {
        "texts": ("title", T, "emoji", "after", "paragraphs", "gloss", "questions"),
        "dialogues": ("title", T, "emoji", "after", "situation", "speakers", "me", "lines", "gloss", "questions"),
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
            if not s.get(W) or not s.get("ru"):
                errors.append(f"{tid}: предложение без {W}/ru: {s}")
                continue
            for w in words(s[W]):
                total_words += 1
                used.add(w)
                if w not in gloss and w not in dictionary:
                    errors.append(f"{tid}: слова «{w}» нет в словарике — «{s[W]}»")
        for w in gloss:
            if w not in used:
                errors.append(f"{tid}: в словарике лишнее слово «{w}»")
            if w != w.lower():
                errors.append(f"{tid}: ключ словарика не строчными «{w}»")
        for q in text.get("questions", []):
            if len(q.get("opts", [])) != 3 or len(set(q["opts"])) != 3:
                errors.append(f"{tid}: у вопроса «{q.get('q')}» должно быть 3 разных варианта")

    # Письмо: поля, тема after, у проверок есть варианты (строчными, без ударений)
    writing = json.loads((DATA / "writing.json").read_text(encoding="utf-8"))["tasks"]
    if f"{PREFIX}writing.json" not in sw:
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
                if w != w.lower() or re.search(ACCENTS, w):
                    errors.append(f"{t['id']}: вариант проверки «{w}» должен быть строчными и без ударений/умлаутов")

    # Итоговые работы: части на месте, у вопросов по 3 разных варианта, проверки письма — строчными без ударений
    exams = json.loads((DATA / "exams.json").read_text(encoding="utf-8"))
    if f"{PREFIX}exams.json" not in sw:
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
                if w != w.lower() or re.search(ACCENTS, w):
                    errors.append(f"итоговая {lv}: вариант проверки «{w}» должен быть строчными и без ударений/умлаутов")
        if len(ex.get("oral", [])) < 3:
            errors.append(f"итоговая {lv}: мало вопросов устного экзамена")

    if errors:
        print("❌ Найдены ошибки:")
        for e in errors:
            print("  -", e)
        return False
    print(f"✅ Всё в порядке: {total_texts} текстов, {total_dialogues} диалогов, {len(writing)} заданий на письмо, {len(exams['exams'])} итоговые работы, {total_words} слов — все есть в словаре.")
    return True


langs = sys.argv[1:] or ["it", "de"]
if not all([check(lang) for lang in langs]):
    raise SystemExit(1)
