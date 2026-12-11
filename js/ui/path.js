// ============ Экран «Путь»: карта уроков ============
import { loadCourse, topicStatus } from '../content.js';
import { lessonsDone } from '../storage.js';
import { esc } from './util.js';
import { phoneticsBannerHTML } from './phonetics.js';

export async function renderPath(el, { openTopic, openPhonetics }) {
  const course = await loadCourse();
  const phon = await phoneticsBannerHTML();

  el.innerHTML = phon + course.levels
    .map((level) => {
      if (!level.topics.length) {
        return `
          <section class="level-banner locked">
            <div class="level-id">${level.id}</div>
            <div><b>${esc(level.title)}</b><br><small>Уроки появятся заранее — примерно за месяц до этого уровня</small></div>
          </section>`;
      }
      const nodes = level.topics
        .map((t, i) => {
          const status = topicStatus(t);
          const done = Math.min(lessonsDone(t.id), t.lessons.length);
          const pct = Math.round((done / t.lessons.length) * 100);
          return `
            <button class="node ${status} pos-${i % 4}" data-topic="${esc(t.id)}" ${status === 'locked' ? 'aria-disabled="true"' : ''}>
              <span class="node-circle" style="--pct:${pct}%">
                <span class="node-emoji">${status === 'locked' ? '🔒' : t.emoji}</span>
              </span>
              <span class="node-label">${esc(t.title)}<small>${done}/${t.lessons.length}</small></span>
            </button>`;
        })
        .join('');
      return `
        <section class="level-banner">
          <div class="level-id">${level.id}</div>
          <div><b>${esc(level.title)}</b><br><small>${level.topics.length} тем</small></div>
        </section>
        <div class="path">${nodes}</div>`;
    })
    .join('');

  el.querySelector('#open-phonetics').onclick = openPhonetics;

  el.querySelectorAll('.node').forEach((btn) => {
    btn.onclick = () => {
      if (btn.classList.contains('locked')) {
        btn.classList.remove('shake');
        void btn.offsetWidth;
        btn.classList.add('shake');
        return;
      }
      openTopic(btn.dataset.topic);
    };
  });

  // Прокрутить к текущей теме, только если она ниже экрана (иначе не прячем «Занятие дня»)
  const current = el.querySelector('.node.current');
  if (current && current.getBoundingClientRect().bottom > window.innerHeight - 100) {
    current.scrollIntoView({ block: 'center' });
  }
}
