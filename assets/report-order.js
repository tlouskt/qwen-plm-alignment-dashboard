(() => {
  'use strict';
  // Publication and last report-content change, in Pacific dates. Navigation edits don't change these.
  const reports = [
    ['checkpoint-alignment/', 'ESM2 checkpoint alignment', '2026-12-18', '2026-12-18'],
    ['global-mknn/', 'Cohort001 · Scores and histograms', '2026-12-16', '2026-12-17'],
    ['global-mknn/?cohort=cohort002', 'Cohort002 · Scores, histograms and family plots', '2026-12-16', '2026-12-17'],
    ['shared-neighbors/', 'Shared protein neighbors', '2026-12-15', '2026-12-15'],
    ['pfam-model-summary/', '58-family Pfam model comparison', '2026-12-05', '2026-12-08'],
    ['family-pppl-alignment/', '2,048 unique sequences per family', '2026-12-04', '2026-12-15'],
    ['cohort0-preview/', 'Cohort0 · original 2,048 proteins', '2026-12-03', '2026-12-14'],
    ['single-family/', 'Single-family Pfam alignment', '2026-11-17', '2026-11-17'],
    ['2026-11-10-protein-alignment/', 'Pseudoperplexity and mKNN alignment', '2026-11-10', '2026-12-08'],
    ['baseline.html', '2,048 uniformly sampled proteins', '2026-10-02', '2026-12-03']
  ];
  const root = new URL('../', document.currentScript.src);
  const current = location.pathname.replace(/(?:index|meeting|gpcr)\.html$/, '')
    .replace(/global-mknn\/(?:scatter|proteins)\.html$/, 'global-mknn/');
  const isCohort002 = current.endsWith('/global-mknn/') && (
    /\/(scatter|proteins)\.html$/.test(location.pathname) ||
    new URLSearchParams(location.search).get('cohort') === 'cohort002' ||
    ['#families', '#individual'].includes(location.hash)
  );
  const menu = document.querySelector('details.plot-menu');
  const list = menu.querySelector('div');
  const cards = document.getElementById('reports');
  const tools = document.querySelector('.report-tools');
  const key = 'qwen-plm-dashboard.report-order';
  const formatter = new Intl.DateTimeFormat('en-US', {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});
  const control = document.createElement('label');
  control.className = 'report-sort';
  control.innerHTML = 'Sort by <select id="report-order"><option value="created">Created · newest first</option><option value="oldest">Created · oldest first</option><option value="updated">Last updated</option></select>';
  const select = control.querySelector('select');
  list.replaceChildren();
  (tools || list).append(control);
  const entries = reports.map(([path, title, created, updated]) => {
    const link = document.createElement('a');
    link.href = new URL(path, root).href;
    const text = document.createElement('span');
    text.textContent = title;
    const date = document.createElement('time');
    link.append(text, date);
    if (new URL(link.href).pathname === current && path.endsWith('cohort002') === isCohort002)
      link.setAttribute('aria-current', 'page');
    const card = cards?.querySelector('a.card[href="'+path+'"]');
    const item = card && (card.parentNode === cards ? card : card.parentNode);
    const stamp = document.createElement('time');
    card?.append(stamp);
    return {link, date, created, updated, item, stamp};
  });
  function sortReports() {
    const field = select.value === 'updated' ? 'updated' : 'created';
    const direction = select.value === 'oldest' ? 1 : -1;
    entries.sort((a,b) => direction * a[field].localeCompare(b[field]) || b.created.localeCompare(a.created));
    for (const row of entries) {
      const day = row[field];
      const label = formatter.format(new Date(day+'T00:00:00Z'));
      const caption = (field === 'updated' ? 'Updated ' : 'Created ') + label;
      row.date.dateTime = day;
      row.date.textContent = label;
      row.date.title = caption;
      list.append(row.link);
      if (row.item) {
        row.stamp.dateTime = day;
        row.stamp.textContent = caption;
        cards.append(row.item);
      }
    }
  }
  select.addEventListener('change', () => {
    try { localStorage.setItem(key, select.value); } catch {}
    sortReports();
  });
  function restoreOrder() {
    try {
      const saved = localStorage.getItem(key);
      if (['created','oldest','updated'].includes(saved)) select.value = saved;
    } catch {}
    sortReports();
  }
  restoreOrder();
  window.addEventListener('pageshow', e => { if (e.persisted) restoreOrder(); });
  // A menu near the right of the baseline header must also fit phone screens.
  function fitMenu() {
    if (!menu.open) return;
    const box = menu.getBoundingClientRect();
    const left = Math.min(0, document.documentElement.clientWidth - box.left - list.offsetWidth - 12);
    list.style.left = Math.max(12 - box.left, left) + 'px';
    const space = window.innerHeight - box.bottom;
    const above = space < 220 && box.top > space;
    list.style.top = above ? 'auto' : 'calc(100% + 4px)';
    list.style.bottom = above ? 'calc(100% + 4px)' : 'auto';
    list.style.maxHeight = Math.min(window.innerHeight * .68, (above ? box.top : space) - 16) + 'px';
  }
  new MutationObserver(fitMenu).observe(menu, {attributeFilter:['open']});
  window.addEventListener('resize', fitMenu);
})();
