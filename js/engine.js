/* 게임 엔진: 화면과 무관한 순수 규칙 코드. 브라우저와 Node에서 같이 쓴다.
 * 좌표는 왼쪽 아래가 (0,0)이고 y는 위로 증가한다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PcoEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 10;
  const H = 24;          // 숨은 줄 4개 포함
  const VISIBLE = 20;
  const TYPES = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

  const BASE = {
    I: [[0, 2], [1, 2], [2, 2], [3, 2]],
    J: [[0, 2], [0, 1], [1, 1], [2, 1]],
    L: [[2, 2], [0, 1], [1, 1], [2, 1]],
    O: [[1, 1], [2, 1], [1, 2], [2, 2]],
    S: [[0, 1], [1, 1], [1, 2], [2, 2]],
    T: [[1, 2], [0, 1], [1, 1], [2, 1]],
    Z: [[0, 2], [1, 2], [1, 1], [2, 1]],
  };

  const SHAPES = {};
  for (const t of TYPES) {
    const n = t === 'I' ? 4 : 3;
    SHAPES[t] = [BASE[t]];
    for (let r = 1; r < 4; r++) {
      SHAPES[t].push(t === 'O' ? BASE.O : SHAPES[t][r - 1].map(([x, y]) => [y, n - 1 - x]));
    }
  }

  // SRS 킥. 키는 "이전 방향 + 다음 방향" (0 기본, 1 오른쪽, 2 뒤집힘, 3 왼쪽)
  const toRight = [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]];
  const fromRight = [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]];
  const toLeft = [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]];
  const fromLeft = [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]];
  const KICKS = {
    '01': toRight, '21': toRight, '10': fromRight, '12': fromRight,
    '03': toLeft, '23': toLeft, '30': fromLeft, '32': fromLeft,
  };
  const iA = [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]];
  const iB = [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]];
  const iC = [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]];
  const iD = [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]];
  const KICKS_I = {
    '01': iA, '32': iA, '10': iB, '23': iB,
    '12': iC, '03': iC, '21': iD, '30': iD,
  };

  const emptyRow = () => new Array(W).fill('');
  const emptyBoard = () => Array.from({ length: H }, emptyRow);
  const cloneBoard = (b) => b.map((row) => row.slice());

  /** 위 줄부터 적은 문자열 배열을 보드로 바꾼다. 점은 빈칸. */
  function boardFromRows(rows) {
    const b = emptyBoard();
    rows.forEach((s, i) => {
      const y = rows.length - 1 - i;
      for (let x = 0; x < W; x++) if (s[x] !== '.') b[y][x] = s[x];
    });
    return b;
  }

  const isEmpty = (b) => b.every((row) => row.every((c) => !c));

  function pieceCells(p) {
    return SHAPES[p.type][p.r].map(([x, y]) => [x + p.x, y + p.y]);
  }

  function collides(b, p) {
    for (const [sx, sy] of SHAPES[p.type][p.r]) {
      const x = sx + p.x;
      const y = sy + p.y;
      if (x < 0 || x >= W || y < 0) return true;
      if (y < H && b[y][x]) return true;
    }
    return false;
  }

  function spawn(type) {
    return { type, r: 0, x: 3, y: type === 'I' ? VISIBLE - 4 : VISIBLE - 3 };
  }

  function shifted(b, p, dx, dy) {
    const q = { type: p.type, r: p.r, x: p.x + dx, y: p.y + dy };
    return collides(b, q) ? null : q;
  }

  /** dir: 1 시계, -1 반시계, 2 180도(SRS에 없는 추가 조작이라 킥이 없다). 못 돌면 null */
  function rotated(b, p, dir) {
    if (p.type === 'O') return p;
    const to = (p.r + dir + 4) % 4;
    if (dir === 2) {
      const q = { ...p, r: to };
      return collides(b, q) ? null : q;
    }
    const table = (p.type === 'I' ? KICKS_I : KICKS)['' + p.r + to];
    for (const [dx, dy] of table) {
      const q = { type: p.type, r: to, x: p.x + dx, y: p.y + dy };
      if (!collides(b, q)) return q;
    }
    return null;
  }

  function dropped(b, p) {
    let q = p;
    for (let n = shifted(b, q, 0, -1); n; n = shifted(b, q, 0, -1)) q = n;
    return q;
  }

  /** 미노를 굳히고 줄을 지운 새 보드를 돌려준다. */
  function lock(b, p) {
    const board = cloneBoard(b);
    const cells = pieceCells(p);
    for (const [x, y] of cells) if (y < H) board[y][x] = p.type;
    const cleared = [];
    const rest = [];
    board.forEach((row, y) => (row.every(Boolean) ? cleared.push(y) : rest.push(row)));
    while (rest.length < H) rest.push(emptyRow());
    return { board: rest, cells, cleared };
  }

  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const newBag = (rng) => shuffle(TYPES, rng || Math.random);

  const finesseMemo = {};
  /** 빈 보드 위에서 방향 r, 위치 x로 옮기는 데 드는 최소 키 수(벽까지 밀기도 한 번) */
  function finesse(type, r, x) {
    const id = (p) => pieceCells({ ...p, y: 10 }).map(([cx, cy]) => cy * W + cx).sort((a, b) => a - b).join();
    if (!finesseMemo[type]) {
      const b = emptyBoard();
      const slide = (p, dx) => { let q = p; for (let n = q; n; n = shifted(b, q, dx, 0)) q = n; return q; };
      const start = { ...spawn(type), y: 10 };
      const cost = { [id(start)]: 0 };
      const seen = new Set([start.r + ',' + start.x]);
      let line = [start];
      for (let n = 1; line.length; n++) {
        const next = [];
        for (const p of line) {
          for (const q of [shifted(b, p, -1, 0), shifted(b, p, 1, 0), slide(p, -1), slide(p, 1),
            rotated(b, p, 1), rotated(b, p, -1), rotated(b, p, 2)]) {
            // 벽 킥으로 높이가 바뀐 경우도 가로 위치만 본다
            if (!q || seen.has(q.r + ',' + q.x)) continue;
            const flat = { ...q, y: 10 };
            seen.add(q.r + ',' + q.x);
            if (!(id(flat) in cost)) cost[id(flat)] = n;
            next.push(flat);
          }
        }
        line = next;
      }
      finesseMemo[type] = cost;
    }
    // S, Z, I는 방향이 달라도 떨어지면 같은 모양이라 높이를 맞춰 비교한다
    const low = (cells) => Math.min(...cells.map((c) => c[1]));
    const want = pieceCells({ type, r, x, y: 10 });
    let best = Infinity;
    for (const dy of [-2, -1, 0, 1, 2]) {
      const c = finesseMemo[type][want.map(([cx, cy]) => (cy + dy) * W + cx).sort((a, b) => a - b).join()];
      if (c !== undefined && low(want) + dy >= 0) best = Math.min(best, c);
    }
    return best;
  }

  class Game {
    /** queue: 처음 나올 미노들. 모자라면 7-bag으로 채운다. */
    constructor({ board, hold = null, queue = [], rng = Math.random } = {}) {
      this.rng = rng;
      this.board = board ? cloneBoard(board) : emptyBoard();
      this.hold = hold;
      this.holdUsed = false;
      this.queue = queue.slice();
      this.placed = 0;
      this.dead = false;
      this.history = [];
      this._next();
    }

    _next() {
      while (this.queue.length < 7) this.queue.push(...newBag(this.rng));
      this._spawn(this.queue.shift());
    }

    _spawn(type) {
      this.cur = spawn(type);
      this.dead = collides(this.board, this.cur);
    }

    _save() {
      this.history.push({
        board: this.board, hold: this.hold, holdUsed: this.holdUsed,
        queue: this.queue.slice(), placed: this.placed, type: this.cur.type,
      });
    }

    _set(p) {
      if (!p || this.dead) return false;
      this.cur = p;
      return true;
    }

    move(dx) { return this._set(shifted(this.board, this.cur, dx, 0)); }
    rotate(dir) { return this._set(rotated(this.board, this.cur, dir)); }
    softDrop() { return this._set(shifted(this.board, this.cur, 0, -1)); }
    sonicDrop() { return this._set(dropped(this.board, this.cur)); }
    ghost() { return dropped(this.board, this.cur); }
    grounded() { return !shifted(this.board, this.cur, 0, -1); }

    /** 미노당 1번 */
    holdPiece() {
      if (this.holdUsed || this.dead) return false;
      this._save();
      const out = this.hold;
      this.hold = this.cur.type;
      if (out) this._spawn(out);
      else this._next();
      this.holdUsed = true;
      return true;
    }

    hardDrop() {
      if (this.dead) return null;
      this._save();
      const piece = this.ghost();
      const res = lock(this.board, piece);
      this.board = res.board;
      this.placed++;
      this.holdUsed = false;
      this._next();
      return { piece, cells: res.cells, cleared: res.cleared, perfect: isEmpty(this.board) };
    }

    /** 마지막 놓기나 홀드를 되돌린다. */
    undo() {
      const s = this.history.pop();
      if (!s) return false;
      this.board = s.board;
      this.hold = s.hold;
      this.holdUsed = s.holdUsed;
      this.queue = s.queue;
      this.placed = s.placed;
      this._spawn(s.type);
      return true;
    }

    /** 해법 재생용 한 글자 조작. L R 이동, C A 회전, F 180도, d 한 칸, D 바닥까지, H 홀드, ! 하드 드롭 */
    input(op) {
      switch (op) {
        case 'L': return this.move(-1);
        case 'R': return this.move(1);
        case 'C': return this.rotate(1);
        case 'A': return this.rotate(-1);
        case 'F': return this.rotate(2);
        case 'd': return this.softDrop();
        case 'D': return this.sonicDrop();
        case 'H': return this.holdPiece();
        case '!': return this.hardDrop();
        default: throw new Error('알 수 없는 조작: ' + op);
      }
    }
  }

  return {
    W, H, VISIBLE, TYPES, SHAPES, KICKS, KICKS_I, Game,
    emptyBoard, cloneBoard, boardFromRows, isEmpty, pieceCells, collides,
    spawn, shifted, rotated, dropped, lock, finesse, shuffle, newBag,
  };
});
