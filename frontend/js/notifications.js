/**
 * Pulse Fitness Hub - Interactive Notification Center & Reminders Controller
 */
(function() {
  'use strict';

  const STORAGE_KEY = 'pulse_notifications_state_v1';

  const DEFAULT_NOTIFICATIONS = [
    {
      id: 'notif_water_1',
      type: 'water',
      icon: '💧',
      title: 'Hydration Target Reminder',
      description: 'You are on track for today\'s 2.5L goal. Log a 250ml glass to maintain momentum!',
      time: '12m ago',
      unread: true,
      action: { type: 'water', label: '+250ml 💧' }
    },
    {
      id: 'notif_streak_1',
      type: 'streak',
      icon: '🔥',
      title: 'Streak Milestone Extended!',
      description: 'Your daily exercise streak is active! Outstanding consistency this week.',
      time: '45m ago',
      unread: true,
      action: { type: 'link', href: 'workouts.html', label: 'View Workouts ›' }
    },
    {
      id: 'notif_goal_1',
      type: 'goal',
      icon: '⚡',
      title: 'Daily Rings Status',
      description: 'Move & Exercise targets are performing at peak level today. Keep crushing it!',
      time: '2h ago',
      unread: true,
      action: { type: 'celebrate', label: 'Celebrate 🎉' }
    },
    {
      id: 'notif_rest_1',
      type: 'rest',
      icon: '🌙',
      title: 'Optimal Recovery Window',
      description: 'Remember to stretch and complete light mobility work before resting tonight.',
      time: 'Yesterday',
      unread: false,
      action: null
    }
  ];

  function loadNotifications() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('[Pulse Notif] Failed to read notification storage:', e);
    }
    saveNotifications(DEFAULT_NOTIFICATIONS);
    return JSON.parse(JSON.stringify(DEFAULT_NOTIFICATIONS));
  }

  function saveNotifications(notifs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notifs));
    } catch (e) {
      console.warn('[Pulse Notif] Failed to save notifications:', e);
    }
  }

  function playTickSound() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.08);
    } catch (e) {}
  }

  function initNotificationCenter() {
    const wrappers = document.querySelectorAll('.notif-wrapper');
    if (!wrappers || wrappers.length === 0) return;

    let notifs = loadNotifications();

    function updateBadgeAndUI() {
      const unreadCount = notifs.filter(n => n.unread).length;

      document.querySelectorAll('.notif-badge-dot').forEach(dot => {
        if (unreadCount > 0) {
          dot.classList.remove('all-read');
          dot.classList.add('pulse');
        } else {
          dot.classList.remove('pulse');
          dot.classList.add('all-read');
        }
      });

      document.querySelectorAll('.notif-count-pill').forEach(pill => {
        pill.textContent = unreadCount > 0 ? `${unreadCount} New` : '0 New';
        pill.style.background = unreadCount > 0 ? 'rgba(244, 63, 94, 0.2)' : 'rgba(16, 185, 129, 0.15)';
        pill.style.borderColor = unreadCount > 0 ? 'rgba(244, 63, 94, 0.45)' : 'rgba(16, 185, 129, 0.4)';
        pill.style.color = unreadCount > 0 ? '#fb7185' : '#10b981';
      });

      // Render items inside all active lists
      document.querySelectorAll('.notif-list-container').forEach(list => {
        if (notifs.length === 0) {
          list.innerHTML = '<p style="text-align:center; color:#64748b; font-size:0.8rem; padding:20px 0;">No notifications yet.</p>';
          return;
        }

        list.innerHTML = notifs.map(n => `
          <div class="notif-item ${n.unread ? 'unread' : ''}" data-id="${n.id}">
            <div class="notif-item-icon-box ${n.type}">
              ${n.icon}
            </div>
            <div class="notif-item-content">
              <div class="notif-item-top">
                <span class="notif-item-title">${n.title}</span>
                <span class="notif-item-time">${n.time}</span>
              </div>
              <div class="notif-item-desc">${n.description}</div>
              ${n.action ? `
                <div style="margin-top: 6px;">
                  ${n.action.type === 'link' 
                    ? `<a href="${n.action.href}" class="notif-action-pill-btn">${n.action.label}</a>`
                    : `<button type="button" class="notif-action-pill-btn" data-action="${n.action.type}" data-notif-id="${n.id}">${n.action.label}</button>`
                  }
                </div>
              ` : ''}
            </div>
          </div>
        `).join('');

        // Attach action handlers inside list
        list.querySelectorAll('button[data-action]').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const actionType = btn.getAttribute('data-action');
            const notifId = btn.getAttribute('data-notif-id');
            handleNotificationAction(actionType, notifId);
          });
        });
      });
    }

    function handleNotificationAction(actionType, notifId) {
      if (actionType === 'water') {
        if (window.pulseStore) {
          window.pulseStore.addWater(250);
          if (typeof renderDashboard === 'function') {
            renderDashboard();
          }
        }
        if (typeof showToast === 'function') {
          showToast('+250ml Water logged from Notification! 💧');
        }
        // Mark this notification as read
        const target = notifs.find(n => n.id === notifId);
        if (target) target.unread = false;
        saveNotifications(notifs);
        updateBadgeAndUI();
      } else if (actionType === 'celebrate') {
        if (typeof window.triggerPulseCelebration === 'function') {
          window.triggerPulseCelebration(true);
        } else if (typeof showToast === 'function') {
          showToast('🎉 Celebration triggered! Outstanding fitness progress! 🔥');
        }
      }
    }

    // Toggle Dropdown logic
    wrappers.forEach(wrap => {
      const btn = wrap.querySelector('.notif-bell-btn');
      const dropdown = wrap.querySelector('.notif-dropdown-card');
      const markAllBtn = wrap.querySelector('.notif-mark-read-btn');
      const browserReminderBtn = wrap.querySelector('.notif-reminder-toggle-btn');

      if (btn && dropdown) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpen = dropdown.classList.contains('active');
          
          // Close other open dropdowns first
          document.querySelectorAll('.notif-dropdown-card.active').forEach(d => {
            if (d !== dropdown) d.classList.remove('active');
          });

          if (!isOpen) {
            dropdown.classList.add('active');
            btn.setAttribute('aria-expanded', 'true');
            dropdown.setAttribute('aria-hidden', 'false');
            playTickSound();
          } else {
            dropdown.classList.remove('active');
            btn.setAttribute('aria-expanded', 'false');
            dropdown.setAttribute('aria-hidden', 'true');
          }
        });
      }

      if (markAllBtn) {
        markAllBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          notifs.forEach(n => n.unread = false);
          saveNotifications(notifs);
          updateBadgeAndUI();
          if (typeof showToast === 'function') {
            showToast('All notifications marked as read ✓');
          }
        });
      }

      if (browserReminderBtn) {
        browserReminderBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (!('Notification' in window)) {
            if (typeof showToast === 'function') showToast('Browser notifications not supported on this device.');
            return;
          }

          if (Notification.permission === 'granted') {
            new Notification('Pulse Fitness & Wellness', {
              body: '🔔 Reminders are active! We will help you hit your hydration and daily rings.',
              icon: 'icons/icon-192.png'
            });
            if (typeof showToast === 'function') showToast('🔔 Workout & Hydration reminders active!');
          } else if (Notification.permission !== 'denied') {
            const permission = await Notification.requestPermission();
            if (permission === 'granted') {
              new Notification('Pulse Fitness & Wellness', {
                body: '🎉 Notifications enabled! Ready to crush your fitness targets.',
                icon: 'icons/icon-192.png'
              });
              if (typeof showToast === 'function') showToast('🔔 Browser reminders successfully enabled!');
            }
          } else {
            if (typeof showToast === 'function') showToast('Notifications are blocked in your browser settings.');
          }
        });
      }
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.notif-wrapper')) {
        document.querySelectorAll('.notif-dropdown-card.active').forEach(d => {
          d.classList.remove('active');
          const p = d.closest('.notif-wrapper');
          if (p) {
            const b = p.querySelector('.notif-bell-btn');
            if (b) b.setAttribute('aria-expanded', 'false');
          }
        });
      }
    });

    // Close on Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.notif-dropdown-card.active').forEach(d => {
          d.classList.remove('active');
        });
      }
    });

    // Initial render
    updateBadgeAndUI();
  }

  // Auto-init
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNotificationCenter);
  } else {
    initNotificationCenter();
  }

  window.PulseNotifications = {
    init: initNotificationCenter
  };
})();
