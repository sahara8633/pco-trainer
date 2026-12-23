'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../js/engine.js');

test('모든 방향이 미노 4칸이고 네 번 돌리면 제자리', () => {
  const b = E.emptyBoard();
  for (const t of E.TYPES) {
    for (let r = 0; r < 4; r++) assert.equal(new Set(E.SHAPES[t][r].map(String)).size, 4);
    for (const dir of [1, -1]) {
      const start = { ...E.spawn(t), y: 10 };
      let p = start;
      for (let i = 0; i < 4; i++) p = E.rotated(b, p, dir);
      assert.deepEqual(p, start);
    }
  }
});

test('킥 표: 반대 회전의 오프셋은 부호가 반대', () => {
  for (const table of [E.KICKS, E.KICKS_I]) {
    assert.equal(Object.keys(table).length, 8);
    for (const [k, list] of Object.entries(table)) {
      const back = table[k[1] + k[0]];
      assert.equal(list.length, 5);
      list.forEach(([x, y], i) => assert.ok(x + back[i][0] === 0 && y + back[i][1] === 0, k));
    }
  }
});

test('벽 킥: 벽에 붙은 세로 I가 돌아간다', () => {
  const b = E.emptyBoard();
  const p = { type: 'I', r: 1, x: -2, y: 5 };
  assert.equal(E.collides(b, p), false);
  const q = E.rotated(b, p, 1);
  assert.ok(q);
  assert.equal(Math.min(...E.pieceCells(q).map((c) => c[0])), 0);
});

test('바닥 킥: T 스핀 더블 자리에 들어간다', () => {
  const b = E.boardFromRows(['XX........', 'X...XXXXXX', 'XX.XXXXXXX']);
  const p = { type: 'T', r: 1, x: 1, y: 1 };
  const q = E.rotated(b, { ...p, y: 0 }, 1);
  assert.equal(q.r, 2);
  assert.deepEqual(E.lock(b, q).cleared, [0, 1]);
});

test('줄이 지워지면 위 줄이 내려온다', () => {
  const b = E.boardFromRows(['S.........', 'XXXXXXXXX.', 'Z.........']);
  const res = E.lock(b, { type: 'I', r: 1, x: 7, y: 0 });
  assert.deepEqual(res.cleared, [1]);
  assert.equal(res.board[0][0], 'Z');
  assert.equal(res.board[1][0], 'S');
  assert.equal(res.board[2][9], 'I');
  assert.equal(res.board.length, E.H);
});

test('7-bag: 7개마다 모든 미노가 한 번씩', () => {
  const g = new E.Game();
  let seen = [g.cur.type];
  for (let i = 0; i < 69; i++) { g.board = E.emptyBoard(); g.hardDrop(); seen.push(g.cur.type); }
  for (let i = 0; i < 70; i += 7) assert.equal(new Set(seen.slice(i, i + 7)).size, 7);
});

test('홀드는 미노당 1번', () => {
  const g = new E.Game({ hold: 'I', queue: [...'TSZOJLI'] });
  assert.ok(g.holdPiece());
  assert.deepEqual([g.cur.type, g.hold], ['I', 'T']);
  assert.equal(g.holdPiece(), false);
  g.hardDrop();
  assert.ok(g.holdPiece());
  assert.deepEqual([g.cur.type, g.hold], ['T', 'S']);
});

test('되돌리기는 놓기와 홀드를 하나씩 취소한다', () => {
  const g = new E.Game({ queue: [...'TSZOJLI'] });
  const view = () => JSON.stringify([g.board, g.hold, g.holdUsed, g.queue.slice(0, 5), g.cur, g.placed]);
  const s0 = view(); g.holdPiece();
  const s1 = view(); g.move(1); g.hardDrop();
  g.undo(); assert.equal(view(), s1);
  g.undo(); assert.equal(view(), s0);
  assert.equal(g.undo(), false);
});

test('피네스: 최소 키 수', () => {
  assert.equal(E.finesse('T', 0, 3), 0);   // 나온 자리 그대로
  assert.equal(E.finesse('T', 0, 0), 1);   // 왼쪽 벽까지 밀기
  assert.equal(E.finesse('T', 0, 1), 2);   // 두 번 누르기 또는 밀고 한 칸
  assert.equal(E.finesse('T', 1, 3), 1);   // 회전 한 번
  assert.equal(E.finesse('S', 2, 3), 0);   // 뒤집혀도 떨어지면 같은 모양
  for (const t of E.TYPES) for (let r = 0; r < 4; r++) for (let x = -2; x < 10; x++) {
    if (!E.collides(E.emptyBoard(), { type: t, r, x, y: 10 })) assert.ok(E.finesse(t, r, x) <= 4, `${t}${r}${x}`);
  }
});
