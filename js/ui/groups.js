// ============ Разделы во вкладке «Повтор» ============
// Карточки помечены data-group="…". После того как вкладка нарисована, собираем их
// в сворачиваемые разделы. Карточки переносятся целиком, поэтому кнопки продолжают работать.
// Какие разделы открыты — запоминаем на этом устройстве.

const KEY = 'aeterna-review-groups';
const GROUPS = [
  { id: 'words', title: '🧠 Слова', hint: 'статистика, прогноз, мои слова, без рук' },
  { id: 'ear', title: '🎧 Слух и речь', hint: 'аудирование, говорение, диалоги, произношение' },
  { id: 'grammar', title: '📐 Грамматика', hint: 'тренажёры и справочник' },
  { id: 'read', title: '📖 Чтение и письмо', hint: 'тексты, перевод, письмо' },
];

function openState() {
  try {
    return { words: true, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { words: true };
  }
}

export function groupCards(root) {
  const open = openState();
  GROUPS.forEach((g) => {
    const cards = [...root.querySelectorAll(`[data-group="${g.id}"]`)];
    if (!cards.length) return;
    const box = document.createElement('details');
    box.className = 'review-group';
    box.open = Boolean(open[g.id]);
    box.innerHTML = `<summary><span><b>${g.title}</b><small>${g.hint}</small></span><i>›</i></summary>`;
    const body = document.createElement('div');
    body.className = 'review-group-body';
    cards.forEach((c) => body.append(c));
    box.append(body);
    root.append(box);
    box.addEventListener('toggle', () => {
      const s = openState();
      s[g.id] = box.open;
      localStorage.setItem(KEY, JSON.stringify(s));
    });
  });
}
