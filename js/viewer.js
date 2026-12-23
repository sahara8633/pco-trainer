/* 해법 보기: 단계별 그림과 움직임 재생. 모든 경우 보기와 정답 보기가 같이 쓴다. */
(function () {
  'use strict';
  const App = window.App;
  const E = window.PcoEngine;
  const el = App.el;
  const VIEW_ROWS = 8;
  const FLOAT_Y = 4; // 떨어뜨리기 전 미노를 그림 위쪽에 띄워 보여주는 높이

  const OP_NAMES = { L: '왼쪽', R: '오른쪽', C: '시계 회전', A: '반시계 회전', F: '180도 회전', d: '한 칸 내림', D: '바닥까지 내림' };
  const KIND_NAMES = { spin: '스핀', slide: '밀어 넣기' };

  /** 'ARRDC' → [{op, n, text}] 연속된 같은 이동은 묶는다 */
  function groupOps(ops) {
    const out = [];
    for (const op of ops) {
      const prev = out[out.length - 1];
      if (prev && prev.op === op) prev.n++;
      else out.push({ op, n: 1 });
    }
    return out.map((g) => ({ ...g, text: OP_NAMES[g.op] + (g.n > 1 ? ` ${g.n}번` : '') }));
  }

  /** 단계마다 놓기 전·후 보드를 만든다 */
  function expand(solution) {
    let board = App.setupBoard();
    return solution.steps.map((s, i) => {
      const before = board;
      const res = E.lock(board, s);
      board = res.board;
      return { ...s, hold: solution.holds[i], before, cells: res.cells, cleared: res.cleared, after: board, groups: groupOps(s.ops) };
    });
  }

  /** 재생 화면 목록: {html, ms, group} group은 강조할 조작 번호 */
  function framesOf(step) {
    const frames = [];
    let p = E.spawn(step.type);
    const show = (ms, group) => {
      const q = p.y > FLOAT_Y ? { ...p, y: FLOAT_Y } : p;
      frames.push({ html: App.miniBoard(step.before, { rows: VIEW_ROWS, cells: E.pieceCells(q), type: step.type }), ms, group });
    };
    const fall = (group) => {
      for (let n = E.shifted(step.before, p, 0, -1); n; n = E.shifted(step.before, p, 0, -1)) {
        p = n;
        if (p.y < FLOAT_Y) show(60, group);
      }
    };
    show(500, -1);
    step.groups.forEach((g, gi) => {
      for (let i = 0; i < g.n; i++) {
        if (g.op === 'D') { fall(gi); show(350, gi); continue; }
        p = g.op === 'L' ? E.shifted(step.before, p, -1, 0)
          : g.op === 'R' ? E.shifted(step.before, p, 1, 0)
            : g.op === 'd' ? E.shifted(step.before, p, 0, -1)
              : E.rotated(step.before, p, { C: 1, A: -1, F: 2 }[g.op]);
        show('CAF'.includes(g.op) ? 500 : 180, gi);
      }
    });
    fall(step.groups.length);
    frames.push({
      html: App.miniBoard(step.before, { rows: VIEW_ROWS, cells: step.cells, type: step.type, cleared: step.cleared }),
      ms: step.cleared.length ? 650 : 400, group: step.groups.length,
    });
    if (step.cleared.length) frames.push({ html: App.miniBoard(step.after, { rows: VIEW_ROWS }), ms: 400, group: -1 });
    return frames;
  }

  const lineText = (cleared) => `${cleared.map((y) => y + 1).join(', ')}번째 줄 지움`;

  /** container에 해법들을 그린다. stop()으로 재생을 멈춘다. onPractice가 있으면 I부터 놓는 해법에 연습 버튼을 단다.
   * I부터 놓는 해법이 하나도 없는 순서(711개 중 1개)는 있는 그대로 연습한다. */
  App.showSolutions = (container, solutions, onPractice) => {
    let timer = 0;
    const stop = () => clearTimeout(timer);
    if (!solutions.length) {
      container.replaceChildren(el('p', { class: 'empty' },
        '이 순서는 불가능합니다. 어떻게 놓아도 퍼펙트 클리어가 되지 않습니다.'));
      return { stop };
    }

    const screen = el('div', { class: 'screen' });
    const caption = el('p', { class: 'screen-title' });
    const chips = el('ol', { class: 'chips' });
    const replay = el('button', { class: 'btn' }, '재생');
    let queue = [];
    replay.addEventListener('click', () => play(queue));

    function describe(step, n) {
      caption.replaceChildren(`${n + 1}번째 `, el('b', {}, step.type), step.hold ? ' (홀드 후)' : '',
        step.kind === 'drop' ? '' : ` · ${KIND_NAMES[step.kind]}`);
      chips.replaceChildren(...step.groups.map((g) => el('li', {}, g.text)), el('li', {}, '하드 드롭'));
    }

    function play(list) {
      stop();
      queue = list;
      replay.textContent = '다시 재생';
      const frames = list.flatMap(([step, n]) => framesOf(step).map((f) => ({ ...f, step, n })));
      let i = 0;
      let shown = null;
      const next = () => {
        const f = frames[i++];
        if (!f) return;
        if (f.step !== shown) { shown = f.step; describe(f.step, f.n); }
        screen.innerHTML = f.html;
        [...chips.children].forEach((c, k) => c.classList.toggle('on', k === f.group));
        timer = setTimeout(next, f.ms);
      };
      next();
    }

    const cards = solutions.map((sol, si) => {
      const steps = expand(sol);
      const all = steps.map((s, n) => [s, n]);
      return el('li', { class: 'solution' },
        el('div', { class: 'solution-head' },
          el('h3', {}, `해법 ${si + 1}`),
          el('span', { class: 'sum' }, '놓는 순서'),
          el('span', { class: 'order', html: App.tiles(sol.order) }),
          el('button', { class: 'btn small', onclick: () => play(all) }, '전체 재생'),
          onPractice && (sol.order[0] === 'I' || solutions[0].order[0] !== 'I') ? el('button', { class: 'btn small', onclick: () => onPractice(sol.order) }, '이 순서 연습') : null),
        el('ol', { class: 'steps' }, ...steps.map((s, n) => el('li', {},
          el('div', { html: App.miniBoard(s.before, {
            cells: s.cells, type: s.type, cleared: s.cleared, label: `${n + 1}번째로 ${s.type} 놓는 위치`,
          }) }),
          el('p', { class: 'step-title' },
            el('b', {}, `${n + 1}. ${s.type}`),
            s.hold ? el('span', { class: 'tag hold' }, '홀드 후') : null,
            s.kind !== 'drop' ? el('span', { class: 'tag spin' }, KIND_NAMES[s.kind]) : null),
          s.kind !== 'drop' ? el('p', { class: 'ops' }, s.groups.map((g) => g.text).join(' → ')) : null,
          s.cleared.length ? el('p', { class: 'cleared' }, lineText(s.cleared)) : null,
          el('button', { class: 'btn small', onclick: () => play([[s, n]]), 'aria-label': `해법 ${si + 1}의 ${n + 1}번째 재생` }, '재생'),
        ))));
    });

    const first = expand(solutions[0]);
    queue = first.map((s, n) => [s, n]);
    screen.innerHTML = App.miniBoard(first[0].before, { rows: VIEW_ROWS });
    caption.textContent = '재생을 누르면 움직임이 여기에 나옵니다.';

    container.replaceChildren(el('div', { class: 'viewer' },
      el('div', { class: 'player' }, screen, caption, chips, replay),
      el('ol', { class: 'solutions' }, ...cards)));
    return { stop };
  };
})();
