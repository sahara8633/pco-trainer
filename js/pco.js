/* PCO 지식: 기준 모양, 거울 변환, 쌓기 순서 분석 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.Pco = factory(root.PcoEngine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  // 위가 4번째 줄, 아래가 1번째 줄
  const SETUP_ROWS = [
    'ZZ.....LLL',
    'TZZ....LOO',
    'TTSS...JOO',
    'TSS....JJJ',
  ];
  const MIRROR = { S: 'Z', Z: 'S', J: 'L', L: 'J', I: 'I', O: 'O', T: 'T' };
  const mirrorType = (t) => MIRROR[t];
  const mirrorKey = (key) => key.replace(/[A-Z]/g, mirrorType);
  const mirrorRows = (rows) => rows.map((s) => mirrorKey(s.split('').reverse().join('')));
  const setupRows = (mirror) => (mirror ? mirrorRows(SETUP_ROWS) : SETUP_ROWS);
  const setupBoard = (mirror) => E.boardFromRows(setupRows(mirror));

  /** 넥스트 4개의 모든 순서 840가지 */
  function allQueues() {
    const out = [];
    const go = (s) => {
      if (s.length === 4) { out.push(s); return; }
      for (const t of E.TYPES) if (!s.includes(t)) go(s + t);
    };
    go('');
    return out;
  }

  /** 홀드 hold, 넥스트 queue에서 만들 수 있는 놓는 순서 → 홀드 사용 여부("0101").
   * 같은 순서가 여러 방법으로 나오면 홀드를 적게 쓰는 쪽을 남긴다. */
  function holdOrders(hold, queue) {
    const out = new Map();
    const count = (s) => s.split('1').length;
    const go = (h, i, order, holds) => {
      if (i === queue.length) {
        if (!out.has(order) || count(holds) < count(out.get(order))) out.set(order, holds);
        return;
      }
      go(h, i + 1, order + queue[i], holds + '0');
      go(queue[i], i + 1, order + h, holds + '1');
    };
    go(hold, 0, '', '');
    return out;
  }

  /** 홀드 I에서 나올 수 있는 모든 놓는 순서 */
  const allOrders = () => [...new Set(allQueues().flatMap((q) => [...holdOrders('I', q).keys()]))].sort();

  /** 연습에 내는 순서. 6개로 쌓고 남은 I가 7번째 미노이므로 항상 I부터 놓는다 */
  const practiceOrders = () => allOrders().filter((o) => o[0] === 'I');

  // 핵심 문제 31개의 놓는 순서. Jstris 모드 1973(PCO Practice Part 1)의 31개를 같은 차례로 옮기되,
  // I로 시작하지 않던 LITI JITI JIST OIJT는 I를 맨 앞으로 옮겼다(모두 풀 수 있다).
  // 남은 하나 LSOI는 I를 먼저 놓으면 풀 수 없어, 새로 풀리는 넥스트가 가장 많은 IIZL로 바꿨다.
  // 그 모드의 보드는 이 사이트의 거울 모드 방향이라, 기본 방향에서는 미노도 좌우를 바꾼다.
  const CORE_MIRROR = ('ILTI IJTI IJST ITLI ITJS ITJL ITSZ IZJS IJZS ITOI IITS IOJT IZLI IOJI ISJI IJTZ '
    + 'ITSI ITOJ ITLS ITLO ITSO ISOJ IZSL IILZ ILOS IILT ILTS IOJS ILTZ IILO IIZL').split(' ');
  const coreOrders = (mirror) => (mirror ? CORE_MIRROR : CORE_MIRROR.map(mirrorKey));

  // ── 쌓기 ──────────────────────────────────────────────
  // 오른쪽은 J→O→L과 L→O→J의 겉모양이 같다. 칸은 SETUP 문자열에서 뽑는다.
  const RIGHT_ALT = ['.......JJJ', '.......OOJ', '.......OOL', '.......LLL'];

  // 연습 화면의 배치: Jstris 모드의 보드를 좌우로 뒤집은 것. 기준 모양과 채워진 칸은 같고
  // 오른쪽을 L→O→J로 쌓은 색이다. 거울 모드에서는 Jstris와 똑같아진다.
  const PRACTICE_ROWS = SETUP_ROWS.map((s, i) => s.slice(0, 7) + RIGHT_ALT[i].slice(7));
  const practiceRows = (mirror) => (mirror ? mirrorRows(PRACTICE_ROWS) : PRACTICE_ROWS);

  function cellsOf(rows, type) {
    const out = [];
    rows.forEach((s, i) => {
      for (let x = 0; x < E.W; x++) if (s[x] === type) out.push([x, rows.length - 1 - i]);
    });
    return out;
  }
  const cellKey = (cells) => cells.map(([x, y]) => y * E.W + x).sort((a, b) => a - b).join();

  /** side: 순서가 정해진 두 갈래. right는 첫 미노에 따라 두 가지 */
  function stackPlan(mirror) {
    const m = (t) => (mirror ? MIRROR[t] : t);
    const base = setupRows(mirror);
    const alt = mirror ? mirrorRows(RIGHT_ALT) : RIGHT_ALT;
    const targets = (rows, order) => order.map((t) => ({ type: m(t), cells: cellsOf(rows, m(t)) }));
    return {
      fixed: targets(base, ['S', 'T', 'Z']),
      branches: [targets(base, ['J', 'O', 'L']), targets(alt, ['L', 'O', 'J'])],
    };
  }

  const newProgress = () => ({ fixed: 0, branch: -1, free: 0 });
  const progressCount = (s) => s.fixed + s.free;

  /** type을 순서대로 놓을 수 있으면 {next, cells}, 없으면 null */
  function stackStep(plan, s, type) {
    const f = plan.fixed[s.fixed];
    if (f && f.type === type) return { next: { ...s, fixed: s.fixed + 1 }, cells: f.cells };
    if (s.branch < 0) {
      const i = plan.branches.findIndex((b) => b[0].type === type);
      if (i < 0) return null;
      return { next: { ...s, branch: i, free: 1 }, cells: plan.branches[i][0].cells };
    }
    const g = plan.branches[s.branch][s.free];
    if (g && g.type === type) return { next: { ...s, free: s.free + 1 }, cells: g.cells };
    return null;
  }

  // L(엘)만 받침이 있다
  const eun = (t) => t + (t === 'L' ? '은' : '는');
  const eul = (t) => t + (t === 'L' ? '을' : '를');

  /** 지금 type을 놓을 수 없는 이유 */
  function whyNot(plan, s, type) {
    if (type === 'I') return 'I는 홀드에 남겨야 하므로 놓을 수 없습니다';
    const fi = plan.fixed.findIndex((t) => t.type === type);
    if (fi >= 0) {
      if (fi < s.fixed) return `${eun(type)} 이미 놓았습니다`;
      return `${eun(type)} ${plan.fixed[fi - 1].type} 다음에 놓아야 합니다`;
    }
    if (s.branch < 0) {
      return `${eun(type)} ${plan.branches.map((b) => b[0].type).join(' 또는 ')} 다음에 놓아야 합니다`;
    }
    const b = plan.branches[s.branch];
    const bi = b.findIndex((t) => t.type === type);
    if (bi < s.free) return `${eun(type)} 이미 놓았습니다`;
    return `${eun(type)} ${b[bi - 1].type} 다음에 놓아야 합니다`;
  }

  /** 지금 상태에서 끝까지 쌓을 수 있는지 탐색한다.
   * 가능: {ok:true, steps:[{hold, type, cells}], finalHold}
   * 불가능: {ok:false, reason} */
  function analyzeStack(plan, { progress, cur, hold, holdUsed = false, queue }) {
    let worst = null;
    const TOTAL = 6;

    function go(s, c, h, used, qi, steps) {
      if (progressCount(s) === TOTAL) {
        if (h === 'I') return { ok: true, steps, finalHold: false };
        if (c === 'I' && !h && !used) return { ok: true, steps, finalHold: true };
        return null;
      }
      const options = [];
      const place = stackStep(plan, s, c);
      if (place) options.push([false, c, place, h, qi]);
      let other = null;
      if (!used) {
        other = h || queue[qi];
        const swap = other && stackStep(plan, s, other);
        if (swap) options.push([true, other, swap, c, h ? qi : qi + 1]);
      }
      if (!options.length && (!worst || steps.length > worst.steps.length)) {
        worst = { s, c, h, other, used, steps };
      }
      for (const [viaHold, type, r, nh, nq] of options) {
        const found = go(r.next, queue[nq], nh, false, nq + 1,
          steps.concat({ hold: viaHold, type, cells: r.cells }));
        if (found) return found;
      }
      return null;
    }

    const found = go(progress, cur, hold, holdUsed, 0, []);
    if (found) return found;
    if (!worst) return { ok: false, reason: 'I를 홀드에 남길 수 없습니다.' };
    const order = worst.steps.map((x) => x.type).join('→');
    const parts = [order ? `${order}까지 놓으면 다음이 막힙니다.` : '바로 막힙니다.'];
    parts.push(`현재 미노: ${whyNot(plan, worst.s, worst.c)}.`);
    if (worst.used) parts.push('홀드는 이번 미노에서 이미 썼습니다.');
    else if (worst.h) parts.push(`홀드: ${whyNot(plan, worst.s, worst.h)}.`);
    else if (worst.other) parts.push(`${eul(worst.c)} 홀드해도 다음 미노가 막힙니다: ${whyNot(plan, worst.s, worst.other)}.`);
    return { ok: false, reason: parts.join(' ') };
  }

  return {
    SETUP_ROWS, mirrorType, mirrorKey, setupRows, setupBoard, practiceRows, allQueues, holdOrders, allOrders, practiceOrders, coreOrders,
    stackPlan, newProgress, progressCount, stackStep, whyNot, eul, analyzeStack, cellKey,
  };
});
