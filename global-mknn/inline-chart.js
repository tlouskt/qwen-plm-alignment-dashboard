(() => {
  'use strict';
  const frame = window.frameElement;
  if (!frame || new URLSearchParams(location.search).get('inline') !== '1') return;

  const main = document.querySelector('main');
  document.documentElement.style.overflow = 'hidden';
  main.querySelector('nav').hidden = true;
  main.style.padding = '0';
  main.style.display = 'flow-root';
  main.querySelector('header').style.marginTop = '0';
  main.querySelector('h1').style.fontSize = '24px';
  const eyebrow = main.querySelector('.eyebrow');
  eyebrow.textContent = eyebrow.textContent.replace(/^Cohort002\s*·\s*/, '');

  const link = main.querySelector('.method a[href^="proteins.html"]');
  if (link) {
    link.target = '_parent';
    const updateLink = () => { link.href = new URL('#individual', parent.location.href); };
    updateLink();
    link.addEventListener('click', updateLink);
  }

  // Measure content only, so shrinking a selection can also shrink its frame.
  const fit = () => {
    const height = Math.ceil(main.getBoundingClientRect().height) + 'px';
    if (frame.style.height !== height) frame.style.height = height;
  };
  new ResizeObserver(fit).observe(main);
  fit();
})();
