'use strict';
// Older links to the 96-family sample did not include a cohort parameter.
const sampleHash = () => ['#families','#individual'].includes(location.hash);
const isCohort002 = sampleHash() || new URLSearchParams(location.search).get('cohort') === 'cohort002';
const cohort = isCohort002 ? 'cohort002' : 'cohort001';
const cohortLabel = isCohort002 ? 'Cohort002' : 'Cohort001';
const cohortN = isCohort002 ? 154850 : 120715;
const cohortPath = isCohort002 ? 'cohort002/' : '';
document.title = cohortLabel + ' · Global mKNN';
document.querySelector('.cohort-switch a[href="?cohort=' + cohort + '"]').setAttribute('aria-current', 'page');
document.querySelector('.result-date').textContent = isCohort002 ? 'December 17, 2026' : 'December 16, 2026';
for (const view of document.querySelectorAll('[data-only]')) {
  if (view.dataset.only === cohort) view.hidden = false;
  else view.remove();
}
for (const caption of document.querySelectorAll('[data-cohort-name]')) caption.textContent = cohortLabel;
for (const size of document.querySelectorAll('[data-cohort-size]')) size.textContent = cohortN.toLocaleString('en-US');
for (const link of document.querySelectorAll('[data-file]')) {
  link.href = cohortPath + 'tables/' + cohortLabel + '_' + link.dataset.file;
}
for (const link of document.querySelectorAll('#k-options a')) {
  link.href = '?cohort=' + cohort + '&k=' + link.dataset.k + '#histograms';
}
document.getElementById('cohort-report').dataset.cohort = cohort;
document.getElementById('cohort-report').hidden = false;
if (isCohort002) {
  const families = document.getElementById('families-view');
  const proteins = document.getElementById('proteins-view');
  if (location.hash === '#individual') {
    // The frames grow after their data arrive. Restore the anchor after both charts render.
    families.loading = proteins.loading = 'eager';
    const align = new ResizeObserver(() => {
      if (location.hash !== '#individual') return align.disconnect();
      if ([families, proteins].every(frame => frame.contentDocument?.body?.dataset.ready === 'true')) {
        document.getElementById('individual').scrollIntoView();
        align.disconnect();
      }
    });
    align.observe(families);
    align.observe(proteins);
  }
  for (const frame of [families, proteins]) frame.src = frame.dataset.src;
} else {
  window.addEventListener('hashchange', () => {
    if (sampleHash()) location.replace('?cohort=cohort002' + location.hash);
  });
}
