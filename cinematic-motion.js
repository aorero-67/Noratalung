(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const revealTargets = [
    '.featured-destinations > h2', '.featured-destinations__grid .editorial-feature',
    '.intro-story__media', '.intro-story__copy', '.travel-story', '.edit-plate',
    '#districtGrid .section__header', '#districts .map-pixel-header',
    '.cinematic-category-entry', '.discovery__results li',
    '.wishlist-grid > article', '.district-lead', '.passport-cover', '.passport-recent',
    '.weather-card', '.budget-group', '.route-visual', '.concierge-sidebar',
  ].join(',');
  const registered = new WeakSet();
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      target.classList.add('cinematic-revealed');
      observer.unobserve(target);
    }
  }, {threshold:0.12}) : null;

  function watch(root) {
    if (!observer || reduced.matches || !(root instanceof Element)) return;
    const targets = [...root.querySelectorAll(revealTargets)];
    if (root.matches(revealTargets)) targets.unshift(root);
    for (const target of targets) {
      if (registered.has(target)) continue;
      registered.add(target);
      target.classList.add('cinematic-reveal');
      observer.observe(target);
    }
  }

  let activeTransition;
  let sequence = 0;
  function navigate(render) {
    const next = ++sequence;
    activeTransition?.skipTransition();
    const apply = () => { if (next === sequence) render(); };
    if (reduced.matches || !document.startViewTransition || document.visibilityState !== 'visible') {
      apply();
      if (!reduced.matches && document.visibilityState === 'visible') {
        document.querySelector('#app h1')?.animate?.([{opacity:.82},{opacity:1}],{duration:180,easing:'ease-out'});
      }
      return;
    }
    const transition = document.startViewTransition(apply);
    activeTransition = transition;
    transition.finished.then(clear, clear);
    function clear() { if (activeTransition === transition) activeTransition = undefined; }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const root = document.getElementById('app');
    if (!root) return;
    watch(root);
    new MutationObserver(changes => {
      for (const {addedNodes, removedNodes} of changes) {
        for (const node of addedNodes) watch(node);
        for (const node of removedNodes) {
          if (!observer || !(node instanceof Element) || node.isConnected) continue;
          observer.unobserve(node);
          node.querySelectorAll('.cinematic-reveal').forEach(target => observer.unobserve(target));
        }
      }
    }).observe(root,{childList:true,subtree:true});
    reduced.addEventListener('change', () => watch(root));
  });
  window.CinematicMotion = {navigate};
})();
