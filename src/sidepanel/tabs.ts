/** Abas no padrão WAI-ARIA: setas, Home e End; ativação automática; estado preservado. */
export function initTabs(tablist: HTMLElement, onChange?: (id: string) => void): (id: string) => void {
  const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role=tab]'));

  const select = (tab: HTMLButtonElement, focus: boolean) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls')!);
      if (panel) panel.hidden = !on;
    }
    if (focus) tab.focus();
    onChange?.(tab.id);
  };

  tablist.addEventListener('click', (e) => {
    const tab = (e.target as HTMLElement).closest<HTMLButtonElement>('[role=tab]');
    if (tab) select(tab, false);
  });

  tablist.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      select(tabs[next], true);
    }
  });

  return (id: string) => {
    const tab = tabs.find((t) => t.id === id);
    if (tab) select(tab, false);
  };
}
