"""Проверка офлайн-кэша в sw.js.

Запуск из папки проекта:  python3 tools/check-sw.py

Если в списке FILES есть файл, которого нет, service worker не установится — и приложение
перестанет работать без интернета, причём молча. А если новый файл забыли добавить в FILES,
без интернета он не откроется. Проверяем оба случая: все файлы из FILES есть на диске,
все js/css и данные из папок есть в FILES.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sw = (ROOT / "sw.js").read_text(encoding="utf-8")

block = re.search(r"const FILES = \[(.*?)\n\];", sw, re.S)
if not block:
    sys.exit("❌ В sw.js не найден список FILES")
files = re.findall(r"'([^']+)'", block.group(1))
listed = set(files)
errors = []

for f in files:
    if f != "./" and not (ROOT / f).is_file():
        errors.append(f"в FILES есть {f}, а такого файла нет")

dups = {f for f in files if files.count(f) > 1}
for f in sorted(dups):
    errors.append(f"{f} записан в FILES дважды")

# Что должно работать без интернета: весь код, стили, данные уроков и иконки
for pattern in ["js/**/*.js", "css/*.css", "data/**/*.json", "icons/*.png"]:
    for p in sorted(ROOT.glob(pattern)):
        rel = p.relative_to(ROOT).as_posix()
        if rel not in listed:
            errors.append(f"{rel} нет в FILES — без интернета не откроется")

if not re.search(r"const VERSION = 'v\d+'", sw):
    errors.append("не найдена строка const VERSION = 'v…'")

if errors:
    print(f"❌ sw.js: проблем {len(errors)}")
    for e in errors:
        print("  -", e)
    sys.exit(1)
print(f"✅ sw.js в порядке: {len(files)} файлов в офлайн-кэше, все на месте")
