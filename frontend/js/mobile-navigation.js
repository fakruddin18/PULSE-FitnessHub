// Pulse mobile app navigation: keep the app shell alive and swap page views without a full reload.
(function () {
  'use strict';

  const PAGE_SCRIPTS = {
    'index.html': { src: 'js/dashboard.js', event: 'pulse:page-ready-dashboard' },
    'workouts.html': { src: 'js/workouts.js', event: 'pulse:page-ready-workouts' },
    'nutrition.html': { src: 'js/nutrition.js', event: 'pulse:page-ready-nutrition' },
    'analytics.html': { src: 'js/analytics.js', event: 'pulse:page-ready-analytics' },
    'settings.html': { src: 'js/settings.js', event: 'pulse:page-ready-settings' }
  };

  const views = new Map();
  const loadedScripts = new Set();
  let currentPage = pageName(location.pathname);
  let navigating = false;

  function pageName(path) {
    const name = path.split('/').filter(Boolean).pop() || 'index.html';
    return PAGE_SCRIPTS[name] ? name : null;
  }

  function isMobileApp() {
    return window.matchMedia('(max-width: 768px)').matches ||
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
  }

  function rememberCurrentView() {
    const main = document.querySelector('.pulse-main-viewport');
    const nav = document.querySelector('.mobile-bottom-nav');
    const styles = Array.from(document.head.querySelectorAll('style[data-pulse-page-style]'))
      .filter((style) => style.dataset.pulsePageStyle === currentPage)
      .map((style) => style.textContent);

    if (main && nav) views.set(currentPage, { main, nav, title: document.title, styles });
  }

  function loadPageScript(page) {
    const config = PAGE_SCRIPTS[page];
    if (!config || loadedScripts.has(page)) return Promise.resolve(false);

    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = config.src;
      script.dataset.pulsePageScript = page;
      script.onload = () => {
        loadedScripts.add(page);
        document.dispatchEvent(new Event(config.event));
        resolve(true);
      };
      script.onerror = () => reject(new Error('Could not load ' + config.src));
      document.body.appendChild(script);
    });
  }

  function setActiveNavigation(root, page) {
    if (!root) return;
    root.querySelectorAll('a[href]').forEach((link) => {
      const target = pageName(new URL(link.href, location.href).pathname);
      if (target) {
        link.classList.toggle('active', target === page);
        if (target === page) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
    });
  }

  async function createView(page) {
    const response = await fetch(page, { credentials: 'same-origin' });
    if (!response.ok) throw new Error('Page request failed: ' + response.status);
    const html = await response.text();
    const parsed = new DOMParser().parseFromString(html, 'text/html');
    const main = parsed.querySelector('.pulse-main-viewport');
    const nav = parsed.querySelector('.mobile-bottom-nav');
    if (!main || !nav) throw new Error('The requested page is missing its app layout.');
    return {
      main: document.importNode(main, true),
      nav: document.importNode(nav, true),
      title: parsed.title || document.title,
      styles: Array.from(parsed.head.querySelectorAll('style')).map((style) => style.textContent)
    };
  }

  function applyPageStyles(view, page) {
    document.head.querySelectorAll('style[data-pulse-page-style]').forEach((style) => style.remove());

    (view.styles || []).forEach((cssText, index) => {
      const style = document.createElement('style');
      style.dataset.pulsePageStyle = page;
      style.dataset.pulsePageStyleIndex = String(index);
      style.textContent = cssText;
      document.head.appendChild(style);
    });
  }

  async function navigateTo(page, pushHistory) {
    if (!PAGE_SCRIPTS[page] || page === currentPage || navigating || !isMobileApp()) return;
    navigating = true;
    const oldPage = currentPage;

    try {
      rememberCurrentView();
      let nextView = views.get(page);
      if (!nextView) {
        nextView = await createView(page);
        views.set(page, nextView);
      }

      applyPageStyles(nextView, page);

      const currentMain = document.querySelector('.pulse-main-viewport');
      const currentNav = document.querySelector('.mobile-bottom-nav');
      if (!currentMain || !currentNav) throw new Error('Pulse app shell is unavailable.');

      currentMain.replaceWith(nextView.main);
      currentNav.replaceWith(nextView.nav);
      currentPage = page;
      document.title = nextView.title;
      setActiveNavigation(document, page);

      if (pushHistory) history.pushState({ pulsePage: page }, '', page);
      nextView.main.scrollTop = 0;
      nextView.main.classList.remove('pulse-view-enter');
      void nextView.main.offsetWidth;
      nextView.main.classList.add('pulse-view-enter');

      const scriptWasLoaded = loadedScripts.has(page);
      await loadPageScript(page);
      if (scriptWasLoaded) {
        document.dispatchEvent(new CustomEvent('pulse:page-activated', { detail: { page } }));
      }
    } catch (error) {
      console.warn('[Pulse Navigation] Switching view failed; using normal page navigation.', error);
      location.href = page;
    } finally {
      navigating = false;
    }
  }

  function installStyles() {
    if (document.getElementById('pulse-mobile-navigation-styles')) return;
    const style = document.createElement('style');
    style.id = 'pulse-mobile-navigation-styles';
    style.textContent = `
      @keyframes pulseViewEnter {
        from { opacity: .72; transform: translateY(5px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .pulse-view-enter { animation: pulseViewEnter 180ms ease-out both; }
      @media (prefers-reduced-motion: reduce) {
        .pulse-view-enter { animation: none; }
      }
    `;
    document.head.appendChild(style);
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin) return;
    const page = pageName(url.pathname);
    if (!page || !isMobileApp()) return;
    event.preventDefault();
    navigateTo(page, true);
  });

  window.addEventListener('popstate', (event) => {
    const page = pageName(location.pathname);
    if (page && page !== currentPage && isMobileApp()) navigateTo(page, false);
  });

  window.addEventListener('DOMContentLoaded', () => {
    installStyles();
    if (!PAGE_SCRIPTS[currentPage]) currentPage = 'index.html';
    document.head.querySelectorAll('style:not(#pulse-mobile-navigation-styles)').forEach((style) => {
      style.dataset.pulsePageStyle = currentPage;
    });
    rememberCurrentView();
    setActiveNavigation(document, currentPage);
    const config = PAGE_SCRIPTS[currentPage];
    if (config) {
      loadedScripts.add(currentPage); // Its page controller was loaded by the original HTML document.
      document.dispatchEvent(new Event(config.event));
    }
  });
})();
