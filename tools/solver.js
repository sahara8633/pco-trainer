/* 해법 탐색. 엔진의 이동·회전 함수만 써서 실제로 갈 수 있는 자리만 찾는다. */
'use strict';
const E = require('../js/engine.js');
const { cellKey, holdOrders } = require('../js/pco.js');

const occupancy = (b) => b.slice(0, 4).map((r) => r.map((c) => (c ? 1 : 0)).join('')).join('/');
const SPAWN_FREE_Y = 4; // 이 높이 이상에서는 쌓인 블록과 닿지 않는다

/** 떨어뜨리기 전 조작은 회전 먼저, 이동 나중으로 정리한다(빈 공간이라 결과가 같다). */
function tidy(path) {
  const i = path.search(/[dD]/);
  const head = i < 0 ? path : path.slice(0, i);
  const tail = i < 0 ? '' : path.slice(i);
  return head.replace(/[LR]/g, '') + head.replace(/[CAF]/g, '') + tail;
}

/** 높이 limit 안에 완전히 들어가는 모든 자리와 가장 쉬운 조작. flip이면 180도 회전도 쓴다 */
function placements(board, type, limit, flip = false) {
  const start = E.spawn(type);
  const id = (p) => `${p.r},${p.x},${p.y}`;
  const best = new Map([[id(start), { p: start, cost: 0, path: '' }]]);
  const buckets = [[start]];
  const found = new Map();

  for (let cost = 0; cost < buckets.length; cost++) {
    for (const p of buckets[cost] || []) {
      const node = best.get(id(p));
      if (node.cost !== cost || node.done) continue;
      node.done = true;

      const low = p.y < start.y;
      const rest = E.dropped(board, p);
      // 하드 드롭으로 끝내기. 비용순이므로 처음 찾은 것이 가장 쉽다.
      const cells = E.pieceCells(rest);
      if (cells.every(([, y]) => y < limit)) {
        const key = cellKey(cells);
        if (!found.has(key)) {
          found.set(key, { type, r: rest.r, x: rest.x, y: rest.y, path: tidy(node.path), cells });
        }
      }

      const push = (q, op, c) => {
        if (!q) return;
        const k = id(q);
        const total = cost + c;
        const old = best.get(k);
        if (old && old.cost <= total) return;
        best.set(k, { p: q, cost: total, path: node.path + op });
        (buckets[total] = buckets[total] || []).push(q);
      };
      // 바닥까지 내리기보다 한 칸씩 멈추기가 어렵고, 내린 뒤의 회전은 이동보다 어렵다.
      push(E.shifted(board, p, -1, 0), 'L', 1);
      push(E.shifted(board, p, 1, 0), 'R', 1);
      if (type !== 'O') {
        push(E.rotated(board, p, 1), 'C', low ? 3 : 1);
        push(E.rotated(board, p, -1), 'A', low ? 3 : 1);
        if (flip) push(E.rotated(board, p, 2), 'F', low ? 4 : 3);
      }
      push(rest, 'D', 20);
      push(E.shifted(board, p, 0, -1), 'd', p.y > SPAWN_FREE_Y ? 25 : 30);
    }
  }
  return [...found.values()];
}

/** 하드 드롭 / 밀어 넣기(회전 없이 옆으로) / 스핀 */
function kindOf(path) {
  const i = path.search(/[dD]/);
  if (i < 0) return 'drop';
  return /[CAF]/.test(path.slice(i)) ? 'spin' : 'slide';
}

function createSolver(setup, { flip = false } = {}) {
  const placeMemo = new Map();
  const solveMemo = new Map();

  function placementsFor(board, type, limit) {
    const k = occupancy(board) + type;
    if (!placeMemo.has(k)) placeMemo.set(k, placements(board, type, limit, flip));
    return placeMemo.get(k);
  }

  /** order 순서대로 놓아 보드를 비우는 모든 방법 */
  function solve(board, order, limit) {
    if (!order) return E.isEmpty(board) ? [[]] : [];
    const k = occupancy(board) + order;
    if (solveMemo.has(k)) return solveMemo.get(k);
    const out = [];
    for (const p of placementsFor(board, order[0], limit)) {
      const res = E.lock(board, p);
      for (const rest of solve(res.board, order.slice(1), limit - res.cleared.length)) {
        out.push([p, ...rest]);
      }
    }
    solveMemo.set(k, out);
    return out;
  }

  return { solve: (order) => solve(setup, order, 4) };
}

module.exports = { createSolver, holdOrders, placements, kindOf };
