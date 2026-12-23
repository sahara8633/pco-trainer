/* 그리기: 큰 보드는 canvas, 미리보기와 해법 그림은 SVG */
(function () {
  'use strict';
  const App = window.App;
  const E = window.PcoEngine;

  const COLORS = { I: '#0f9bd7', J: '#2141c6', L: '#e35b02', O: '#e39f02', S: '#59b101', T: '#af298a', Z: '#d70f37' };
  const BG = '#000';
  const GRID = '#1f1f1f';
  // 처음부터 깔린 블록은 소문자로 저장하고 해법 그림에서 어둡게 그린다
  const DIM = 0.5;
  const styleOf = (c) => ({ color: COLORS[c.toUpperCase()], alpha: c === c.toLowerCase() ? DIM : 1 });
  App.COLORS = COLORS;
  App.setupBoard = () => E.boardFromRows(window.Pco.practiceRows(App.settings.mirror).map((s) => s.toLowerCase()));

  /** view: {board, cur, ghost, hint:{type,cells}, flash:{rows,alpha}, guide} */
  App.drawBoard = (canvas, view) => {
    const cw = canvas.clientWidth;
    if (!cw) return;
    const dpr = window.devicePixelRatio || 1;
    const s = Math.floor((cw * dpr) / E.W);
    if (canvas.width !== s * E.W || canvas.height !== s * E.VISIBLE) { canvas.width = s * E.W; canvas.height = s * E.VISIBLE; }
    const ctx = canvas.getContext('2d');
    const top = (y) => (E.VISIBLE - 1 - y) * s;
    const line = Math.max(1, Math.round(dpr));

    ctx.globalAlpha = 1;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = GRID;
    for (let x = 1; x < E.W; x++) ctx.fillRect(x * s, 0, line, canvas.height);
    for (let y = 0; y < E.VISIBLE; y++) ctx.fillRect(0, top(y), canvas.width, line);
    if (view.guide) {
      ctx.fillStyle = '#4a4a4a';
      ctx.fillRect(0, top(3), canvas.width, line * 2);
    }

    const block = (x, y, color, alpha) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.fillRect(x * s, top(y), s, s);
    };
    for (let y = 0; y < E.VISIBLE; y++) {
      for (let x = 0; x < E.W; x++) {
        const c = view.board[y][x];
        if (c) block(x, y, styleOf(c).color, 1);
      }
    }
    if (view.hint) {
      const color = COLORS[view.hint.type];
      for (const [x, y] of view.hint.cells) {
        block(x, y, color, 0.28);
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = color;
        ctx.lineWidth = line;
        ctx.setLineDash([s / 6, s / 8]);
        ctx.strokeRect(x * s + line * 2.5, top(y) + line * 2.5, s - line * 4, s - line * 4);
        ctx.setLineDash([]);
      }
    }
    if (view.ghost) {
      for (const [x, y] of E.pieceCells(view.ghost)) block(x, y, COLORS[view.ghost.type], 0.5);
    }
    if (view.cur) for (const [x, y] of E.pieceCells(view.cur)) block(x, y, COLORS[view.cur.type], 1);
    if (view.flash) {
      ctx.globalAlpha = view.flash.alpha;
      ctx.fillStyle = '#fff';
      for (const y of view.flash.rows) ctx.fillRect(0, top(y), canvas.width, s);
    }
    ctx.globalAlpha = 1;
  };

  const rect = (x, y, color, alpha = 1, extra = '') =>
    `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}" opacity="${alpha}" ${extra}/>`;

  /** 홀드·넥스트용 미노 그림 */
  App.pieceSVG = (type) => {
    if (!type) return '';
    const cells = E.SHAPES[type][0];
    const oy = 1 + Math.max(...cells.map((c) => c[1]));
    return `<svg viewBox="0 0 4 3" shape-rendering="crispEdges" role="img" aria-label="${type}">${cells.map(([x, y]) => rect(x, oy - y, COLORS[type])).join('')}</svg>`;
  };

  /** 해법 그림. opts: {rows, cells, type, cleared, label} */
  App.miniBoard = (board, { rows = 4, cells = [], type, cleared = [], label = '' } = {}) => {
    const top = (y) => rows - 1 - y;
    let out = `<rect width="${E.W}" height="${rows}" fill="${BG}"/>`;
    let grid = '';
    for (let x = 1; x < E.W; x++) grid += `M${x} 0V${rows}`;
    for (let y = 1; y < rows; y++) grid += `M0 ${y}H${E.W}`;
    out += `<path d="${grid}" stroke="${GRID}" stroke-width=".04"/>`;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < E.W; x++) {
        const c = board[y][x];
        if (c) { const st = styleOf(c); out += rect(x, top(y), st.color, st.alpha); }
      }
    }
    for (const [x, y] of cells) {
      if (y < rows) out += rect(x, top(y), COLORS[type], 1, 'stroke="#fff" stroke-width=".09"');
    }
    for (const y of cleared) {
      out += `<rect x="0" y="${top(y) + 0.38}" width="${E.W}" height=".24" fill="#fff" opacity=".85"/>`;
    }
    return `<svg class="mini" shape-rendering="crispEdges" viewBox="0 0 ${E.W} ${rows}" role="img" aria-label="${label}">${out}</svg>`;
  };

  App.tiles = (key) => [...key].map((t) => `<i class="tile" style="--c:${COLORS[t]}">${t}</i>`).join('');
})();
