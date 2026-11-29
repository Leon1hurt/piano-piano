// ============ Карточка «Напоминание» в настройках ============
import { pushSupport, pushState, enablePush, setPushTime, disablePush, testPush } from '../push.js';
import { syncCode } from '../sync.js';
import { esc } from './util.js';

const pad = (n) => String(n).padStart(2, '0');

export function renderPushCard(card, { toast }) {
  let busy = '';   // что сейчас делаем (текст на кнопке)
  let error = '';

  function draw() {
    if (!card.isConnected) return;
    const support = pushSupport();
    const state = pushState();
    let body;
    if (support === 'install') {
      body = `<p>Напоминания работают, только когда Piano piano открыт <b>с иконки на экране «Домой»</b>, а не в Safari.</p>`;
    } else if (support === 'unsupported') {
      body = '<p>Этот браузер не умеет присылать уведомления. На iPhone нужен iOS 16.4 или новее.</p>';
    } else if (!state) {
      body = `
        <p>Раз в день, в выбранное время — <b>только если ты сегодня ещё не занимался</b>.</p>
        <label class="setting">
          <span>Время</span>
          <input type="time" id="push-time" class="time-input" value="19:00" step="900">
        </label>
        <button class="btn" id="push-on" ${busy ? 'disabled' : ''}>${busy || 'Включить'}</button>`;
    } else {
      const time = `${pad(state.hour)}:${pad(state.minute)}`;
      body = `
        <p>Каждый день в <b>${time}</b>, если ты ещё не занимался.</p>
        <label class="setting">
          <span>Время</span>
          <input type="time" id="push-time" class="time-input" value="${time}" step="900">
        </label>
        ${syncCode() ? '' : '<p class="muted">Включи синхронизацию выше — тогда напоминание будет знать, что ты уже позанимался (на любом устройстве).</p>'}
        <button class="btn secondary" id="push-test" ${busy ? 'disabled' : ''}>${busy || 'Прислать тестовое'}</button>
        <button class="link-btn" id="push-off">Выключить напоминание</button>`;
    }
    card.innerHTML = `<h2>🔔 Напоминание</h2>${body}${error ? `<p class="form-msg error">${esc(error)}</p>` : ''}`;

    const $ = (id) => card.querySelector(id);
    const readTime = () => {
      const [h, m] = ($('#push-time')?.value || '19:00').split(':').map(Number);
      return [h, m];
    };
    if ($('#push-on')) $('#push-on').onclick = () => run('Включаю…', async () => {
      await enablePush(...readTime());
      toast('🔔 Напоминание включено');
    });
    if ($('#push-test')) $('#push-test').onclick = () => run('Отправляю…', async () => {
      await testPush();
      toast('📨 Отправлено — смотри уведомление');
    });
    if ($('#push-off')) $('#push-off').onclick = () => run('Выключаю…', async () => {
      await disablePush();
      toast('🔕 Напоминание выключено');
    });
    const timeInput = $('#push-time');
    if (timeInput && state) timeInput.onchange = () => run('Сохраняю…', async () => {
      await setPushTime(...readTime());
      toast(`⏰ Буду напоминать в ${timeInput.value}`);
    });
  }

  async function run(label, fn) {
    busy = label;
    error = '';
    draw();
    try {
      await fn();
    } catch (err) {
      error = err.message || 'Ошибка';
    } finally {
      busy = '';
      draw();
    }
  }

  draw();
}
