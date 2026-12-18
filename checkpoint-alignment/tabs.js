(() => {
  const tabs = [...document.querySelectorAll('.comparison-tabs a')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  function selectTab() {
    const target = document.getElementById(location.hash.slice(1));
    const selected = panels[1].contains(target) ? 1 : 0;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === selected));
      tab.tabIndex = i === selected ? 0 : -1;
      panels[i].hidden = i !== selected;
    });
    document.title = panels[selected].querySelector('h1').textContent + ' · Cohort0 and Cohort001';
    if (target === panels[selected]) window.scrollTo(0, 0);
    else if (target && target.closest('[role="tabpanel"]')) target.scrollIntoView();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('keydown', event => {
      const next = {ArrowRight: 1 - i, ArrowLeft: 1 - i, Home: 0, End: 1, ' ': i}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tabs[next].click();
      tabs[next].focus({preventScroll:true});
    });
  });
  window.addEventListener('hashchange', selectTab);
  selectTab();
})();
