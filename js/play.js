/* 플레이 화면(홀드·보드·넥스트)과 키 입력. 연습과 쌓기가 같이 쓴다. */
(function () {
  'use strict';
  const App = window.App;
  const E = window.PcoEngine;
  const el = App.el;
  const LOCK_DELAY = 500;
  const LOCK_RESETS = 15;
  const WAIT_MS = 10000;

  App.ACTIONS = {
    left: '왼쪽', right: '오른쪽', soft: '소프트 드롭', hard: '하드 드롭',
    cw: '시계 회전', ccw: '반시계 회전', flip: '180도 회전', hold: '홀드',
    undo: '되돌리기', retry: '다시하기', next: '다음 문제', restart: '새 게임',
  };
  const KEY_NAMES = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: '스페이스',
    ShiftLeft: '왼쪽 Shift', ShiftRight: '오른쪽 Shift', ControlLeft: '왼쪽 Ctrl', ControlRight: '오른쪽 Ctrl',
    AltLeft: '왼쪽 Alt', AltRight: '오른쪽 Alt', Enter: 'Enter', Backspace: 'Backspace', Tab: 'Tab',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
    Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
  };
  App.keyName = (code) => KEY_NAMES[code] || code.replace(/^Key|^Digit/, '').replace(/^Numpad/, '숫자패드 ');

  /** noHold: 홀드를 쓰지 않는다. pieces: 문제의 미노 수(넥스트에 남은 것만 보인다)
   * hooks: onLock(result), onChange(), onUndo(), onRetry(), onNext(), onRestart(), onPrimary(),
   * onUndoEmpty() 되돌릴 것이 없을 때. 직접 되돌렸으면 true */
  class Play {
    constructor(root, hooks, { noHold = false, pieces = Infinity } = {}) {
      this.hooks = hooks;
      this.noHold = noHold;
      this.pieces = pieces;
      this.game = null;
      this.finished = false;
      this.hint = null;
      this.guide = false;
      this.flash = null;
      this.waiting = 0; // 시작 안내가 떠 있는 남은 시간(ms)
      this.resetTimers();
      this.resetRun();

      this.canvas = el('canvas', { class: 'board', role: 'img', 'aria-label': '게임 보드' });
      this.holdBox = el('div', { class: 'slot' });
      this.nextBox = el('div', { class: 'next-list' });
      this.overlay = el('div', { class: 'overlay', role: 'status', hidden: true });
      this.holdPanel = el('div', { class: 'hold', 'aria-label': '홀드' }, this.holdBox);
      if (noHold) this.holdPanel.style.visibility = 'hidden'; // 자리는 남겨 보드를 가운데 둔다
      this.pauseBar = el('i');
      this.pauseBox = el('div', { class: 'paused', hidden: true },
        el('b', {}, '일시정지'), el('span', {}, '아무 키나 누르면 시작'), this.pauseBar);
      this.buttons = el('div', { class: 'buttons' });
      this.info = el('div', { class: 'info' });        // 넥스트 아래 큰 숫자
      this.panel = el('div', { class: 'panel' });      // 옵션과 안내
      this.stats = Object.fromEntries(['라운드 시간', 'Lines', '피네스', 'PPS', 'KPP', '#'].map((k) => [k, el('dd')]));
      root.append(el('div', { class: 'play' },
        this.holdPanel,
        el('div', { class: 'center' },
          el('div', { class: 'board-wrap' }, this.canvas, this.overlay, this.pauseBox), this.buttons,
          el('dl', { class: 'stats' }, ...Object.entries(this.stats).flatMap(([k, dd]) => [el('dt', {}, k), dd]))),
        el('div', { class: 'right' },
          el('div', { class: 'queue' }, this.nextBox, this.info), this.panel)));
      new ResizeObserver(() => this.draw()).observe(this.canvas);
    }

    resetTimers() { this.fall = 0; this.lockTime = 0; this.lockResets = 0; this.used = 0; this.softUsed = false; }

    /** 보드 아래 기록을 0부터 */
    resetRun() { this.time = 0; this.keys = 0; this.done = []; }

    /** 시작 안내를 띄우고 키를 누르거나 WAIT_MS가 지날 때까지 기다린다 */
    wait(content) {
      this.waiting = WAIT_MS;
      this.finish(content);
      this.pauseBox.hidden = false;
      this.refresh();
    }
    go() {
      this.waiting = 0;
      this.finish(null);
      this.refresh();
    }

    /** keep: 레벨만 바뀌고 시간과 기록은 이어 간다 */
    start(game, { keep = false } = {}) {
      this.game = game;
      this.flash = null;
      if (!keep) this.resetRun();
      this.waiting = 0;
      this.finish(null);
      this.refresh();
    }

    /** 결과 표시. null이면 계속 진행 */
    finish(content) {
      this.finished = !!content;
      this.pauseBox.hidden = true;
      this.overlay.hidden = !content;
      this.overlay.replaceChildren(...(content || []));
    }

    refresh() {
      this.resetTimers();
      this.hooks.onChange?.();
      this.holdBox.innerHTML = App.pieceSVG(this.game.hold);
      this.holdBox.classList.toggle('used', this.game.holdUsed);
      // 시작 전에는 첫 미노도 아직 넥스트에 있다
      const left = Math.max(0, this.pieces - this.game.placed - 1);
      const next = this.game.queue.slice(0, Math.min(5, left));
      if (this.waiting) next.unshift(this.game.cur.type);
      this.nextBox.innerHTML = next.map((t) => `<div class="slot">${App.pieceSVG(t)}</div>`).join('');
      this.renderStats();
      this.draw();
    }

    /** 보드 아래 기록 */
    renderStats() {
      const sec = this.time / 1000;
      const n = this.done.length;
      const sum = (k) => this.done.reduce((t, d) => t + d[k], 0);
      this.stats.Lines.textContent = sum('lines');
      this.stats['피네스'].textContent = sum('fault');
      this.stats['라운드 시간'].textContent = sec.toFixed(2);
      this.stats.PPS.textContent = (sec ? n / sec : 0).toFixed(2);
      this.stats.KPP.textContent = (n ? this.keys / n : 0).toFixed(2);
      this.stats['#'].textContent = n;
    }

    draw() {
      const g = this.game;
      if (!g) return;
      const live = !this.finished && !g.dead;
      App.drawBoard(this.canvas, {
        board: g.board, guide: this.guide,
        cur: live && g.cur, ghost: live && App.settings.ghost && g.ghost(),
        hint: live && this.hint, flash: this.flash,
      });
    }

    act(action) {
      const g = this.game;
      if (action === 'undo') {
        const before = g.placed;
        if (!g.undo()) { if (!this.hooks.onUndoEmpty?.()) return; this.done.pop(); }
        else if (g.placed < before) this.done.pop();
        this.hooks.onUndo?.();
        this.finish(null);
        this.refresh();
        return;
      }
      if (action === 'restart') return void this.hooks.onRestart();
      if (action === 'retry') return void this.hooks.onRetry();
      if (action === 'next') return void this.hooks.onNext();
      if (this.finished) { if (action === 'hard') this.hooks.onPrimary(); return; }
      if (action === 'hard') return void this.lock();
      if (action === 'hold') { if (!this.noHold && g.holdPiece()) this.refresh(); return; }
      const moved = action === 'left' ? g.move(-1)
        : action === 'right' ? g.move(1)
          : action === 'cw' ? g.rotate(1)
            : action === 'ccw' ? g.rotate(-1)
              : action === 'flip' ? g.rotate(2)
              : action === 'soft' ? g.softDrop() : false;
      if (moved) {
        if (this.lockResets < LOCK_RESETS && action !== 'soft') { this.lockTime = 0; this.lockResets++; }
        this.draw();
      }
      return moved;
    }

    lock() {
      const { type, r, x } = this.game.cur;
      const res = this.game.hardDrop();
      if (!res) return;
      // 소프트 드롭을 쓴 미노는 돌려 넣은 것이므로 피네스를 따지지 않는다
      const fault = this.softUsed ? 0 : Math.max(0, this.used - E.finesse(type, r, x));
      this.done.push({ lines: res.cleared.length, fault });
      App.sound(res.perfect ? 'perfect' : res.cleared.length ? 'clear' : 'drop');
      if (res.cleared.length) this.flash = { rows: res.cleared, alpha: 0.8 };
      this.hooks.onLock(res);
      this.refresh();
    }

    /** 매 프레임: 중력과 고정 시간, 줄 지우기 효과 */
    tick(dt) {
      if (this.flash) {
        this.flash.alpha -= dt / 220;
        if (this.flash.alpha <= 0) this.flash = null;
        this.draw();
      }
      if (this.waiting) {
        this.waiting -= dt;
        this.pauseBar.style.width = `${Math.max(0, this.waiting / WAIT_MS) * 100}%`;
        if (this.waiting <= 0) this.go();
        return;
      }
      if ((this.keys || this.autoTime) && !this.finished) { this.time += dt; this.renderStats(); }
      const rate = App.settings.gravity;
      if (!rate || this.finished || this.game.dead) return;
      if (this.game.grounded()) {
        this.lockTime += dt;
        if (this.lockTime >= LOCK_DELAY) this.lock();
        return;
      }
      this.fall += (dt * rate) / 1000;
      let moved = false;
      while (this.fall >= 1) { this.fall--; moved = this.game.softDrop() || moved; }
      if (moved) this.draw();
    }
  }
  App.Play = Play;

  // ── 키 입력 ──────────────────────────────────────────
  App.activePlay = null;
  const held = { dir: 0, left: false, right: false, soft: false, wait: 0, softAcc: 0 };
  const release = () => Object.assign(held, { dir: 0, left: false, right: false, soft: false, wait: 0, softAcc: 0 });
  App.releaseKeys = release;

  const actionOf = (code) => Object.keys(App.settings.keys).find((a) => App.settings.keys[a].includes(code));
  const blocked = () => !App.activePlay || document.querySelector('dialog[open]');

  function pressDir(side) {
    held[side] = true;
    held.dir = side === 'left' ? -1 : 1;
    held.wait = App.settings.das;
    App.activePlay.act(side);
  }
  const instantSoft = () => App.settings.soft >= App.SOFT_INSTANT;

  window.addEventListener('keydown', (e) => {
    if (blocked()) return;
    const focused = document.activeElement;
    if (focused?.matches('input:not([type=checkbox]), select, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') {
      e.preventDefault();
      App.activePlay.act('undo');
      return;
    }
    if (e.altKey && e.code === 'F4') return; // 창 닫기
    const action = actionOf(e.code);
    // Ctrl+R 같은 브라우저 단축키는 그대로 둔다. Ctrl 자체를 조작키로 쓰는 경우만 예외
    const ctrlBound = ['ControlLeft', 'ControlRight'].some(actionOf);
    if (e.metaKey || (e.ctrlKey && !ctrlBound)) return;
    // 키보드로 버튼에 초점을 둔 상태면 스페이스·Enter는 버튼의 것
    if (focused?.matches('button, input') && (e.code === 'Space' || e.code === 'Enter')) return;
    if (App.activePlay.waiting && action !== 'restart') {
      e.preventDefault();
      if (!e.repeat) App.activePlay.go();
      return;
    }
    if (!action) {
      if (e.code === 'Enter' && !e.repeat && App.activePlay.finished) App.activePlay.hooks.onPrimary();
      return;
    }
    e.preventDefault();
    if (e.repeat) return;
    if (!App.activePlay.finished && !['undo', 'retry', 'next', 'restart'].includes(action)
      && !(action === 'hold' && App.activePlay.noHold)) {
      App.activePlay.keys++;
      if (action === 'soft') App.activePlay.softUsed = true;
      else if (action !== 'hard' && action !== 'hold') App.activePlay.used++;
    }
    if (action === 'left' || action === 'right') pressDir(action);
    else if (action === 'soft') {
      held.soft = true;
      held.softAcc = 0;
      if (instantSoft()) while (App.activePlay.act('soft'));
      else App.activePlay.act('soft');
    } else App.activePlay.act(action);
  });

  window.addEventListener('keyup', (e) => {
    const action = actionOf(e.code);
    if (action === 'soft') held.soft = false;
    if (action !== 'left' && action !== 'right') return;
    held[action] = false;
    const dir = held.left ? -1 : held.right ? 1 : 0;
    if (dir !== held.dir) { held.dir = dir; held.wait = App.settings.das; }
  });
  window.addEventListener('blur', release);
  // 마우스로 누른 버튼에 초점이 남으면 스페이스가 하드 드롭 대신 버튼을 누른다
  document.addEventListener('click', (e) => {
    if (e.detail > 0 && e.target.closest('.play')) document.activeElement?.blur();
  });

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(now - last, 100);
    last = now;
    if (!blocked()) {
      const p = App.activePlay;
      if (held.dir) {
        held.wait -= dt;
        const side = held.dir < 0 ? 'left' : 'right';
        while (held.wait <= 0) {
          const moved = p.act(side);
          if (!moved) { held.wait = 0; break; }
          held.wait += App.settings.arr;
        }
      }
      if (held.soft) {
        if (instantSoft()) while (p.act('soft'));
        else {
          held.softAcc += (dt * App.settings.soft) / 1000;
          while (held.softAcc >= 1) { held.softAcc--; p.act('soft'); }
        }
      }
      p.tick(dt);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
