'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const E = require('../js/engine.js');
const Pco = require('../js/pco.js');

const dir = path.join(__dirname, '..', 'data');
const json = fs.readFileSync(path.join(dir, 'solutions.json'), 'utf8');
const data = JSON.parse(json);

test('기준 모양: 방향과 빈칸 16개', () => {
  assert.deepEqual(Pco.SETUP_ROWS, ['ZZ.....LLL', 'TZZ....LOO', 'TTSS...JOO', 'TSS....JJJ']);
  assert.equal(Pco.SETUP_ROWS.join('').split('.').length - 1, 16);
  assert.equal(Pco.setupBoard(false)[0][0], 'T');
});

test('840가지 중 정확히 711가지가 가능 (84.64%)', () => {
  const all = Object.keys(data.normal.queues);
  assert.equal(all.length, 840);
  assert.equal(new Set(all).size, 840);
  const ok = all.filter((q) => data.normal.queues[q].length).length;
  assert.equal(ok, 711);
  assert.equal(((ok / 840) * 100).toFixed(2), '84.64');
});

test('놓는 순서 I→Z→L→I, I→S→Z→L은 해법이 1개씩', () => {
  assert.equal(data.normal.orders.IZLI.length, 1);
  assert.equal(data.normal.orders.ISZL.length, 1);
});

test('넥스트 I,J,L,Z는 불가능', () => assert.equal(data.normal.queues.IJLZ.length, 0));

test('JSON과 file://용 사본의 내용이 같다', () => {
  assert.equal(fs.readFileSync(path.join(dir, 'solutions.js'), 'utf8'), `window.PCO_DATA=${json};\n`);
});

for (const mode of ['normal', 'mirror']) {
  test(`모든 해법을 게임 엔진으로 재생하면 보드가 빈다 (${mode})`, () => {
    const { steps, orders, queues } = data[mode];
    let count = 0;
    for (const [q, list] of Object.entries(queues)) {
      for (const [order, holds] of list) {
        for (const sol of orders[order]) {
          const g = new E.Game({ board: Pco.setupBoard(mode === 'mirror'), hold: 'I', queue: [...q] });
          let last;
          sol.forEach((i, n) => {
            const [type, r, x, y, ops, kind] = steps[i];
            if (holds[n] === '1') assert.ok(g.input('H'));
            assert.equal(g.cur.type, type);
            for (const op of ops) assert.ok(g.input(op), `${q} ${order} ${ops}`);
            const cols = E.pieceCells(g.cur);
            // 하드 드롭 표시는 떨어뜨리기 전 조작만으로 들어가야 한다
            if (kind === 'drop') assert.ok(!/[dD]/.test(ops));
            if (kind === 'spin') assert.ok(/[dD].*[CA]/.test(ops));
            last = g.input('!');
            assert.deepEqual([last.piece.r, last.piece.x, last.piece.y], [r, x, y]);
            assert.equal(last.cells.length, cols.length);
          });
          assert.ok(last.perfect && E.isEmpty(g.board), `${q} ${order}`);
          assert.equal(g.placed, 4);
          count++;
        }
      }
    }
    assert.ok(count > 711);
  });
}

test('연습 문제: 놓는 순서대로 홀드 없이 재생해도 보드가 빈다', () => {
  const all = Pco.allOrders();
  assert.equal(new Set(all).size, all.length);
  for (const mode of ['normal', 'mirror']) {
    const { steps, orders } = data[mode];
    assert.ok(Object.keys(orders).every((o) => all.includes(o)));
    for (const [order, sols] of Object.entries(orders)) {
      for (const sol of sols) {
        const g = new E.Game({ board: Pco.setupBoard(mode === 'mirror'), queue: [...order] });
        for (const i of sol) for (const op of steps[i][4] + '!') assert.ok(g.input(op));
        assert.ok(E.isEmpty(g.board) && g.hold === null, order);
      }
    }
  }
  console.log(`놓는 순서 ${all.length}가지 중 가능 ${Object.keys(data.normal.orders).length}가지`);
});

test('스핀·밀어 넣기 표시는 하드 드롭으로 정말 안 들어가는 자리에만 붙는다', () => {
  for (const mode of ['normal', 'mirror']) {
    const { steps, orders } = data[mode];
    for (const [, sols] of Object.entries(orders)) {
      for (const sol of sols) {
        let b = Pco.setupBoard(mode === 'mirror');
        for (const i of sol) {
          const [type, r, x, y, , kind] = steps[i];
          const want = Pco.cellKey(E.pieceCells({ type, r, x, y }));
          let drop = false;
          for (let rr = 0; rr < 4; rr++) for (let xx = -2; xx < 10; xx++) {
            const p = { type, r: rr, x: xx, y: 16 };
            if (!E.collides(b, p) && Pco.cellKey(E.pieceCells(E.dropped(b, p))) === want) drop = true;
          }
          assert.equal(drop, kind === 'drop');
          b = E.lock(b, { type, r, x, y }).board;
        }
      }
    }
  }
});

test('핵심 문제 31개: 모두 I부터 시작하고 풀 수 있고 재생하면 보드가 빈다', () => {
  for (const mode of ['normal', 'mirror']) {
    const { steps, orders, extra } = data[mode];
    const core = Pco.coreOrders(mode === 'mirror');
    assert.equal(new Set(core).size, 31);
    assert.ok(core.every((o) => o[0] === 'I'));
    // 180도 회전이 있어야 풀리는 것은 두 개뿐
    assert.deepEqual(Object.keys(extra).sort(), mode === 'mirror' ? ['IILT', 'IILZ'] : ['IIJS', 'IIJT']);
    for (const order of core) {
      const sols = orders[order] || extra[order];
      assert.ok(sols.length > 0, order);
      for (const sol of sols) {
        const g = new E.Game({ board: Pco.setupBoard(mode === 'mirror'), queue: [...order] });
        for (const i of sol) for (const op of steps[i][4] + '!') assert.ok(g.input(op));
        assert.ok(E.isEmpty(g.board), order);
      }
      if (extra[order]) assert.ok(sols.every((sol) => sol.some((i) => steps[i][4].includes('F'))));
    }
  }
});

test('I부터 놓는 74가지 순서로 가능한 넥스트 711개 중 710개를 풀 수 있다', () => {
  for (const mode of ['normal', 'mirror']) {
    const { orders, queues } = data[mode];
    const set = new Set(Pco.practiceOrders().filter((o) => orders[o]));
    assert.equal(set.size, 74);
    const left = Object.keys(queues).filter((q) => queues[q].length && !queues[q].some(([o]) => set.has(o)));
    assert.deepEqual(left, [mode === 'mirror' ? 'LSJO' : 'JZLO']);
  }
});

test('연습 화면 배치: 거울 모드는 Jstris 보드와 같고, 채워진 칸은 기준 모양과 같다', () => {
  assert.deepEqual(Pco.practiceRows(true), ['LLL.....SS', 'LOO....SST', 'JOO...ZZTT', 'JJJ....ZZT']);
  assert.deepEqual(Pco.practiceRows(false), ['ZZ.....JJJ', 'TZZ....OOJ', 'TTSS...OOL', 'TSS....LLL']);
  const shape = (rows) => rows.map((r) => r.replace(/[A-Z]/g, 'X'));
  for (const m of [false, true]) assert.deepEqual(shape(Pco.practiceRows(m)), shape(Pco.setupRows(m)));
});
