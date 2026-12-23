/* 탭 전환과 시작 */
(function () {
  'use strict';
  const App = window.App;
  const TABS = ['practice', 'cases', 'stack'];
  let current = null;

  App.showTab = (name) => {
    if (current && current !== name) App[current].pause?.();
    App.releaseKeys();
    for (const t of TABS) {
      document.getElementById(t).hidden = t !== name;
      const b = document.getElementById(`tab-${t}`);
      b.setAttribute('aria-selected', t === name);
      b.tabIndex = t === name ? 0 : -1;
    }
    const changed = current !== name;
    current = name;
    App.activePlay = App[name].play?.() || null;
    if (changed) (App[name].resume || App[name].refresh)();
    App.activePlay?.draw();
    document.activeElement?.blur();
  };
  App.refreshAll = () => TABS.forEach((t) => App[t].refresh());
  App.reloadAll = () => TABS.forEach((t) => App[t].reload());

  for (const t of TABS) App[t].init(document.getElementById(t));
  App.initSettings();

  const nav = document.querySelector('.tabs');
  nav.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) App.showTab(b.dataset.tab); });
  nav.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const next = TABS[(TABS.indexOf(current) + d + TABS.length) % TABS.length];
    App.showTab(next);
    document.getElementById(`tab-${next}`).focus();
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { App.releaseKeys(); document.activeElement?.blur(); });
  }
  App.showTab('practice');
})();
