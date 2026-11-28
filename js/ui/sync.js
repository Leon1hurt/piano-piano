// ============ Карточка «Синхронизация» в настройках ============
import {
  isConfigured, syncCode, lastSync, syncStatus, syncNow, createCode, joinCode, disconnect,
} from '../sync.js';
import { esc } from './util.js';

export function renderSyncCard(card, { toast }) {
  let joining = false; // открыто ли поле «У меня есть код»
  let busy = false;
  let error = '';

  function when(ts) {
    const d = new Date(ts);
    const isToday = d.toDateString() === new Date().toDateString();
    const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    return isToday ? `сегодня в ${time}` : d.toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  }

  function statusLine() {
    if (busy) return '<p class="sync-status">⏳ Синхронизирую…</p>';
    const s = syncStatus();
    if (s && !s.ok) return `<p class="sync-status bad">⚠️ ${esc(s.error)}. ${lastSync() ? `Последний раз: ${when(lastSync())}.` : ''}</p>`;
    if (lastSync()) return `<p class="sync-status good">✓ Синхронизировано ${when(lastSync())}</p>`;
    return '';
  }

  function draw() {
    if (!card.isConnected) return;
    const code = syncCode();
    let body;
    if (!isConfigured()) {
      body = '<p>Скоро: база для синхронизации ещё настраивается.</p>';
    } else if (code) {
      body = `
        <p>Это устройство синхронизируется по коду:</p>
        <div class="sync-code">${esc(code)}</div>
        <button class="link-btn" id="copy-code">📋 Скопировать код</button>
        ${statusLine()}
        <p class="muted">Чтобы подключить другое устройство: открой там Настройки → «У меня есть код» и введи этот код.
          Храни код как пароль — по нему открывается твой прогресс.</p>
        <button class="btn" id="sync-now" ${busy ? 'disabled' : ''}>Синхронизировать сейчас</button>
        <button class="link-btn" id="disconnect">Отключить на этом устройстве</button>`;
    } else {
      body = `
        <p>Один прогресс на iPhone и Mac. Создай код на одном устройстве и введи его на другом —
           дальше всё обновляется само.</p>
        ${error ? `<p class="form-msg error">${esc(error)}</p>` : ''}
        ${joining ? `
          <label class="field">Код с другого устройства
            <input id="code-input" autocapitalize="characters" autocorrect="off" spellcheck="false"
                   autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX">
          </label>
          <button class="btn" id="join" ${busy ? 'disabled' : ''}>${busy ? 'Подключаю…' : 'Подключить'}</button>
          <button class="btn secondary" id="cancel-join">Отмена</button>
          <p class="muted" style="margin-top:8px">Прогресс этого устройства объединится с прогрессом по коду — ничего не пропадёт.</p>`
        : `
          <button class="btn" id="create" ${busy ? 'disabled' : ''}>${busy ? 'Создаю…' : 'Создать код'}</button>
          <button class="btn secondary" id="have-code">У меня есть код</button>`}`;
    }
    card.innerHTML = `<h2>☁️ Синхронизация</h2>${body}`;

    const on = (id, fn) => { const b = card.querySelector(id); if (b) b.onclick = fn; };
    on('#create', () => run(async () => {
      await createCode();
      toast('☁️ Код создан — прогресс в облаке');
    }));
    on('#have-code', () => { joining = true; error = ''; draw(); card.querySelector('#code-input').focus(); });
    on('#cancel-join', () => { joining = false; error = ''; draw(); });
    on('#join', () => {
      const value = card.querySelector('#code-input').value;
      run(async () => {
        await joinCode(value);
        joining = false;
        toast('☁️ Подключено! Прогресс объединён');
        setTimeout(() => location.reload(), 900); // показать объединённый прогресс на всех экранах
      }, () => {
        const input = card.querySelector('#code-input');
        if (input) input.value = value; // введённое не стираем
      });
    });
    on('#sync-now', () => run(() => syncNow()));
    on('#copy-code', async () => {
      try {
        await navigator.clipboard.writeText(syncCode());
        toast('📋 Код скопирован');
      } catch {
        prompt('Скопируй код:', syncCode());
      }
    });
    on('#disconnect', () => {
      if (confirm('Отключить синхронизацию на этом устройстве?\n\nПрогресс здесь и в облаке останется. Чтобы подключиться снова, понадобится код — сохрани его.')) {
        disconnect();
        draw();
      }
    });
  }

  async function run(fn, afterDraw) {
    busy = true;
    error = '';
    draw();
    afterDraw?.();
    try {
      await fn();
    } catch (err) {
      error = err.message || 'Ошибка';
    } finally {
      busy = false;
      draw();
      afterDraw?.();
    }
  }

  // Статус меняется сам (автосинхронизация) — перерисовываем, пока карточка на экране
  const onStatus = () => {
    if (!card.isConnected) return window.removeEventListener('sync-status', onStatus);
    if (!busy) draw();
  };
  window.addEventListener('sync-status', onStatus);
  draw();
}
