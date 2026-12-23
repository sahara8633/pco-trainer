/* 840가지 순서의 모든 해법을 계산해 data/에 저장한다. 실행: node tools/build.js */
'use strict';
const fs = require('fs');
const path = require('path');
const Pco = require('../js/pco.js');
const { createSolver, holdOrders, kindOf } = require('./solver.js');

/* 형식
 * steps:  [미노, 방향, x, y, 조작, 종류]        종류는 drop | slide | spin
 * orders: { 놓는 순서: [[step번호 ×4], …] }
 * extra:  orders와 같은 형식. SRS만으로는 못 풀고 180도 회전이 있어야 풀리는 핵심 문제
 * queues: { 넥스트 4개: [[놓는 순서, 홀드 사용], …] }  홀드 사용 "0100" = 2번째 미노 전에 홀드 */
function compute(mirror) {
  const solver = createSolver(Pco.setupBoard(mirror));
  const steps = [];
  const stepIndex = new Map();
  const orders = {};
  const queues = {};
  const indexOf = (p) => {
    const row = [p.type, p.r, p.x, p.y, p.path, kindOf(p.path)];
    const k = row.join();
    if (!stepIndex.has(k)) { stepIndex.set(k, steps.length); steps.push(row); }
    return stepIndex.get(k);
  };
  for (const q of Pco.allQueues()) {
    queues[q] = [];
    for (const [order, holds] of holdOrders('I', q)) {
      if (!(order in orders)) orders[order] = solver.solve(order).map((sol) => sol.map(indexOf));
      if (orders[order].length) queues[q].push([order, holds]);
    }
  }
  for (const o of Object.keys(orders)) if (!orders[o].length) delete orders[o];
  const flipSolver = createSolver(Pco.setupBoard(mirror), { flip: true });
  const extra = {};
  for (const o of Pco.coreOrders(mirror)) {
    if (!orders[o]) extra[o] = flipSolver.solve(o).map((sol) => sol.map(indexOf));
  }
  return { steps, orders, extra, queues };
}

if (require.main === module) {
  const data = { normal: compute(false), mirror: compute(true) };
  const json = JSON.stringify(data);
  const dir = path.join(__dirname, '..', 'data');
  fs.writeFileSync(path.join(dir, 'solutions.json'), json);
  // file://에서는 JSON을 fetch할 수 없어 같은 내용을 스크립트로도 저장한다.
  fs.writeFileSync(path.join(dir, 'solutions.js'), `window.PCO_DATA=${json};\n`);
  for (const [name, d] of Object.entries(data)) {
    const all = Object.keys(d.queues);
    const ok = all.filter((q) => d.queues[q].length).length;
    console.log(`${name}: ${ok}/${all.length} (${((ok / all.length) * 100).toFixed(2)}%)`);
  }
}
module.exports = { compute };
