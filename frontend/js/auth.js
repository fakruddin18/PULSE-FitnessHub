/**
 * Pulse Fitness Hub - Session-Based Authentication & Account Controller
 * Powered by Node.js + Express + MySQL (bcrypt + HTTP-only session cookies).
 */
(function() {
  'use strict';

  let currentUser = null;
  let authInitialized = false;
  const authStateListeners = [];

  function escapeHtml(text) {
    const map = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return String(text ?? '').replace(/[&<>"']/g, (m) => map[m]);
  }

  function notifyListeners(user) {
    authStateListeners.forEach((fn) => {
      try {
        fn(user);
      } catch (err) {
        console.warn('[PulseAuth] Auth listener error:', err);
      }
    });
  }

  const PulseAuth = {
    getUser() {
      return currentUser;
    },

    getUserId() {
      return currentUser ? currentUser.id : null;
    },

    isAuthenticated() {
      return Boolean(currentUser && currentUser.id);
    },

    onAuthStateChanged(callback) {
      if (typeof callback === 'function') {
        authStateListeners.push(callback);
        if (authInitialized) {
          callback(currentUser);
        }
      }
    },

    // Check current Express session via GET /api/auth/me
    async refreshSession() {
      if (!window.PulseAPI || !window.PulseAPI.auth) {
        authInitialized = true;
        updateAuthUI(null);
        return null;
      }

      const res = await window.PulseAPI.auth.me();
      const user = res && res.success && res.user ? res.user : null;
      authInitialized = true;
      updateAuthUI(user);
      return user;
    },

    // 1. Register new account in MySQL (bcrypt hashed password + new session)
    async register(email, password, displayName) {
      if (!window.PulseAPI || !window.PulseAPI.auth) {
        throw new Error('API client is not ready.');
      }

      const res = await window.PulseAPI.auth.register({
        displayName: (displayName || '').trim(),
        email: (email || '').trim(),
        password
      });

      if (!res || !res.success || !res.user) {
        throw new Error((res && res.error) || 'Registration failed.');
      }

      authInitialized = true;
      updateAuthUI(res.user);
      window.dispatchEvent(new CustomEvent('pulse:auth-changed', { detail: { user: res.user } }));
      return res.user;
    },

    // 2. Sign In with Email & Password
    async login(email, password) {
      if (!window.PulseAPI || !window.PulseAPI.auth) {
        throw new Error('API client is not ready.');
      }

      const res = await window.PulseAPI.auth.login({
        email: (email || '').trim(),
        password
      });

      if (!res || !res.success || !res.user) {
        throw new Error((res && res.error) || 'Sign in failed.');
      }

      authInitialized = true;
      updateAuthUI(res.user);
      window.dispatchEvent(new CustomEvent('pulse:auth-changed', { detail: { user: res.user } }));
      return res.user;
    },

    // 3. Sign Out (destroys server session & clears HTTP-only cookie)
    async logout() {
      try {
        if (window.PulseAPI && window.PulseAPI.auth) {
          await window.PulseAPI.auth.logout();
        }
      } catch (err) {
        console.warn('[PulseAuth] Logout note:', err.message);
      }
      currentUser = null;
      updateAuthUI(null);
      window.dispatchEvent(new CustomEvent('pulse:auth-changed', { detail: { user: null } }));
      if (window.showToast) {
        window.showToast('Signed out successfully.');
      }
    },

    // Open Auth Modal
    showModal(defaultTab = 'login') {
      createAuthModal();
      const modal = document.getElementById('pulseAuthModal');
      if (modal) {
        modal.classList.add('visible');
        switchTab(defaultTab);
      }
    },

    // Close Auth Modal
    hideModal() {
      const modal = document.getElementById('pulseAuthModal');
      if (modal) modal.classList.remove('visible');
    }
  };

  function switchTab(tab) {
    const loginForm = document.getElementById('authLoginForm');
    const registerForm = document.getElementById('authRegisterForm');
    const loginTabBtn = document.getElementById('authTabLogin');
    const regTabBtn = document.getElementById('authTabRegister');
    const errBox = document.getElementById('authErrorMessage');
    const successBox = document.getElementById('authSuccessMessage');

    if (errBox) {
      errBox.textContent = '';
      errBox.style.display = 'none';
    }
    if (successBox) {
      successBox.textContent = '';
      successBox.style.display = 'none';
    }

    if (tab === 'register') {
      if (loginForm) loginForm.style.display = 'none';
      if (registerForm) registerForm.style.display = 'block';
      if (loginTabBtn) loginTabBtn.classList.remove('active');
      if (regTabBtn) regTabBtn.classList.add('active');
    } else {
      if (loginForm) loginForm.style.display = 'block';
      if (registerForm) registerForm.style.display = 'none';
      if (loginTabBtn) loginTabBtn.classList.add('active');
      if (regTabBtn) regTabBtn.classList.remove('active');
    }
  }

  // Create & Inject Auth Modal into DOM (preserves existing modal styling)
  function createAuthModal() {
    if (document.getElementById('pulseAuthModal')) return;

    const modal = document.createElement('div');
    modal.id = 'pulseAuthModal';
    modal.className = 'pulse-auth-modal-backdrop';

    modal.innerHTML = `
      <div class="pulse-auth-modal-card">
        <button type="button" class="auth-modal-close" id="authModalCloseBtn" aria-label="Close">&times;</button>

        <div class="auth-modal-brand">
          <div class="auth-brand-logo">
            <svg viewBox="0 0 24 24" fill="none" width="28" height="28">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="#06b6d4"/>
              <path d="M3 12h4l2-5 3 10 2-6 2 3h4" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="auth-modal-title">Pulse Account</div>
          <div class="auth-modal-sub">Securely save your fitness data in your personal account</div>
        </div>

        <div class="auth-modal-tabs">
          <button type="button" class="auth-tab-btn active" id="authTabLogin">Sign In</button>
          <button type="button" class="auth-tab-btn" id="authTabRegister">Create Account</button>
        </div>

        <div id="authErrorMessage" class="auth-feedback-box error" style="display:none;"></div>
        <div id="authSuccessMessage" class="auth-feedback-box success" style="display:none;"></div>

        <!-- 1. Sign In Form -->
        <form id="authLoginForm" class="auth-form-body">
          <div class="auth-input-group">
            <label for="loginEmail">Email Address</label>
            <input type="email" id="loginEmail" placeholder="name@example.com" required autocomplete="email">
          </div>
          <div class="auth-input-group">
            <label for="loginPassword">Password</label>
            <input type="password" id="loginPassword" placeholder="••••••••" required autocomplete="current-password">
          </div>
          <button type="submit" class="auth-submit-btn" id="loginSubmitBtn">
            <span>Sign In to Pulse</span>
          </button>
        </form>

        <!-- 2. Register Form -->
        <form id="authRegisterForm" class="auth-form-body" style="display:none;">
          <div class="auth-input-group">
            <label for="regName">Your Name</label>
            <input type="text" id="regName" placeholder="e.g. Munna" maxlength="80" required autocomplete="name">
          </div>
          <div class="auth-input-group">
            <label for="regEmail">Email Address</label>
            <input type="email" id="regEmail" placeholder="name@example.com" required autocomplete="email">
          </div>
          <div class="auth-input-group">
            <label for="regPassword">Password (min. 8 characters)</label>
            <input type="password" id="regPassword" placeholder="••••••••" minlength="8" maxlength="72" required autocomplete="new-password">
          </div>
          <button type="submit" class="auth-submit-btn" id="regSubmitBtn">
            <span>Create Free Account</span>
          </button>
        </form>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('#authModalCloseBtn').addEventListener('click', () => PulseAuth.hideModal());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) PulseAuth.hideModal();
    });

    modal.querySelector('#authTabLogin').addEventListener('click', () => switchTab('login'));
    modal.querySelector('#authTabRegister').addEventListener('click', () => switchTab('register'));

    const errBox = modal.querySelector('#authErrorMessage');
    const successBox = modal.querySelector('#authSuccessMessage');

    function showError(msg) {
      errBox.textContent = msg;
      errBox.style.display = 'block';
      successBox.style.display = 'none';
    }

    // Login Submit
    modal.querySelector('#authLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      const email = modal.querySelector('#loginEmail').value;
      const pass = modal.querySelector('#loginPassword').value;
      const btn = modal.querySelector('#loginSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Signing in...';

      try {
        const user = await PulseAuth.login(email, pass);
        modal.querySelector('#authLoginForm').reset();
        PulseAuth.hideModal();
        if (window.showToast) window.showToast(`Welcome back, ${user.displayName}!`);
      } catch (err) {
        showError(err.message || 'Sign in failed. Please try again.');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In to Pulse';
      }
    });

    // Register Submit
    modal.querySelector('#authRegisterForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      const name = modal.querySelector('#regName').value;
      const email = modal.querySelector('#regEmail').value;
      const pass = modal.querySelector('#regPassword').value;
      const btn = modal.querySelector('#regSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Creating account...';

      try {
        const user = await PulseAuth.register(email, pass, name);
        modal.querySelector('#authRegisterForm').reset();
        PulseAuth.hideModal();
        if (window.showToast) window.showToast(`Account created! Welcome to Pulse, ${user.displayName} 🎉`);
      } catch (err) {
        showError(err.message || 'Could not create account. Please try again.');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create Free Account';
      }
    });
  }

  // Update header avatars, welcome title, and click handlers
  function updateAuthUI(user) {
    currentUser = user;

    const avatars = document.querySelectorAll('.user-avatar-pill, .top-user-avatar');
    avatars.forEach((av) => {
      if (user) {
        const initial = (user.displayName || user.email || 'U').charAt(0).toUpperCase();
        av.textContent = initial;
        av.title = `${user.displayName || user.email} (Click to manage account)`;
        av.classList.add('logged-in');
      } else {
        const fallbackName = (window.pulseStore && window.pulseStore.getData()?.profile?.name) || 'M';
        av.textContent = fallbackName.charAt(0).toUpperCase();
        av.title = 'Guest Mode (Click to Sign In / Create Account)';
        av.classList.remove('logged-in');
      }

      av.onclick = (e) => {
        e.stopPropagation();
        if (user) {
          showUserDropdown(av, user);
        } else {
          PulseAuth.showModal('login');
        }
      };
    });

    const welcomeUser = document.getElementById('welcomeUser');
    if (welcomeUser) {
      const localName = (window.pulseStore && window.pulseStore.getData()?.profile?.name) || 'Munna';
      const name = user ? (user.displayName || user.email.split('@')[0]) : localName;
      welcomeUser.innerHTML = `Welcome back, <span class="user-highlight">${escapeHtml(name)}</span> 👋`;
    }

    notifyListeners(user);
  }

  // User Profile Dropdown Menu
  function showUserDropdown(anchorEl, user) {
    const existing = document.getElementById('pulseUserDropdown');
    if (existing) {
      existing.remove();
      return;
    }

    const rect = anchorEl.getBoundingClientRect();
    const dropdown = document.createElement('div');
    dropdown.id = 'pulseUserDropdown';
    dropdown.className = 'pulse-user-dropdown';
    dropdown.style.cssText = `
      position: fixed;
      top: ${rect.bottom + 8}px;
      right: ${Math.max(8, window.innerWidth - rect.right)}px;
      z-index: 10005;
      background: rgba(11, 16, 34, 0.95);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(6, 182, 212, 0.3);
      border-radius: 16px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7);
      padding: 12px;
      min-width: 220px;
      animation: fadeInDown 0.2s ease;
    `;

    dropdown.innerHTML = `
      <div style="padding: 6px 8px 10px; border-bottom: 1px solid rgba(255,255,255,0.08);">
        <div style="font-weight: 700; color: #fff; font-size: 0.9rem;">${escapeHtml(user.displayName || 'User')}</div>
        <div style="font-size: 0.75rem; color: #94a3b8; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(user.email || '')}</div>
        <div style="display:inline-flex; align-items:center; gap:5px; margin-top:6px; font-size:0.7rem; color:#10b981; font-weight:600;">
          <span style="width:6px; height:6px; border-radius:50%; background:#10b981; box-shadow:0 0 6px #10b981;"></span>
          Session Active
        </div>
      </div>
      <div style="padding-top: 8px; display:flex; flex-direction:column; gap:4px;">
        <a href="settings.html" style="color:#cbd5e1; font-size:0.82rem; padding:8px 10px; border-radius:8px; text-decoration:none; display:flex; align-items:center; gap:8px;" onmouseover="this.style.background='rgba(255,255,255,0.06)'" onmouseout="this.style.background='transparent'">
          <span>⚙️</span> Settings & Goals
        </a>
        <button type="button" id="dropdownLogoutBtn" style="background:transparent; border:none; color:#f43f5e; font-size:0.82rem; font-weight:600; padding:8px 10px; border-radius:8px; cursor:pointer; text-align:left; display:flex; align-items:center; gap:8px;" onmouseover="this.style.background='rgba(244,63,94,0.1)'" onmouseout="this.style.background='transparent'">
          <span>🚪</span> Sign Out
        </button>
      </div>
    `;

    document.body.appendChild(dropdown);

    dropdown.querySelector('#dropdownLogoutBtn').addEventListener('click', () => {
      dropdown.remove();
      PulseAuth.logout();
    });

    const closeMenu = (e) => {
      if (!dropdown.contains(e.target) && e.target !== anchorEl) {
        dropdown.remove();
        document.removeEventListener('click', closeMenu);
      }
    };
    setTimeout(() => document.addEventListener('click', closeMenu), 50);
  }

  // Handle session expiration events from PulseAPI
  window.addEventListener('pulse:unauthorized', () => {
    if (currentUser) {
      currentUser = null;
      updateAuthUI(null);
      if (window.showToast) {
        window.showToast('Your session has expired. Please sign in again.');
      }
      PulseAuth.showModal('login');
    }
  });

  // Initialize on DOM load
  window.addEventListener('DOMContentLoaded', () => {
    createAuthModal();
    PulseAuth.refreshSession();
  });

  window.PulseAuth = PulseAuth;
})();
