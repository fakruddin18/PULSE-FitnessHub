/**
 * Pulse Fitness Hub - Client-Side Firebase Configuration
 */
(function() {
  'use strict';

  // Project configuration for pulse-fitness-hub
  const firebaseConfig = window.__PULSE_FIREBASE_CONFIG__ || {
    apiKey: "AIzaSyDummyKeyReplaceInConsoleIfCustomDomain",
    authDomain: "pulse-fitness-hub.firebaseapp.com",
    projectId: "pulse-fitness-hub",
    storageBucket: "pulse-fitness-hub.firebasestorage.app",
    messagingSenderId: "123456789012",
    appId: "1:123456789012:web:abcdef123456"
  };

  // Safe initialize
  if (typeof firebase !== 'undefined' && !firebase.apps.length) {
    try {
      firebase.initializeApp(firebaseConfig);
      console.log('[Firebase Client] Firebase Web App initialized for project:', firebaseConfig.projectId);
    } catch (e) {
      console.warn('[Firebase Client] Initialization note:', e.message);
    }
  }

  window.pulseFirebaseConfig = firebaseConfig;
})();
