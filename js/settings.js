/* 설정 창 */
(function () {
  'use strict';
  const App = window.App;
  const el = App.el;
  let body;
  let waiting = null; // {action, slot} 새 키를 기다리는 칸

  function slider(label, key, min, max, step, format) {
    const out = el('output', {}, format(App.settings[key]));
    const input = el('input', { type: 'range', min, max, step, id: `set-${key}` });
    input.value = App.settings[key];
    input.addEventListener('input', () => {
      App.set(key, Number(input.value));
      out.textContent = format(App.settings[key]);
    });
    return el('div', { class: 'slider' }, el('label', { for: `set-${key}` }, label), input, out);
  }

  function keyTable() {
    return el('div', { class: 'key-table' }, ...Object.entries(App.ACTIONS).map(([action, name]) => el('div', { class: 'key-row' },
      el('span', {}, name),
      ...[0, 1].map((slot) => {
        const code = App.settings.keys[action][slot];
        const on = waiting?.action === action && waiting.slot === slot;
        return el('button', {
          class: `key${on ? ' on' : ''}`, 'data-slot': `${action}${slot}`, 'aria-label': `${name} 키 ${slot + 1}: ${code ? App.keyName(code) : '없음'}`,
          onclick() { waiting = { action, slot }; render(`${action}${slot}`); },
        }, on ? '키를 누르세요' : code ? App.keyName(code) : '없음');
      }))));
  }

  const TABS = {
    컨트롤: () => [
      el('h3', {}, '게임 컨트롤'),
      el('p', { class: 'help' }, '칸을 클릭하고 원하는 키를 누르세요. Esc는 취소, Delete는 비우기입니다.'),
      keyTable(),
      el('p', { class: 'help' }, 'Ctrl+Z는 항상 되돌리기입니다.'),
    ],
    '게임 설정': () => [
      el('h3', {}, '게임 설정'),
      slider('DAS (반복 시작)', 'das', 0, 400, 5, (v) => `${v}ms`),
      slider('ARR (반복 간격)', 'arr', 0, 100, 1, (v) => (v ? `${v}ms` : '즉시')),
      slider('소프트 드롭 속도', 'soft', 5, App.SOFT_INSTANT, 1, (v) => (v >= App.SOFT_INSTANT ? '즉시' : `초당 ${v}칸`)),
      slider('중력', 'gravity', 0, 20, 0.5, (v) => (v ? `초당 ${v}칸` : '없음')),
      App.toggle('거울 모드 (좌우 반전)', 'mirror', () => App.reloadAll()),
      App.toggle('고스트 표시', 'ghost', () => App.activePlay?.draw()),
    ],
    소리: () => [el('h3', {}, '소리'), App.toggle('소리 켜기', 'sound')],
    기록: () => [
      el('h3', {}, '연습 기록'),
      el('p', { class: 'help' }, '성공, 실패, 복습 기록을 모두 지웁니다.'),
      el('button', {
        class: 'btn', onclick() {
          if (!confirm('모든 연습 기록을 지울까요? 되돌릴 수 없습니다.')) return;
          App.resetRecords();
          App.refreshAll();
        },
      }, '기록 지우기'),
    ],
  };
  let tab = '컨트롤';

  function render(focusSlot) {
    document.getElementById('settings-tabs').replaceChildren(...Object.keys(TABS).map((name) => el('button', {
      class: 'btn', 'aria-pressed': String(name === tab), onclick() { waiting = null; tab = name; render(); },
    }, name)));
    body.replaceChildren(...TABS[tab]());
    if (focusSlot) body.querySelector(`[data-slot="${focusSlot}"]`)?.focus();
  }

  function assign(code) {
    const { action, slot } = waiting;
    const keys = App.settings.keys;
    if (code) for (const a of Object.keys(keys)) keys[a] = keys[a].filter((c, i) => c !== code || (a === action && i === slot));
    const next = keys[action].slice();
    if (code) next[Math.min(slot, next.length)] = code;
    else next.splice(slot, 1);
    keys[action] = next;
    waiting = null;
    App.saveSettings();
    App.renderKeys();
    render(`${action}${slot}`);
  }

  // 키 지정 중에는 창 닫기나 버튼 누르기보다 먼저 받는다
  window.addEventListener('keydown', (e) => {
    if (!waiting) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') { const f = waiting; waiting = null; render(`${f.action}${f.slot}`); }
    else assign(e.code === 'Delete' ? null : e.code);
  }, true);

  App.renderKeys = () => {
    const show = ['left', 'right', 'soft', 'hard', 'cw', 'ccw', 'flip', 'undo', 'retry', 'next', 'restart']; // 연습에는 홀드가 없다
    for (const dl of document.querySelectorAll('.keys')) {
      dl.innerHTML = show.map((a) => `<dt>${App.ACTIONS[a]}</dt><dd>${App.settings.keys[a].map(App.keyName).join(', ') || '없음'}</dd>`).join('');
    }
  };

  const renderKeys = App.renderKeys;
  App.renderKeys = () => {
    renderKeys();
    const key = App.settings.keys.restart.map(App.keyName)[0];
    for (const n of document.querySelectorAll('.retry-key')) n.textContent = key ? `${key}로 재시작` : '';
  };

  App.initSettings = () => {
    const dialog = document.getElementById('settings');
    body = document.getElementById('settings-body');
    for (const b of document.querySelectorAll('[data-settings]')) {
      b.addEventListener('click', () => { waiting = null; render(); dialog.showModal(); });
    }
    document.getElementById('settings-reset').addEventListener('click', () => {
      if (!confirm('모든 설정을 기본값으로 되돌릴까요?')) return;
      App.settings = structuredClone(App.DEFAULTS);
      App.saveSettings();
      // 화면 곳곳의 토글까지 기본값으로 맞추려면 새로 여는 것이 가장 확실하다
      location.reload();
    });
    dialog.addEventListener('close', () => { waiting = null; });
    App.renderKeys();
  };
})();
