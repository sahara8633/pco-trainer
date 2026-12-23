/* 2. 모든 경우 보기 */
(function () {
  'use strict';
  const App = window.App;
  const el = App.el;

  let search, list, count, progress, bar, detail;
  let filter = 'all';
  let selected = null;
  let viewer = null;

  // 한글 입력 상태에서 눌러도 같은 자판의 영문 미노로 읽는다 (ㅑ=I, ㅓ=J, ㅣ=L, ㅐ=O, ㄴ=S, ㅅ=T, ㅋ=Z)
  const HANGUL = {
    '\u1163': 'I', '\u1165': 'J', '\u1175': 'L', '\u1162': 'O', '\u1102': 'S', '\u11ab': 'S',
    '\u1109': 'T', '\u11ba': 'T', '\u110f': 'Z', '\u11bf': 'Z',
  };
  const parse = (text) => [...text.normalize('NFKD').toUpperCase()]
    .map((c) => HANGUL[c] || c).filter((c) => /[A-Z?]/.test(c)).join('');

  function matches(key, q) {
    if (q.length > 4) return false;
    return [...q].every((c, i) => c === '?' || key[i] === c);
  }

  /** 넥스트 하나에 딸린 놓는 순서들의 연습 기록 */
  function status(key) {
    const recs = App.data().queues[key].map(([order]) => App.record(order));
    return { ok: recs.some((r) => r.ok), review: recs.some((r) => r.review) };
  }
  function practice(order) {
    App.practice.load(order);
    App.showTab('practice');
  }

  function renderList() {
    const q = parse(search.value);
    const keys = App.ALL.filter((k) => matches(k, q)
      && (filter === 'all' || App.solvable(k) === (filter === 'yes')));
    list.innerHTML = keys.map((k) => {
      const ok = App.solvable(k);
      const r = status(k);
      const state = !ok ? '불가능' : r.ok ? '성공' : r.review ? '복습' : '';
      return `<button class="case${ok ? '' : ' no'}" data-key="${k}" aria-pressed="${k === selected}">`
        + `<span class="order">${App.tiles(k)}</span><span class="state">${state}</span></button>`;
    }).join('') || '<p class="empty">맞는 순서가 없습니다. 미노는 I J L O S T Z이고 한 순서에 같은 미노는 두 번 나오지 않습니다.</p>';
    count.textContent = `${keys.length}개`;
    const total = App.solvableCount();
    const done = App.ALL.filter((k) => status(k).ok).length;
    progress.textContent = `퍼클 성공 ${done} / ${total}`;
    bar.max = total;
    bar.value = done;
  }

  function select(key) {
    selected = key;
    viewer?.stop();
    for (const b of list.querySelectorAll('.case')) b.setAttribute('aria-pressed', b.dataset.key === key);
    if (!key) {
      detail.replaceChildren(el('p', { class: 'empty' }, '왼쪽에서 순서를 고르면 모든 해법이 나옵니다.'));
      return;
    }
    const solutions = App.solutions(key);
    const n = solutions.length;
    const body = el('div');
    detail.replaceChildren(
      el('div', { class: 'detail-head' },
        el('h2', { html: `<small>홀드</small> ${App.tiles('I')} <small>넥스트</small> ${App.tiles(key)}` }),
        el('span', { class: 'sum' }, n ? `해법 ${n}개` : '불가능'),
        n ? el('button', { class: 'btn primary', onclick: () => practice(solutions[0].order) }, '이 문제 연습하기') : null),
      body);
    viewer = App.showSolutions(body, solutions, practice);
    detail.scrollTop = 0;
  }

  App.cases = {
    init(root) {
      search = el('input', {
        type: 'search', id: 'case-search', placeholder: '예: TSZ', autocomplete: 'off', spellcheck: 'false', oninput: renderList,
      });
      count = el('span', { class: 'count', role: 'status' });
      progress = el('span');
      bar = el('progress', { 'aria-label': '퍼클 성공 진행률' });
      const filters = el('div', { class: 'segment', role: 'group', 'aria-label': '필터' },
        ...[['all', '전체'], ['yes', '가능'], ['no', '불가능']].map(([id, label]) => el('button', {
          'aria-pressed': String(id === filter), onclick(e) {
            filter = id;
            for (const b of filters.children) b.setAttribute('aria-pressed', b === e.currentTarget);
            renderList();
          },
        }, label)));
      list = el('div', {
        class: 'case-list', onclick(e) {
          const b = e.target.closest('.case');
          if (b) select(b.dataset.key);
        },
      });
      detail = el('div', { class: 'detail' });
      root.append(el('div', { class: 'cases' },
        el('div', { class: 'browser' },
          el('label', { for: 'case-search' }, '미노 순서 검색 (모르는 자리는 ?)'), search,
          el('div', { class: 'row' }, filters, count),
          el('div', { class: 'progress' }, progress, bar), list),
        detail));
      renderList();
      select(null);
    },
    refresh: renderList,
    reload() { renderList(); select(selected); },
    pause: () => viewer?.stop(),
  };
})();
