(() => {
  'use strict';
  // Keep links to sections of the original combined report working.
  const sectionCohort = () => document.getElementById(location.hash.slice(1))
    ?.closest('[data-cohort]')?.dataset.cohort;
  const requested = new URLSearchParams(location.search).get('cohort');
  const active = sectionCohort() || (requested === 'cohort002' ? 'cohort002' : 'cohort001');
  document.title = (active === 'cohort002' ? 'Cohort002' : 'Cohort001') + ' · Global mKNN';
  document.querySelector('.cohort-switch a[href="?cohort=' + active + '"]').setAttribute('aria-current', 'page');
  for (const view of document.querySelectorAll('[data-cohort]')) view.hidden = view.dataset.cohort !== active;
  window.addEventListener('hashchange', () => {
    const target = sectionCohort();
    if (target && target !== active) location.replace('?cohort=' + target + location.hash);
  });

  if (active === 'cohort002') {
    const families = document.getElementById('families-view');
    const proteins = document.getElementById('proteins-view');
    if (location.hash === '#individual') {
      proteins.loading = 'eager';
      families.addEventListener('load', () => {
        if (location.hash === '#individual') document.getElementById('individual').scrollIntoView();
      }, {once: true});
    }
    for (const frame of [families, proteins]) frame.src = frame.dataset.src;
  } else {
    // Load the score matrices only when viewing Cohort001, in dependency order.
    for (const file of ['histogram.js', 'results.js']) {
      const script = document.createElement('script');
      script.async = false;
      script.src = file + '?v=dec16results';
      document.head.append(script);
    }
  }
})();
