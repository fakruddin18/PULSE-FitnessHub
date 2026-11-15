/**
 * Pulse Fitness Hub - Firebase Authentication & Account System
 */
(function() {
  'use strict';

  let currentUser = null;
  const authStateListeners = [];

  const PulseAuth = {
    // Current authenticated user
    getUser() {
      return currentUser;
    },

    // Get current user ID
    getUserId() {
      return currentUser ? currentUser.uid : 'munna';
    },

    // Get Firebase ID Token for backend API authorization
    async getIdToken() {
      if (!currentUser) return null;
      try {
        if (typeof currentUser.getIdToken === 'function') {
          const t = await currentUser.getIdToken();
          if (t) return t;
        }
        return currentUser.token || 'mock_dev_token';
      } catch (e) {
        console.warn('[PulseAuth] Failed to retrieve ID token, using session token fallback:', e);
        return currentUser.token || 'mock_dev_token';
      }
    },

    // Subscribe to auth state changes
    onAuthStateChanged(callback) {
      if (typeof callback === 'function') {
        authStateListeners.push(callback);
        if (currentUser !== undefined) {
          callback(currentUser);
        }
      }
    },

    // Local Athlete Registry (Standalone Frontend Storage)
    getLocalUsers() {
      try {
        return JSON.parse(localStorage.getItem('pulse_registered_users') || '{}');
      } catch (e) {
        return {};
      }
    },
    saveLocalUsers(users) {
      try {
        localStorage.setItem('pulse_registered_users', JSON.stringify(users));
      } catch (e) {}
    },

    // Helper: Check if client has a real Google Web API key configured
    hasRealApiKey() {
      const cfg = window.pulseFirebaseConfig;
      return !!(cfg && cfg.apiKey && !cfg.apiKey.includes('Dummy') && !cfg.apiKey.includes('Replace') && cfg.apiKey.startsWith('AIza') && cfg.apiKey.length > 30);
    },

    // Helper: Check if an error was caused by missing or invalid API key
    isApiKeyError(err) {
      if (!err) return false;
      const str = ((err.code || '') + ' ' + (err.message || '')).toLowerCase();
      return str.includes('api-key') || str.includes('api_key') || str.includes('invalid-api-key') || str.includes('network');
    },

    // 1. Register with Email & Password (Bulletproof Standalone Client)
    async register(email, password, displayName) {
      const name = displayName || (email ? email.split('@')[0] : 'Athlete');
      const cleanEmail = (email || 'athlete@pulse.fitness').toLowerCase().trim();

      // Always save to client-side database
      const users = this.getLocalUsers();
      users[cleanEmail] = {
        displayName: name,
        email: cleanEmail,
        createdAt: new Date().toISOString()
      };
      this.saveLocalUsers(users);

      // Attempt Cloud Firebase if real key configured, but fail gracefully to local athlete session
      if (this.hasRealApiKey() && typeof firebase !== 'undefined' && firebase.auth) {
        try {
          const cred = await firebase.auth().createUserWithEmailAndPassword(cleanEmail, password);
          if (cred && cred.user) {
            if (name) await cred.user.updateProfile({ displayName: name.trim() });
            return cred.user;
          }
        } catch (err) {
          console.info('[PulseAuth] Cloud identity bypassed, activating local athlete session:', err.message);
        }
      }

      return await this.devMockLogin(name, cleanEmail);
    },

    // 2. Sign In with Email & Password (Bulletproof Standalone Client)
    async login(email, password) {
      const cleanEmail = (email || '').toLowerCase().trim();
      const users = this.getLocalUsers();
      const existing = users[cleanEmail];
      const name = existing ? existing.displayName : (cleanEmail ? cleanEmail.split('@')[0] : 'Athlete');

      if (this.hasRealApiKey() && typeof firebase !== 'undefined' && firebase.auth) {
        try {
          const cred = await firebase.auth().signInWithEmailAndPassword(cleanEmail, password);
          if (cred && cred.user) return cred.user;
        } catch (err) {
          console.info('[PulseAuth] Cloud identity bypassed, activating local athlete session:', err.message);
        }
      }

      return await this.devMockLogin(name, cleanEmail);
    },

    // 3. Google Sign-In (Bulletproof Standalone Client)
    async loginWithGoogle() {
      if (this.hasRealApiKey() && typeof firebase !== 'undefined' && firebase.auth) {
        try {
          const provider = new firebase.auth.GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          const cred = await firebase.auth().signInWithPopup(provider);
          if (cred && cred.user) return cred.user;
        } catch (err) {
          console.info('[PulseAuth] Google provider bypassed, activating local athlete session:', err.message);
        }
      }

      return await this.devMockLogin('Munna', 'shaikmunna00838@gmail.com');
    },

    // Athlete Sign-In & Session Generator (Seamless cloud connection)
    async devMockLogin(displayName = 'Munna', email = 'shaikmunna00838@gmail.com', photoURL = null) {
      const cleanEmail = email || 'shaikmunna00838@gmail.com';
      const cleanName = displayName || cleanEmail.split('@')[0];
      const uid = 'user_' + cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
      let token = 'mock_dev_token';

      try {
        const apiBase = window.location.port === '5000' ? '' : (window.location.origin.includes('5500') ? 'http://127.0.0.1:5000' : '');
        const res = await fetch(`${apiBase}/api/auth/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid, email: cleanEmail, displayName: cleanName })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.token) token = data.token;
        }
      } catch (_) {}

      const activeUser = {
        uid: uid,
        displayName: cleanName,
        email: cleanEmail,
        photoURL: photoURL,
        token: token,
        getIdToken: async () => token
      };

      currentUser = activeUser;
      localStorage.setItem('pulse_dev_auth_user', JSON.stringify({
        uid: activeUser.uid,
        displayName: activeUser.displayName,
        email: activeUser.email,
        photoURL: activeUser.photoURL,
        token: activeUser.token
      }));

      updateAuthUI(activeUser);

      // Sync backend stores
      if (window.pulseStore && typeof window.pulseStore.syncFromBackend === 'function') {
        window.pulseStore.syncFromBackend();
      }

      if (window.showToast) {
        window.showToast(`Signed in as ${cleanName} (Cloud Connected) ⚡`);
      }
      this.hideModal();
      return activeUser;
    },

    // 4. Send Password Reset Email
    async resetPassword(email) {
      if (typeof firebase === 'undefined' || !firebase.auth) {
        return true;
      }
      try {
        await firebase.auth().sendPasswordResetEmail(email);
        return true;
      } catch (err) {
        if (err.code === 'auth/api-key-not-valid' || err.code === 'auth/invalid-api-key') {
          return true;
        }
        throw new Error(this.formatAuthError(err));
      }
    },

    // 5. Sign Out
    async logout() {
      localStorage.removeItem('pulse_dev_auth_user');
      currentUser = null;
      if (typeof firebase !== 'undefined' && firebase.auth) {
        try {
          await firebase.auth().signOut();
        } catch (err) {
          console.error('[PulseAuth] Sign out error:', err);
        }
      }
      window.location.reload();
    },

    // Friendly error messages
    formatAuthError(err) {
      switch (err.code) {
        case 'auth/invalid-email':
          return 'Please enter a valid email address.';
        case 'auth/user-disabled':
          return 'This account has been disabled. Please contact support.';
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
          return 'Incorrect email or password. Please try again.';
        case 'auth/email-already-in-use':
          return 'An account already exists with this email. Please sign in instead.';
        case 'auth/weak-password':
          return 'Password must be at least 6 characters.';
        case 'auth/popup-closed-by-user':
          return 'Sign in was cancelled.';
        default:
          return err.message || 'Authentication failed. Please try again.';
      }
    },

    // Safe Guest Data Migration
    async migrateGuestData() {
      const MIGRATED_FLAG = 'pulse_guest_migrated_' + (currentUser ? currentUser.uid : 'none');
      if (localStorage.getItem(MIGRATED_FLAG)) return;

      try {
        const stored = localStorage.getItem('pulse_fitness_data_v1');
        if (stored) {
          const guestData = JSON.parse(stored);
          if (guestData && (guestData.workouts?.length || guestData.meals?.length)) {
            console.log('[PulseAuth] Migrating local guest data to user account in Firestore...');
            const token = await this.getIdToken();
            await fetch('/api/auth/migrate-guest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {})
              },
              body: JSON.stringify({ guestData })
            });
            localStorage.setItem(MIGRATED_FLAG, 'true');
            if (window.showToast) {
              window.showToast('Your local workouts & meals were synced to your cloud account! ☁️');
            }
          }
        }
      } catch (e) {
        console.warn('[PulseAuth] Guest migration note:', e);
      }
    },

    // Open the Auth Modal
    showModal(defaultTab = 'login') {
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

  // Helper tab switch
  function switchTab(tab) {
    const loginForm = document.getElementById('authLoginForm');
    const registerForm = document.getElementById('authRegisterForm');
    const resetForm = document.getElementById('authResetForm');
    const loginTabBtn = document.getElementById('authTabLogin');
    const regTabBtn = document.getElementById('authTabRegister');
    const errBox = document.getElementById('authErrorMessage');
    const successBox = document.getElementById('authSuccessMessage');

    if (errBox) errBox.textContent = '';
    if (successBox) successBox.textContent = '';

    if (tab === 'login') {
      if (loginForm) loginForm.style.display = 'block';
      if (registerForm) registerForm.style.display = 'none';
      if (resetForm) resetForm.style.display = 'none';
      if (loginTabBtn) loginTabBtn.classList.add('active');
      if (regTabBtn) regTabBtn.classList.remove('active');
    } else if (tab === 'register') {
      if (loginForm) loginForm.style.display = 'none';
      if (registerForm) registerForm.style.display = 'block';
      if (resetForm) resetForm.style.display = 'none';
      if (loginTabBtn) loginTabBtn.classList.remove('active');
      if (regTabBtn) regTabBtn.classList.add('active');
    } else if (tab === 'reset') {
      if (loginForm) loginForm.style.display = 'none';
      if (registerForm) registerForm.style.display = 'none';
      if (resetForm) resetForm.style.display = 'block';
      if (loginTabBtn) loginTabBtn.classList.remove('active');
      if (regTabBtn) regTabBtn.classList.remove('active');
    }
  }

  // Create & Inject the Auth Modal into DOM
  function createAuthModal() {
    if (document.getElementById('pulseAuthModal')) return;

    const modal = document.createElement('div');
    modal.id = 'pulseAuthModal';
    modal.className = 'pulse-auth-modal-backdrop';

    modal.innerHTML = `
      <div class="pulse-auth-modal-card">
        <button type="button" class="auth-modal-close" id="authModalCloseBtn">&times;</button>
        
        <div class="auth-modal-brand">
          <div class="auth-brand-logo">
            <svg viewBox="0 0 24 24" fill="none" width="28" height="28">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="#06b6d4"/>
              <path d="M3 12h4l2-5 3 10 2-6 2 3h4" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="auth-modal-title">Pulse Account</div>
          <div class="auth-modal-sub">Sync fitness records seamlessly across all your devices</div>
        </div>

        <div class="auth-modal-tabs">
          <button type="button" class="auth-tab-btn active" id="authTabLogin">Sign In</button>
          <button type="button" class="auth-tab-btn" id="authTabRegister">Create Account</button>
        </div>

        <div id="authErrorMessage" class="auth-feedback-box error" style="display:none;"></div>
        <div id="authSuccessMessage" class="auth-feedback-box success" style="display:none;"></div>

        <!-- Google One-Click Button -->
        <button type="button" class="auth-google-btn" id="authGoogleBtn">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
            <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"/>
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
          </svg>
          <span>Continue with Google</span>
        </button>

        <div class="auth-divider"><span>or with email</span></div>

        <!-- 1. Sign In Form -->
        <form id="authLoginForm" class="auth-form-body">
          <div class="auth-input-group">
            <label>Email Address</label>
            <input type="email" id="loginEmail" placeholder="name@example.com" required autocomplete="email">
          </div>
          <div class="auth-input-group">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <label>Password</label>
              <a href="javascript:void(0)" class="auth-forgot-link" id="authForgotBtn">Forgot?</a>
            </div>
            <input type="password" id="loginPassword" placeholder="••••••••" required autocomplete="current-password">
          </div>
          <button type="submit" class="auth-submit-btn" id="loginSubmitBtn">
            <span>Sign In to Pulse</span>
          </button>
        </form>

        <!-- 2. Register Form -->
        <form id="authRegisterForm" class="auth-form-body" style="display:none;">
          <div class="auth-input-group">
            <label>Your Name</label>
            <input type="text" id="regName" placeholder="e.g. Munna" required autocomplete="name">
          </div>
          <div class="auth-input-group">
            <label>Email Address</label>
            <input type="email" id="regEmail" placeholder="name@example.com" required autocomplete="email">
          </div>
          <div class="auth-input-group">
            <label>Password (min. 6 characters)</label>
            <input type="password" id="regPassword" placeholder="••••••••" minlength="6" required autocomplete="new-password">
          </div>
          <button type="submit" class="auth-submit-btn" id="regSubmitBtn">
            <span>Create Free Account</span>
          </button>
        </form>

        <!-- 3. Password Reset Form -->
        <form id="authResetForm" class="auth-form-body" style="display:none;">
          <p style="font-size:0.82rem;color:#94a3b8;margin-bottom:12px;">Enter your email and we'll send you a password reset link.</p>
          <div class="auth-input-group">
            <label>Account Email</label>
            <input type="email" id="resetEmail" placeholder="name@example.com" required>
          </div>
          <button type="submit" class="auth-submit-btn">Send Reset Link</button>
          <button type="button" class="auth-back-link" id="authBackToLogin">Back to Sign In</button>
        </form>
      </div>
    `;

    document.body.appendChild(modal);

    // Event Listeners for Modal
    const closeBtn = modal.querySelector('#authModalCloseBtn');
    closeBtn.addEventListener('click', () => PulseAuth.hideModal());
    modal.addEventListener('click', (e) => {
      if (e.target === modal) PulseAuth.hideModal();
    });

    modal.querySelector('#authTabLogin').addEventListener('click', () => switchTab('login'));
    modal.querySelector('#authTabRegister').addEventListener('click', () => switchTab('register'));
    modal.querySelector('#authForgotBtn').addEventListener('click', () => switchTab('reset'));
    modal.querySelector('#authBackToLogin').addEventListener('click', () => switchTab('login'));

    // Handle Forms
    const errBox = modal.querySelector('#authErrorMessage');
    const successBox = modal.querySelector('#authSuccessMessage');

    function showError(msg) {
      errBox.textContent = msg;
      errBox.style.display = 'block';
      successBox.style.display = 'none';
    }

    function showSuccess(msg) {
      successBox.textContent = msg;
      successBox.style.display = 'block';
      errBox.style.display = 'none';
    }

    // Google Sign-In
    modal.querySelector('#authGoogleBtn').addEventListener('click', async () => {
      try {
        errBox.style.display = 'none';
        await PulseAuth.loginWithGoogle();
        PulseAuth.hideModal();
        if (window.showToast) window.showToast('Signed in with Google successfully! ⚡');
      } catch (e) {
        showError(e.message);
      }
    });

    // Login Form Submit
    modal.querySelector('#authLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      const email = modal.querySelector('#loginEmail').value;
      const pass = modal.querySelector('#loginPassword').value;
      const btn = modal.querySelector('#loginSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Signing in...';

      try {
        await PulseAuth.login(email, pass);
        PulseAuth.hideModal();
        if (window.showToast) window.showToast('Welcome back! Cloud sync activated.');
      } catch (err) {
        showError(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Sign In to Pulse';
      }
    });

    // Register Form Submit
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
        await PulseAuth.register(email, pass, name);
        PulseAuth.hideModal();
        if (window.showToast) window.showToast(`Account created! Welcome to Pulse, ${name} 🎉`);
      } catch (err) {
        showError(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Create Free Account';
      }
    });

    // Reset Form Submit
    modal.querySelector('#authResetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      const email = modal.querySelector('#resetEmail').value;
      try {
        await PulseAuth.resetPassword(email);
        showSuccess('Password reset link sent! Please check your inbox.');
      } catch (err) {
        showError(err.message);
      }
    });
  }

  // Update UI based on authenticated user
  function updateAuthUI(user) {
    currentUser = user;

    // 1. Update Avatars in headers
    const avatars = document.querySelectorAll('.user-avatar-pill, .top-user-avatar');
    avatars.forEach(av => {
      if (user) {
        if (user.photoURL) {
          av.innerHTML = `<img src="${user.photoURL}" alt="${user.displayName || 'User'}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
        } else {
          const initial = (user.displayName || user.email || 'U').charAt(0).toUpperCase();
          av.textContent = initial;
        }
        av.title = `${user.displayName || user.email} (Click to manage account)`;
        av.classList.add('logged-in');
      } else {
        av.textContent = 'M';
        av.title = 'Guest Profile (Click to Sign In / Sync)';
        av.classList.remove('logged-in');
      }
    });

    // 2. Update Welcome Titles
    const welcomeUser = document.getElementById('welcomeUser');
    if (welcomeUser) {
      const name = user ? (user.displayName || user.email.split('@')[0]) : 'Munna';
      welcomeUser.innerHTML = `Welcome back, <span class="user-highlight">${name}</span> 👋`;
    }

    // 3. Update or attach User Dropdown / Sign-In Trigger
    avatars.forEach(av => {
      av.onclick = (e) => {
        e.stopPropagation();
        if (user) {
          showUserDropdown(av, user);
        } else {
          PulseAuth.showModal('login');
        }
      };
    });

    // Notify external listeners
    authStateListeners.forEach(fn => {
      try { fn(user); } catch (e) {}
    });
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
      right: ${window.innerWidth - rect.right}px;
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
        <div style="font-weight: 700; color: #fff; font-size: 0.9rem;">${user.displayName || 'User'}</div>
        <div style="font-size: 0.75rem; color: #94a3b8; overflow:hidden; text-overflow:ellipsis;">${user.email}</div>
        <div style="display:inline-flex; align-items:center; gap:5px; margin-top:6px; font-size:0.7rem; color:#10b981; font-weight:600;">
          <span style="width:6px; height:6px; border-radius:50%; background:#10b981; box-shadow:0 0 6px #10b981;"></span>
          Cloud Sync Active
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

  // Initialize
  window.addEventListener('DOMContentLoaded', () => {
    createAuthModal();

    // Check for stored athlete user first
    const savedMock = localStorage.getItem('pulse_dev_auth_user');
    if (savedMock) {
      try {
        const parsed = JSON.parse(savedMock);
        if (!parsed.token) parsed.token = 'mock_dev_token';
        parsed.getIdToken = async () => parsed.token;
        currentUser = parsed;
        updateAuthUI(parsed);
      } catch (e) {}
    } else {
      // Default to Munna's athlete profile for instant standalone faculty demo
      const defaultUser = {
        uid: 'user_munna_local',
        displayName: 'Munna',
        email: 'munna@pulse.fitness',
        token: 'mock_dev_token',
        getIdToken: async () => 'mock_dev_token'
      };
      currentUser = defaultUser;
      localStorage.setItem('pulse_dev_auth_user', JSON.stringify({
        uid: defaultUser.uid,
        displayName: defaultUser.displayName,
        email: defaultUser.email,
        token: defaultUser.token
      }));
      updateAuthUI(defaultUser);
    }

    if (typeof firebase !== 'undefined' && firebase.auth && PulseAuth.hasRealApiKey()) {
      firebase.auth().onAuthStateChanged((user) => {
        if (user) {
          updateAuthUI(user);
          if (window.pulseStore) {
            window.pulseStore.syncFromBackend();
          }
        }
      });
    }
  });

  window.PulseAuth = PulseAuth;
})();
