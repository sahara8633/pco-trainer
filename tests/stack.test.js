'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');
const Pco = require('../js/pco.js');
const { placements, kindOf } = require('../tools/solver.js');

function permutations(list) {
  if (list.length < 2) return [list];
  return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((p) => [x, ...p]));
}
const bags = permutations(E.TYPES);

/** 분석 코드와 따로 만든 확인용: 홀드 선택을 전부 해 보고 순서 조건만 본다 */
function bruteForce(bag, left, rights) {
  const inOrder = (s, o) => [...s].filter((c) => o.includes(c)).join('') === o;
  const go = (i, hold, out) => {
    if (i === bag.length) {
      return hold === 'I' && out.length === 6 && inOrder(out, left) && rights.some((r) => inOrder(out, r));
    }
    return go(i + 1, hold, out + bag[i]) || go(i + 1, bag[i], out + (hold || ''));
  };
  return go(0, null, '');
}

for (const mirror of [false, true]) {
  const name = mirror ? '거울' : '기본';
  const plan = Pco.stackPlan(mirror);
  const start = (bag) => ({ progress: Pco.newProgress(), cur: bag[0], hold: null, queue: bag.slice(1) });

  test(`쌓기 가능 판정이 전수 조사와 같다 (${name})`, () => {
    const left = mirror ? 'ZTS' : 'STZ';
    const rights = mirror ? ['LOJ', 'JOL'] : ['JOL', 'LOJ'];
    let ok = 0;
    for (const bag of bags) {
      const r = Pco.analyzeStack(plan, start(bag));
      assert.equal(r.ok, bruteForce(bag, left, rights), bag.join(''));
      if (r.ok) ok++;
      else assert.ok(r.reason.length > 10 && !/undefined|null/.test(r.reason), r.reason);
    }
    assert.ok(ok > 0 && ok < 5040);
    console.log(`쌓을 수 있는 순서 (${name}): ${ok}/5040`);
  });

  test(`안내대로 하드 드롭만 하면 기준 모양이 되고 I가 홀드에 남는다 (${name})`, () => {
    const filled = (b) => b.map((row) => row.map((c) => (c ? 1 : 0)).join('')).join('/');
    const goal = filled(Pco.setupBoard(mirror));
    const memo = new Map();
    for (const bag of bags) {
      const r = Pco.analyzeStack(plan, start(bag));
      if (!r.ok) continue;
      const g = new E.Game({ queue: bag });
      for (const s of r.steps) {
        if (s.hold) assert.ok(g.holdPiece());
        assert.equal(g.cur.type, s.type);
        const k = filled(g.board) + s.type;
        if (!memo.has(k)) memo.set(k, placements(g.board, s.type, 4));
        const p = memo.get(k).find((c) => Pco.cellKey(c.cells) === Pco.cellKey(s.cells));
        assert.ok(p && kindOf(p.path) === 'drop', bag.join('') + s.type);
        for (const op of p.path) assert.ok(g.input(op));
        g.hardDrop();
      }
      if (r.finalHold) assert.ok(g.holdPiece());
      assert.equal(filled(g.board), goal);
      assert.equal(g.hold, 'I');
    }
  });
}
