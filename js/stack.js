/* 3. 쌓기 연습 */
(function () {
  'use strict';
  const App = window.App;
  const E = window.PcoEngine;
  const Pco = window.Pco;
  const el = App.el;

  let play, note, count, target;
  let plan;
  let bag = [];
  let counted = false; // 되돌렸다 다시 완성해도 기록은 한 번만
  let locks = []; // 놓은 미노들. 되돌리면 game.placed에 맞춰 잘라 낸다

  function newBag() {
    for (;;) {
      const b = E.newBag();
      if (!App.settings.stackableOnly
        || Pco.analyzeStack(plan, { progress: Pco.newProgress(), cur: b[0], hold: null, queue: b.slice(1) }).ok) return b;
    }
  }

  function begin() {
    locks = [];
    counted = false;
    play.start(new E.Game({ queue: bag }));
  }
  function nextBag() {
    bag = newBag();
    begin();
  }

  function say(text, bad = false) {
    note.textContent = text;
    note.classList.toggle('bad', bad);
  }

  /** 지금까지 놓은 것을 기준 순서와 맞춰 본다 */
  function follow() {
    let progress = Pco.newProgress();
    for (const { type, cells } of locks) {
      const step = Pco.stackStep(plan, progress, type);
      if (!step) return { error: `순서가 어긋났습니다. ${Pco.whyNot(plan, progress, type)}.` };
      if (Pco.cellKey(step.cells) !== Pco.cellKey(cells)) {
        return { error: `${Pco.eul(type)} 기준 위치가 아닌 곳에 놓았습니다.` };
      }
      progress = step.next;
    }
    return { progress };
  }

  function update() {
    const g = play.game;
    locks.length = Math.min(locks.length, g.placed);
    play.hint = null;
    play.holdPanel.classList.remove('suggest');
    const { progress, error } = follow();
    if (error) return say(`${error} 되돌리기로 한 수 물릴 수 있습니다.`, true);

    if (Pco.progressCount(progress) === 6 && g.hold === 'I') return complete();
    const r = Pco.analyzeStack(plan, {
      progress, cur: g.cur.type, hold: g.hold, holdUsed: g.holdUsed, queue: g.queue,
    });
    if (!r.ok) {
      return say((locks.length || g.hold ? '여기서는 기준 모양을 완성할 수 없습니다. ' : '이 순서로는 기준 모양을 쌓을 수 없습니다. ') + r.reason, true);
    }
    const step = r.steps[0];
    const holdFirst = step ? step.hold : r.finalHold;
    if (App.settings.hint) {
      if (step) play.hint = { type: step.type, cells: step.cells };
      play.holdPanel.classList.toggle('suggest', holdFirst);
      say(!step ? '마지막으로 I를 홀드하세요.'
        : holdFirst ? `${Pco.eul(g.cur.type)} 홀드하고 ${Pco.eul(step.type)} 놓으세요.` : `${Pco.eul(step.type)} 표시된 곳에 놓으세요.`);
    } else say('이 순서로 쌓을 수 있습니다.');
  }

  function complete() {
    if (play.finished) return;
    if (!counted) { counted = true; App.records.stack++; App.saveRecords(); }
    App.sound('perfect');
    renderStats();
    say('기준 모양을 완성했습니다.');
    const g = play.game;
    const key = [g.cur.type, ...g.queue.slice(0, 3)].join('');
    const next = App.solutions(key)[0];
    play.finish([el('strong', {}, '쌓기 완성'),
      el('span', {}, `${App.settings.keys.hard.map(App.keyName)[0] || 'Enter'}: 새 순서`),
      next ? el('button', { class: 'btn', onclick() { App.practice.load(next.order); App.showTab('practice'); } }, '이어서 퍼클 연습')
        : el('span', {}, '다음 미노로는 퍼클이 불가능합니다')]);
  }

  const renderStats = () => { count.textContent = App.records.stack; };

  function setMirror() {
    plan = Pco.stackPlan(App.settings.mirror);
    const arrow = (steps) => steps.map((s) => s.type).join('→');
    const [a, b] = plan.branches.map(arrow);
    const sides = App.settings.mirror ? ['오른쪽', '왼쪽'] : ['왼쪽', '오른쪽'];
    target.innerHTML = `<h2>기준 모양</h2>${App.miniBoard(Pco.setupBoard(App.settings.mirror), { label: '기준 모양' })}`
      + `<p>${sides[0]}: ${arrow(plan.fixed)}</p><p>${sides[1]}: ${a} 또는 ${b}</p><p>I는 홀드에 남깁니다.</p>`;
  }

  App.stack = {
    init(root) {
      play = new App.Play(root, {
        onLock: (res) => { locks.push({ type: res.piece.type, cells: res.cells }); },
        onChange: update,
        onRetry: begin,
        onNext: nextBag,
        onRestart: nextBag,
        onPrimary: nextBag,
      });
      note = el('p', { class: 'note', role: 'status' });
      count = el('b');
      target = el('div', { class: 'target' });
      play.buttons.append(
        el('button', { class: 'btn', onclick: () => play.act('undo') }, '되돌리기'),
        el('button', { class: 'btn', onclick: begin }, '다시하기'),
        el('button', { class: 'btn', onclick: nextBag }, '새 순서'),
        el('button', { class: 'btn', 'data-settings': true }, '설정'));
      play.info.append(count, el('span', {}, '완성'), el('span', { class: 'retry-key' }));
      play.panel.append(
        App.toggle('놓을 위치 힌트', 'hint', () => { if (!play.finished) play.refresh(); }),
        App.toggle('쌓을 수 있는 순서만', 'stackableOnly', nextBag),
        note, target);
      setMirror();
      renderStats();
      nextBag();
    },
    play: () => play,
    refresh: renderStats,
    reload() { setMirror(); nextBag(); },
  };
})();
