"""Заготовка новой темы — одной командой.

Запуск из папки проекта:
    python3 tools/new-topic.py <язык> <уровень> <слаг> "<название по-русски>" "<название на языке>" <эмодзи>

Например:
    python3 tools/new-topic.py de b1 arbeit "Работа" "Die Arbeit" 💼
    python3 tools/new-topic.py it b1 lavoro "Работа" "Il lavoro" 💼

Что делает:
  1. создаёт файл темы с номером по порядку (data/de/b1/51-arbeit.json) — заготовку с «…»;
  2. дописывает тему в конец уровня в levels.json своего языка;
  3. вписывает файл в офлайн-кэш (FILES в sw.js) и поднимает VERSION.
Потом заполни «…» в файле (слова, грамматику, сценку) и запусти
    python3 tools/check-content.py
— пока где-то остались «…», проверка не пройдёт: так недописанная тема не уедет на сайт.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

if len(sys.argv) != 7:
    sys.exit(__doc__)
lang, level, slug, title, title_lang, emoji = sys.argv[1:]
if lang not in ("it", "de"):
    sys.exit("❌ Язык — it или de")
level = level.lower()
if not re.fullmatch(r"[abc][0-2]", level):
    sys.exit("❌ Уровень — a0, a1, a2, b1, b2 или c1")
if not re.fullmatch(r"[a-z0-9-]+", slug):
    sys.exit("❌ Слаг — латиница, цифры и дефис, например: arbeit, tempo-libero")

data = ROOT / "data" if lang == "it" else ROOT / "data" / "de"
levels_path = data / "levels.json"
levels = json.loads(levels_path.read_text(encoding="utf-8"))
lvl = next((l for l in levels["levels"] if l["id"].lower() == level), None)
if lvl is None:
    sys.exit(f"❌ Уровня {level.upper()} нет в {levels_path.relative_to(ROOT)}")

# Номер по порядку — следующий после самого большого в этом языке
numbers = [int(m.group(1)) for l in levels["levels"] for t in l["topics"] if (m := re.search(r"/(\d+)-", t))]
num = max(numbers, default=0) + 1
topic_id = f"{level}/{num:02d}-{slug}"
path = data / f"{topic_id}.json"
if any(t.endswith(f"-{slug}") for l in levels["levels"] for t in l["topics"]):
    sys.exit(f"❌ Тема со слагом «{slug}» уже есть")

word = "de" if lang == "de" else "it"
title_key = "titleDe" if lang == "de" else "titleIt"
topic = {
    "id": topic_id,
    "title": title,
    title_key: title_lang,
    "emoji": emoji,
    "talk": {"role": "…", "scene": "…", "tasks": ["…", "…", "…"]},
    "grammar": {
        "title": "…",
        "text": ["…"],
        "table": {"head": ["…", "…"], "rows": [["…", "…"]]},
        "drills": [{"q": "… ___ …", "a": "…", "opts": ["…", "…", "…", "…"], "ru": "…", "hint": "…"}],
    },
    # 6 слов = 1 урок (lessonSize в levels.json). Обычно в теме 18–30 слов.
    "words": [{word: "…", "ru": "…", "ex": "…", "exRu": "…"} for _ in range(6)],
}
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(json.dumps(topic, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

# levels.json дописываем как текст, чтобы не сломать ручную разметку файла
text = levels_path.read_text(encoding="utf-8")
m = re.search(rf'"id":\s*"{lvl["id"]}".*?"topics":\s*\[(.*?)\]', text, re.S)
inner = m.group(1)
if inner.strip():
    new_inner = inner.rstrip() + f', "{topic_id}"' + inner[len(inner.rstrip()):]
else:
    new_inner = f'"{topic_id}"'
text = text[: m.start(1)] + new_inner + text[m.end(1):]
levels_path.write_text(text, encoding="utf-8")
assert topic_id in json.loads(text)[ "levels"][levels["levels"].index(lvl)]["topics"], "levels.json не дописался"

# sw.js: после последней темы этого языка, иначе — в конец FILES
sw_path = ROOT / "sw.js"
sw = sw_path.read_text(encoding="utf-8")
rel = path.relative_to(ROOT).as_posix()
prefix = "data/de/" if lang == "de" else "data/"
topic_lines = [m for m in re.finditer(rf"^  '{re.escape(prefix)}[abc][0-2]/[^']+',\n", sw, re.M)]
if topic_lines:
    at = topic_lines[-1].end()
else:
    at = sw.index("\n];") + 1
sw = sw[:at] + f"  '{rel}',\n" + sw[at:]
sw = re.sub(r"const VERSION = 'v(\d+)'", lambda m: f"const VERSION = 'v{int(m.group(1)) + 1}'", sw, count=1)
sw_path.write_text(sw, encoding="utf-8")

print(f"✅ Заготовка готова: {rel}")
print(f"   тема {topic_id} добавлена в {levels_path.relative_to(ROOT)} и в sw.js")
print("   Теперь замени все «…» на настоящий текст и запусти: python3 tools/check-content.py")
