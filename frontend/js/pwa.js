// Pulse Fitness & Wellness Hub - PWA Controller & Mobile App Experience
(function() {
  'use strict';

  let deferredPrompt = null;
  const DISMISS_KEY = 'pulse_pwa_install_dismissed_until';

  // 0. Check protocol: PWAs and Service Workers require http:// or https:// (not file://)
  if (window.location.protocol === 'file:') {
    console.warn('[Pulse PWA] Warning: Page loaded via file://. Service Workers and PWA install require a web server (e.g. http://127.0.0.1:3000 or HTTPS).');
    window.addEventListener('DOMContentLoaded', () => {
      showFileProtocolWarning();
    });
    return;
  }

  function showFileProtocolWarning() {
    const bar = document.createElement('div');
    bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#b91c1c;color:#fff;padding:12px 18px;font-size:0.85rem;font-weight:600;display:flex;align-items:center;justify-content:space-between;box-shadow:0 4px 16px rgba(0,0,0,0.5);font-family:sans-serif;';
    bar.innerHTML = `
      <div>
        <strong>⚠️ PWA Notice:</strong> You opened this file directly with <code>file:///</code>. Chrome disables Service Workers and Install prompts on file URLs. Please run <code>npm start</code> and open <code>http://127.0.0.1:3000</code> (or your HTTPS URL) to install the app.
      </div>
      <button style="background:rgba(255,255,255,0.2);border:none;color:#fff;padding:4px 10px;border-radius:6px;cursor:pointer;font-weight:bold;margin-left:12px;" onclick="this.parentElement.remove()">Dismiss</button>
    `;
    document.body.appendChild(bar);
  }

  // 1. Service Worker Registration
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js')
        .then((reg) => {
          console.log('[Pulse PWA] Service Worker registered with scope:', reg.scope);
          // Check for worker updates immediately on page load
          reg.update();
          
          reg.addEventListener('updatefound', () => {
            const installingWorker = reg.installing;
            if (!installingWorker) return;
            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                showToastNotification('App updated! Refreshing for the latest features...', 'info');
                setTimeout(() => window.location.reload(), 800);
              }
            });
          });
        })
        .catch((err) => {
          console.warn('[Pulse PWA] Service Worker registration failed:', err);
        });
    });
  }

  // 2. Connectivity Indicator (Online / Offline status)
  function showConnectivityToast(status) {
    const existing = document.getElementById('pulse-network-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'pulse-network-toast';
    toast.className = `pulse-pwa-toast ${status}`;
    toast.innerHTML = status === 'offline'
      ? '<span class="toast-dot offline"></span> You are offline. Cached pages & workout timer remain available; account sync requires internet.'
      : '<span class="toast-dot online"></span> Back online. Live server connection restored.';

    document.body.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('visible');
    }, 50);

    setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 400);
    }, 4000);
  }

  window.addEventListener('online', () => showConnectivityToast('online'));
  window.addEventListener('offline', () => showConnectivityToast('offline'));

  // 3. Helper checks
  function isInstalled() {
    return window.matchMedia('(display-mode: standalone)').matches ||
           window.navigator.standalone === true ||
           document.referrer.includes('android-app://');
  }

  function isDismissed() {
    const dismissedUntil = localStorage.getItem(DISMISS_KEY);
    if (!dismissedUntil) return false;
    return Date.now() < parseInt(dismissedUntil, 10);
  }

  function dismissInstallBanner(days = 3) {
    const banner = document.getElementById('pulse-pwa-banner');
    if (banner) {
      banner.classList.add('hiding');
      setTimeout(() => banner.remove(), 350);
    }
    const dismissUntil = Date.now() + days * 24 * 60 * 60 * 1000;
    localStorage.setItem(DISMISS_KEY, dismissUntil.toString());
  }

  // 4. Modal Guide for Chrome Desktop and iOS
  function showInstallGuideModal(reason = 'chrome') {
    const existing = document.getElementById('pulse-install-guide-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'pulse-install-guide-modal';
    modal.className = 'pulse-install-modal-backdrop';

    let guideContent = '';
    const isIos = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());

    if (isIos) {
      guideContent = `
        <div class="install-modal-step">
          <div class="step-num">1</div>
          <div class="step-desc">Tap the <strong>Share</strong> button at the bottom of Safari <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="vertical-align:-2px;"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>.</div>
        </div>
        <div class="install-modal-step">
          <div class="step-num">2</div>
          <div class="step-desc">Scroll down and select <strong>"Add to Home Screen"</strong> <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="vertical-align:-2px;"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>.</div>
        </div>
        <div class="install-modal-step">
          <div class="step-num">3</div>
          <div class="step-desc">Tap <strong>Add</strong> in the top-right corner to launch Pulse like a native app!</div>
        </div>
      `;
    } else {
      guideContent = `
        <div class="install-modal-step">
          <div class="step-num">1</div>
          <div class="step-desc">Look at Chrome's <strong>Address Bar</strong> (where the URL is typed).</div>
        </div>
        <div class="install-modal-step">
          <div class="step-num">2</div>
          <div class="step-desc">Click the <strong>Install Pulse</strong> icon <span class="install-address-icon">💻 ⤓</span> on the far right of the address bar.</div>
        </div>
        <div class="install-modal-step">
          <div class="step-num">3</div>
          <div class="step-desc">Alternatively, click Chrome's menu <strong>(⋮)</strong> &rarr; <strong>"Install Pulse Fitness & Wellness Hub..."</strong> or <strong>"Save and share"</strong>.</div>
        </div>
      `;
    }

    modal.innerHTML = `
      <div class="pulse-install-modal-card">
        <div class="install-modal-header">
          <div class="install-modal-brand">
            <img src="icons/icon-192.png" width="40" height="40" alt="Pulse">
            <div>
              <div class="install-modal-title">Install Pulse App</div>
              <div class="install-modal-subtitle">Full-Screen &bull; Instant Launch &bull; Offline Ready</div>
            </div>
          </div>
          <button type="button" class="install-modal-close" id="installGuideClose">&times;</button>
        </div>
        <div class="install-modal-body">
          ${guideContent}
        </div>
        <div class="install-modal-footer">
          <button type="button" class="btn btn-primary" id="installGuideOk" style="width:100%;justify-content:center;">Got It!</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('visible'), 50);

    const closeHandler = () => {
      modal.classList.remove('visible');
      setTimeout(() => modal.remove(), 250);
    };

    modal.querySelector('#installGuideClose').addEventListener('click', closeHandler);
    modal.querySelector('#installGuideOk').addEventListener('click', closeHandler);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeHandler();
    });
  }

  // 5. Render Install Banner
  function renderInstallBanner() {
    if (isInstalled() || isDismissed()) return;
    if (document.getElementById('pulse-pwa-banner')) return;

    const isIos = /iphone|ipad|ipod/.test(navigator.userAgent.toLowerCase());
    const banner = document.createElement('div');
    banner.id = 'pulse-pwa-banner';
    banner.className = 'pulse-pwa-install-banner';

    banner.innerHTML = `
      <div class="pwa-banner-content">
        <div class="pwa-banner-icon">
          <img src="icons/icon-192.png" alt="Pulse App" width="44" height="44">
        </div>
        <div class="pwa-banner-info">
          <div class="pwa-banner-title">Install Pulse App</div>
          <div class="pwa-banner-desc">Offline tracking, quick launch & fullscreen view</div>
        </div>
      </div>
      <div class="pwa-banner-actions">
        <button type="button" class="pwa-install-btn" id="pwa-install-trigger">⚡ Install</button>
        <button type="button" class="pwa-banner-close" id="pwa-banner-close-btn" aria-label="Dismiss">&times;</button>
      </div>
    `;

    document.body.appendChild(banner);
    setTimeout(() => banner.classList.add('visible'), 300);

    const closeBtn = banner.querySelector('#pwa-banner-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => dismissInstallBanner(3));
    }

    const installBtn = banner.querySelector('#pwa-install-trigger');
    if (installBtn) {
      installBtn.addEventListener('click', () => {
        window.pulseInstallPWA();
      });
    }
  }

  // 6. Capture beforeinstallprompt event (Chrome, Edge, Android)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    console.log('[Pulse PWA] beforeinstallprompt event captured and ready.');
    renderInstallBanner();
  });

  // 7. Hide installation options when running as an installed app
window.addEventListener('DOMContentLoaded', () => {
 if (isInstalled()) {
  document.querySelectorAll('.pulse-header-install-btn, #settingsInstallBtn')
    .forEach((btn) => {
      btn.style.display = 'none';
    });
}
  setTimeout(() => {
    if (!isInstalled() && !isDismissed()) {
      renderInstallBanner();
    }
  }, 1500);
});

// Hide installation options immediately after successful installation
window.addEventListener('appinstalled', () => {
  document.querySelectorAll('.pulse-header-install-btn, #settingsInstallBtn')
  .forEach((btn) => {
    btn.style.display = 'none';
  });

  dismissInstallBanner(30);
});
  // 8. Global Install Trigger
  window.pulseInstallPWA = async function() {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        console.log('[Pulse PWA] User install outcome:', choice.outcome);
        if (choice.outcome === 'accepted') {
          dismissInstallBanner(30);
          showToastNotification('Pulse is installing on your device! 🎉', 'success');
        }
        deferredPrompt = null;
        return choice.outcome === 'accepted';
      } catch (err) {
        console.warn('[Pulse PWA] Error calling deferredPrompt:', err);
        showInstallGuideModal('chrome');
      }
    } else {
      // If deferredPrompt is not yet fired or on Chrome Desktop/iOS:
      showInstallGuideModal('chrome');
    }
  };

  // Helper generic toast
  function showToastNotification(text, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `pulse-pwa-toast ${type} visible`;
    toast.textContent = text;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

})();
