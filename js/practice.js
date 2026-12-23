/* 1. 연습
 * 진행 방식: 미노 4개를 놓을 때마다 보드를 새로 깐다. 퍼클이면 다음 레벨, 아니면 같은 레벨을 다시 한다.
 * 시간과 기록은 레벨이 바뀌어도 이어진다. */
(function () {
  'use strict';
  const App = window.App;
  const E = window.PcoEngine;
  const el = App.el;

  let play, note, stats, count, giveUp, reviewInput, solvableToggle;
  let key = '';        // 놓는 순서 4개. 홀드까지 반영돼 있어 I가 두 번 나올 수 있다
  let level = 0;       // 핵심 문제 중 지금 차례
  let cleared = 0;     // 이번 게임에서 성공한 횟수
  let clean = true;    // 이 레벨에서 실패하거나 정답을 보지 않았는지
  let failed = null;   // 방금 실패한 게임. 바로 되돌리면 이어서 한다
  let viewer = null;

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  /** 핵심 문제를 차례대로 도는 기본 진행인지. 복습과 전체 순서는 무작위로 낸다 */
  const inOrder = () => !App.settings.fullSet && !App.settings.reviewOnly;

  function randomKey() {
    const { fullSet, solvableOnly } = App.settings;
    const pool = (fullSet ? App.ORDERS : App.core())
      .filter((k) => (!fullSet || !solvableOnly || App.orderSolvable(k)) && (!App.settings.reviewOnly || App.record(k).review));
    const others = pool.filter((k) => k !== key);
    return pick(others.length ? others : pool);
  }

  function load(next, message = '') {
    key = next;
    clean = true;
    failed = null;
    begin(message);
  }

  /** 지금 레벨의 보드를 새로 깐다 */
  function begin(message = '') {
    const flip = App.needsFlip(key) ? `이 순서는 180도 회전(${App.settings.keys.flip.map(App.keyName)[0] || '키 없음'})이 필요합니다.` : '';
    note.textContent = [message, flip].filter(Boolean).join(' ');
    play.start(new E.Game({ board: App.setupBoard(), queue: [...key] }), { keep: true });
    renderStats();
  }

  /** 지금 차례의 문제를 낸다 */
  function deal(message = '') {
    if (inOrder()) {
      if (level >= App.core().length) return finishRun();
      return load(App.core()[level], message);
    }
    const next = randomKey();
    if (next) return load(next, message);
    // 복습할 문제가 없으면 옵션을 끄고 일반 문제로 이어 간다
    App.set('reviewOnly', false);
    reviewInput.checked = false;
    return deal('복습할 문제가 없어 일반 문제로 바꿨습니다.');
  }

  function newRun() {
    level = 0;
    cleared = 0;
    play.resetRun();
    deal();
    play.wait([el('strong', {}, 'TASK:'),
      el('span', {}, 'PCO 첫 퍼클 해법을 모두 연습합니다. 홀드는 없습니다. 퍼클을 놓쳐도 다시 시작하지 않아도 됩니다.')]);
  }

  function skip() {
    if (inOrder() && level >= App.core().length) return newRun();
    level++;
    return deal();
  }

  function finishRun() {
    note.textContent = '';
    renderStats();
    play.finish([el('strong', {}, '완료'),
      el('span', {}, `퍼클 ${cleared}번 · ${(play.time / 1000).toFixed(2)}초`),
      el('button', { class: 'btn', onclick: newRun }, '새 게임')]);
  }

  function renderStats() {
    // 지금 내는 문제(I부터 놓는 순서)의 기록만 센다
    const recs = Object.entries(App.records[App.mode()]).filter(([k]) => k[0] === 'I').map(([, r]) => r);
    const sum = (f) => recs.reduce((n, r) => n + f(r), 0);
    stats.textContent = `누적 성공 ${sum((r) => r.ok)} · 실패 ${sum((r) => r.fail)} · 복습할 문제 ${sum((r) => (r.review ? 1 : 0))}`;
    count.textContent = inOrder() ? `${cleared}/${App.core().length}` : cleared;
    solvableToggle.hidden = !App.settings.fullSet;
    giveUp.hidden = !App.settings.fullSet || App.settings.solvableOnly;
  }

  function succeed(message = '') {
    const r = App.record(key);
    App.updateRecord(key, { ok: r.ok + 1, review: clean ? false : r.review });
    cleared++;
    level++;
    deal(message);
  }

  function fail(message = '') {
    const r = App.record(key);
    App.updateRecord(key, { fail: r.fail + 1, review: true });
    clean = false;
    App.sound('fail');
    begin(message);
  }

  function answer() {
    clean = false;
    App.updateRecord(key, { review: true });
    renderStats();
    document.getElementById('answer-title').innerHTML = `정답 <span class="order">${App.tiles(key)}</span>`;
    viewer = App.showSolutions(document.getElementById('answer-body'), App.orderSolutions(key));
    document.getElementById('answer').showModal();
  }

  App.practice = {
    init(root) {
      play = new App.Play(root, {
        onLock(res) {
          if (res.perfect) succeed();
          else if (play.game.placed >= 4) { const g = play.game; fail(); failed = g; }
        },
        onUndoEmpty() {
          if (!failed) return false;
          play.game = failed;
          failed = null;
          return play.game.undo();
        },
        onRetry() { failed = null; if (play.finished) newRun(); else begin(); },
        onNext: skip,
        onRestart: newRun,
        onPrimary: newRun,
      }, { noHold: true, pieces: 4 });
      play.autoTime = true; // 시작하면 조작이 없어도 시간이 간다
      note = el('p', { class: 'note', role: 'status' });
      stats = el('p', { class: 'totals' });
      count = el('b');
      giveUp = el('button', {
        class: 'btn', onclick() {
          if (App.orderSolvable(key)) fail('풀 수 있는 순서입니다.');
          else succeed('맞습니다. 180도 회전 없이는 불가능했습니다.');
        },
      }, '퍼클 불가능');
      const review = App.toggle('틀린 문제만 복습', 'reviewOnly', newRun);
      reviewInput = review.querySelector('input');
      play.buttons.append(
        el('button', { class: 'btn', onclick: answer }, '정답 보기'),
        el('button', { class: 'btn', 'data-settings': true }, '설정'),
        el('button', { class: 'btn', onclick: newRun }, '새 게임'));
      play.info.append(count, el('span', {}, 'PCs'), el('span', { class: 'retry-key' }));
      solvableToggle = App.toggle('풀 수 있는 문제만', 'solvableOnly', newRun);
      play.panel.append(
        el('div', { class: 'row' },
          el('button', { class: 'btn', onclick: () => play.act('undo') }, '되돌리기'),
          el('button', { class: 'btn', onclick: () => play.act('retry') }, '다시하기'),
          el('button', { class: 'btn', onclick: skip }, '다음 문제')),
        App.toggle(`모든 순서로 연습 (${App.ORDERS.filter(App.orderSolvable).length}개)`, 'fullSet', newRun), solvableToggle,
        review, giveUp, stats, note, el('dl', { class: 'keys' }));
      document.getElementById('answer').addEventListener('close', () => viewer?.stop());
      newRun();
    },
    play: () => play,
    /** 다른 탭에서 고른 순서 하나를 바로 연습한다. 핵심 문제면 그 레벨로 옮긴다 */
    load(order) {
      const at = App.core().indexOf(order);
      level = at < 0 ? -1 : at;
      cleared = 0;
      play.resetRun();
      load(order);
    },
    reload: newRun,
    refresh: renderStats,
  };
})();
