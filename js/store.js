/* 설정·기록 저장, 해법 데이터 조회, 소리 */
(function () {
  'use strict';
  const App = (window.App = {});
  const Pco = window.Pco;

  App.DEFAULTS = {
    keys: {
      left: ['ArrowLeft'], right: ['ArrowRight'], soft: ['ArrowDown'], hard: ['Space'],
      cw: ['ArrowUp', 'KeyX'], ccw: ['KeyZ'], hold: ['KeyC', 'ShiftLeft'],
      undo: ['Backspace'], retry: ['KeyR'], next: ['KeyN'], flip: ['KeyA'], restart: ['F4'],
    },
    das: 150, arr: 30, soft: 40, gravity: 0,
    mirror: false, ghost: true, sound: true,
    fullSet: false, solvableOnly: true, reviewOnly: false,
    hint: true, stackableOnly: false,
  };
  App.SOFT_INSTANT = 61; // 소프트 드롭 최댓값은 "즉시"

  function load(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v && typeof v === 'object' ? v : fallback;
    } catch { return fallback; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 불가 환경에서도 연습은 된다 */ }
  }

  const saved = load('pco.settings', {});
  App.settings = { ...structuredClone(App.DEFAULTS) };
  for (const [k, v] of Object.entries(saved)) {
    if (k !== 'keys' && k in App.DEFAULTS && typeof v === typeof App.DEFAULTS[k]) App.settings[k] = v;
  }
  for (const a of Object.keys(App.DEFAULTS.keys)) {
    if (Array.isArray(saved.keys?.[a])) App.settings.keys[a] = saved.keys[a].filter((c) => typeof c === 'string').slice(0, 2);
  }
  App.saveSettings = () => save('pco.settings', App.settings);
  App.set = (key, value) => { App.settings[key] = value; App.saveSettings(); };

  // 기록: { normal: { 놓는 순서: {ok, fail, review} }, mirror: {…}, stack: 성공 수 }
  const emptyRecords = () => ({ normal: {}, mirror: {}, stack: 0 });
  // 예전 'pco.records'는 넥스트 기준이라 섞지 않고, 쌓기 횟수만 이어받는다
  App.records = { ...emptyRecords(), ...load('pco.records2', { stack: load('pco.records', {}).stack || 0 }) };
  App.saveRecords = () => save('pco.records2', App.records);
  App.resetRecords = () => { App.records = emptyRecords(); App.saveRecords(); };
  App.mode = () => (App.settings.mirror ? 'mirror' : 'normal');
  App.record = (key) => App.records[App.mode()][key] || { ok: 0, fail: 0, review: false };
  App.updateRecord = (key, change) => {
    App.records[App.mode()][key] = { ...App.record(key), ...change };
    App.saveRecords();
  };

  App.ALL = Pco.allQueues();
  App.data = () => window.PCO_DATA[App.mode()];
  App.ORDERS = Pco.practiceOrders();
  App.core = () => Pco.coreOrders(App.settings.mirror);
  App.orderSolvable = (order) => order in App.data().orders;
  /** SRS만으로는 안 되고 180도 회전이 있어야 풀리는 순서 */
  App.needsFlip = (order) => order in App.data().extra;
  App.solvable = (key) => App.data().queues[key].length > 0;
  App.solvableCount = () => App.ALL.filter(App.solvable).length;

  /** 넥스트 key를 홀드와 함께 푸는 모든 해법 */
  App.solutions = (key) => expand(App.data().queues[key]);
  /** 홀드 없이 order 순서대로 놓는 모든 해법 */
  App.orderSolutions = (order) => (App.orderSolvable(order) || App.needsFlip(order) ? expand([[order, '0000']]) : []);

  /** I부터 놓는 것, 스핀이 적은 것, 홀드가 적은 것 순서로 */
  function expand(entries) {
    const { steps, orders, extra } = App.data();
    const list = [];
    for (const [order, holds] of entries) {
      for (const sol of orders[order] || extra[order]) {
        list.push({
          order,
          holds: [...holds].map((c) => c === '1'),
          steps: sol.map((i) => {
            const [type, r, x, y, ops, kind] = steps[i];
            return { type, r, x, y, ops, kind };
          }),
        });
      }
    }
    const score = (s) => (s.order[0] === 'I' ? 0 : 100) + s.steps.filter((p) => p.kind !== 'drop').length * 10 + s.holds.filter(Boolean).length;
    return list.sort((a, b) => score(a) - score(b));
  }

  // ── 소리: 파일 없이 그 자리에서 만든다 ──
  let audio;
  const SOUNDS = {
    drop: [[150, 0, 0.05]],
    clear: [[440, 0, 0.07], [660, 0.06, 0.1]],
    perfect: [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.3]],
    fail: [[220, 0, 0.12], [165, 0.12, 0.2]],
  };
  App.sound = (name) => {
    if (!App.settings.sound) return;
    try {
      audio = audio || new AudioContext();
      for (const [freq, at, len] of SOUNDS[name]) {
        const t = audio.currentTime + at;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + len);
        osc.connect(gain).connect(audio.destination);
        osc.start(t);
        osc.stop(t + len);
      }
    } catch { /* 소리를 못 내는 환경 */ }
  };

  /** 작은 DOM 도우미 */
  App.el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k === 'html') node.innerHTML = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    node.append(...children.filter((c) => c != null));
    return node;
  };
  App.toggle = (label, key, onchange) => {
    const input = App.el('input', { type: 'checkbox', role: 'switch' });
    input.checked = App.settings[key];
    input.addEventListener('change', () => { App.set(key, input.checked); onchange?.(input.checked); });
    return App.el('label', { class: 'toggle' }, input, App.el('span', {}, label));
  };
})();
