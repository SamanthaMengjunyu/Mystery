// Shared semantics for the desktop UI and the Android presentation layer.
export function markNavigation(name) {
  for (const button of document.querySelectorAll('[data-nav]')) {
    const active = button.dataset.nav === name;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}

export function syncResultTabs() {
  const list = document.querySelector('.result-tabs');
  const panel = document.querySelector('#result-body');
  if (!list || !panel) return;
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', '结果阅读方式');
  panel.setAttribute('role', 'tabpanel');
  panel.tabIndex = 0;
  const tabs = [...list.querySelectorAll('[data-tab]')];
  for (const tab of tabs) {
    const active = tab.classList.contains('active');
    tab.id = `result-tab-${tab.dataset.tab}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    if (active) panel.setAttribute('aria-labelledby', tab.id);
  }
  list.onkeydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const current = tabs.indexOf(event.target);
    if (current < 0) return;
    let next;
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (current + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    event.stopPropagation(); // Home belongs to this tablist, not the scene shortcut.
    tabs[next].click();
    tabs[next].focus();
    tabs[next].scrollIntoView({block:'nearest', inline:'nearest'});
  };
}

export function focusContent() {
  const target = document.querySelector('#workspace:not(.hidden)') || document.querySelector('#home');
  if (!target) return;
  target.tabIndex = -1;
  target.focus({preventScroll:true});
}
