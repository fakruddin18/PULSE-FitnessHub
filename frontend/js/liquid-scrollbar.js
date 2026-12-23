/**
 * Pulse Fitness & Wellness Hub - Liquid Vertical Scrollbar System
 * Physics-inspired glass cylinder filled with glowing neon fluid.
 * 
 * Features:
 * - Dual-layer sinusoidal wave simulation with luminous meniscus crest
 * - Scroll velocity-reactive sloshing momentum
 * - Buoyant micro-bubbles rising through the fluid column
 * - Click & drag scrubbing at 60fps
 * - Clean glass tube design without percentage badges
 * - Auto-adapting cyberpunk neon theme palettes (Neon Aqua, Bio Emerald, Cyber Plasma, Solar Magma)
 */

(function() {
  'use strict';

  // Cyberpunk Color Palettes
  const THEME_PALETTES = {
    cyan: {
      name: 'Neon Aqua',
      gradTop: '#0284c7',
      gradMid: '#00e5ff',
      gradSurface: '#00f5d4',
      secondaryWave: 'rgba(0, 229, 255, 0.35)',
      crestGlow: '#00f5d4',
      laserRim: '#00f5d4',
      trackGlow: 'rgba(0, 245, 212, 0.4)'
    },
    emerald: {
      name: 'Bio Emerald',
      gradTop: '#047857',
      gradMid: '#10b981',
      gradSurface: '#34d399',
      secondaryWave: 'rgba(16, 185, 129, 0.35)',
      crestGlow: '#34d399',
      laserRim: '#10b981',
      trackGlow: 'rgba(16, 185, 129, 0.4)'
    },
    purple: {
      name: 'Cyber Plasma',
      gradTop: '#6366f1',
      gradMid: '#a855f7',
      gradSurface: '#c084fc',
      secondaryWave: 'rgba(168, 85, 247, 0.35)',
      crestGlow: '#c084fc',
      laserRim: '#a855f7',
      trackGlow: 'rgba(168, 85, 247, 0.4)'
    },
    rose: {
      name: 'Solar Magma',
      gradTop: '#be123c',
      gradMid: '#f43f5e',
      gradSurface: '#fb7185',
      secondaryWave: 'rgba(244, 63, 94, 0.35)',
      crestGlow: '#fb7185',
      laserRim: '#f43f5e',
      trackGlow: 'rgba(244, 63, 94, 0.4)'
    }
  };

  function getActiveTheme() {
    const attr = document.documentElement.getAttribute('data-accent') || 
                 localStorage.getItem('pulse_accent') || 
                 'cyan';
    return THEME_PALETTES[attr] || THEME_PALETTES.cyan;
  }

  // Effervescent Micro-Bubble Particle
  class MicroBubble {
    constructor(width, maxLevel) {
      this.reset(width, maxLevel, true);
    }

    reset(width, maxLevel, initial = false) {
      this.x = 2 + Math.random() * Math.max(1, width - 4);
      this.y = initial 
        ? Math.random() * Math.max(15, maxLevel) 
        : Math.min(maxLevel + Math.random() * 8, maxLevel);
      this.r = 0.7 + Math.random() * 1.3;
      this.speed = 0.35 + Math.random() * 0.8;
      this.wobblePhase = Math.random() * Math.PI * 2;
      this.wobbleSpeed = 0.04 + Math.random() * 0.05;
      this.opacity = 0.4 + Math.random() * 0.5;
    }

    update(width, maxLevel) {
      this.y -= this.speed;
      this.wobblePhase += this.wobbleSpeed;
      this.x += Math.sin(this.wobblePhase) * 0.22;
      this.x = Math.max(1.5, Math.min(width - 1.5, this.x));

      if (this.y < 0 || this.y > maxLevel + 16) {
        this.reset(width, maxLevel);
      }
    }

    draw(ctx) {
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${this.opacity * 0.9})`;
      ctx.fill();
      ctx.lineWidth = 0.5;
      ctx.strokeStyle = `rgba(165, 243, 252, ${this.opacity})`;
      ctx.stroke();
    }
  }

  // Fluid Liquid Scrollbar Class
  class LiquidScrollbar {
    constructor(options = {}) {
      this.isPage = !!options.isPage;
      this.targetElement = options.targetElement || null;
      this.parentElement = options.parentElement || document.body;
      this.className = options.className || '';

      this.currentProgress = 0;
      this.targetProgress = 0;
      this.velocity = 0;
      this.lastScrollY = 0;
      this.lastScrollTime = performance.now();

      this.amp = 1.6;
      this.targetAmp = 1.6;
      this.restingAmp = 1.6;
      this.phase = 0;

      this.isDragging = false;
      this.scrollTimeout = null;
      this.bubbles = [];
      this.bubbleCount = this.isPage ? 18 : 10;

      this.initDOM();
      this.bindEvents();
      this.updateDimensions();
      this.animate = this.animate.bind(this);
      requestAnimationFrame(this.animate);
    }

    initDOM() {
      this.track = document.createElement('div');
      this.track.className = `liquid-scrollbar-track ${this.isPage ? 'liquid-page-scrollbar' : 'liquid-inline-scrollbar'} ${this.className}`;
      this.track.setAttribute('role', 'slider');
      this.track.setAttribute('aria-label', this.isPage ? 'Page Scroll Indicator' : 'Content Scroll Indicator');

      this.tube = document.createElement('div');
      this.tube.className = 'liquid-scrollbar-tube';

      this.canvas = document.createElement('canvas');
      this.canvas.className = 'liquid-scrollbar-canvas';
      this.ctx = this.canvas.getContext('2d');

      this.tube.appendChild(this.canvas);
      this.track.appendChild(this.tube);

      this.parentElement.appendChild(this.track);
    }

    bindEvents() {
      // Scrubbing pointer events
      this.track.addEventListener('pointerdown', (e) => {
        this.isDragging = true;
        this.track.classList.add('is-dragging');
        this.track.setPointerCapture(e.pointerId);
        this.scrubTo(e.clientY);
      });

      this.track.addEventListener('pointermove', (e) => {
        if (!this.isDragging) return;
        this.scrubTo(e.clientY);
      });

      const stopDrag = (e) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        this.track.classList.remove('is-dragging');
        try { this.track.releasePointerCapture(e.pointerId); } catch (_) {}
      };

      this.track.addEventListener('pointerup', stopDrag);
      this.track.addEventListener('pointercancel', stopDrag);

      // Scroll listener
      const onScrollHandler = () => this.handleScroll();
      if (this.isPage) {
        window.addEventListener('scroll', onScrollHandler, { passive: true });
        document.addEventListener('scroll', onScrollHandler, { passive: true, capture: true });
        const vp = document.querySelector('.pulse-main-viewport');
        if (vp) vp.addEventListener('scroll', onScrollHandler, { passive: true });
      } else if (this.targetElement) {
        this.targetElement.addEventListener('scroll', onScrollHandler, { passive: true });
      }

      window.addEventListener('resize', () => this.updateDimensions(), { passive: true });
    }

    getScrollData() {
      if (this.isPage) {
        const vp = document.querySelector('.pulse-main-viewport');
        if (vp && vp.scrollHeight > vp.clientHeight + 10) {
          const max = vp.scrollHeight - vp.clientHeight;
          return {
            element: vp,
            current: vp.scrollTop,
            max: Math.max(1, max),
            progress: Math.max(0, Math.min(1, vp.scrollTop / max))
          };
        }
        const doc = document.documentElement;
        const body = document.body;
        const scrollTop = window.pageYOffset || doc.scrollTop || body.scrollTop || 0;
        const max = Math.max(doc.scrollHeight, body.scrollHeight) - window.innerHeight;
        return {
          element: window,
          current: scrollTop,
          max: Math.max(1, max),
          progress: max > 0 ? Math.max(0, Math.min(1, scrollTop / max)) : 0
        };
      } else if (this.targetElement) {
        const el = this.targetElement;
        const max = el.scrollHeight - el.clientHeight;
        return {
          element: el,
          current: el.scrollTop,
          max: Math.max(1, max),
          progress: max > 0 ? Math.max(0, Math.min(1, el.scrollTop / max)) : 0
        };
      }
      return { element: window, current: 0, max: 1, progress: 0 };
    }

    handleScroll() {
      const scrollData = this.getScrollData();
      const now = performance.now();
      const dt = Math.max(12, now - this.lastScrollTime);
      const delta = scrollData.current - this.lastScrollY;

      this.velocity = delta / dt;
      this.lastScrollY = scrollData.current;
      this.lastScrollTime = now;

      this.targetProgress = scrollData.progress;

      // Velocity-Reactive Slosh: spike amplitude proportional to scroll momentum
      this.targetAmp = Math.min(8.5, this.restingAmp + Math.abs(this.velocity) * 3.8);

      this.track.classList.add('is-scrolling');
      if (this.scrollTimeout) clearTimeout(this.scrollTimeout);
      this.scrollTimeout = setTimeout(() => {
        this.track.classList.remove('is-scrolling');
        this.velocity = 0;
      }, 350);
    }

    scrubTo(clientY) {
      const rect = this.track.getBoundingClientRect();
      const relY = clientY - rect.top;
      const progress = Math.max(0, Math.min(1, relY / rect.height));

      const scrollData = this.getScrollData();
      if (scrollData.element === window) {
        window.scrollTo({
          top: progress * scrollData.max,
          behavior: 'instant'
        });
      } else if (scrollData.element) {
        scrollData.element.scrollTop = progress * scrollData.max;
      }
      this.targetProgress = progress;
    }

    updateDimensions() {
      const rect = this.track.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;

      this.width = rect.width;
      this.height = rect.height;

      if (this.width <= 0 || this.height <= 0) return;

      this.canvas.width = this.width * dpr;
      this.canvas.height = this.height * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Re-init micro-bubbles
      if (this.bubbles.length === 0) {
        for (let i = 0; i < this.bubbleCount; i++) {
          this.bubbles.push(new MicroBubble(this.width, this.height));
        }
      }

      // Check if scroll is necessary
      const scrollData = this.getScrollData();
      if (scrollData.max <= 5 && !this.isPage) {
        this.track.style.opacity = '0';
        this.track.style.pointerEvents = 'none';
      } else {
        this.track.style.opacity = '1';
        this.track.style.pointerEvents = 'auto';
      }
    }

    animate() {
      // Lerp physics: liquid inertia & spring
      this.currentProgress += (this.targetProgress - this.currentProgress) * 0.15;
      if (Math.abs(this.targetProgress - this.currentProgress) < 0.0005) {
        this.currentProgress = this.targetProgress;
      }

      // Slosh amplitude damping
      this.amp += (this.targetAmp - this.amp) * 0.08;
      this.targetAmp += (this.restingAmp - this.targetAmp) * 0.06;

      // Wave phase advance: ripples faster when velocity is high
      this.phase += 0.065 + Math.abs(this.velocity) * 0.045;

      this.render();
      requestAnimationFrame(this.animate);
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;

      if (!w || !h) return;

      ctx.clearRect(0, 0, w, h);

      const baseLevel = Math.max(0, Math.min(h, this.currentProgress * h));
      const theme = getActiveTheme();

      if (baseLevel <= 1) {
        return; // Empty liquid
      }

      const freq = (Math.PI * 2) / Math.max(8, w);

      // 1. Secondary Out-of-Phase Wave (Depth layer)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      const rightY2 = baseLevel + Math.sin(w * freq + this.phase + 1.2) * (this.amp * 0.55);
      ctx.lineTo(w, Math.min(h, rightY2));
      for (let x = w; x >= 0; x -= 1) {
        const y2 = baseLevel + Math.sin(x * freq + this.phase + 1.2) * (this.amp * 0.55);
        ctx.lineTo(x, Math.min(h, y2));
      }
      ctx.closePath();
      ctx.fillStyle = theme.secondaryWave;
      ctx.fill();
      ctx.restore();

      // 2. Primary Liquid Body
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      const rightY1 = baseLevel + 
        Math.sin(w * freq + this.phase) * this.amp + 
        Math.cos(w * freq * 1.8 + this.phase * 1.3) * (this.amp * 0.45);
      ctx.lineTo(w, Math.min(h, rightY1));

      for (let x = w; x >= 0; x -= 1) {
        const wave1 = Math.sin(x * freq + this.phase) * this.amp;
        const wave2 = Math.cos(x * freq * 1.8 + this.phase * 1.3) * (this.amp * 0.45);
        const y = baseLevel + wave1 + wave2;
        ctx.lineTo(x, Math.min(h, y));
      }
      ctx.closePath();

      // Vertical Gradient Fill
      const grad = ctx.createLinearGradient(0, 0, 0, Math.max(10, baseLevel));
      grad.addColorStop(0, theme.gradTop);
      grad.addColorStop(0.65, theme.gradMid);
      grad.addColorStop(1, theme.gradSurface);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();

      // 3. Meniscus Highlight Crest Line
      ctx.save();
      ctx.beginPath();
      for (let x = 0; x <= w; x += 1) {
        const wave1 = Math.sin(x * freq + this.phase) * this.amp;
        const wave2 = Math.cos(x * freq * 1.8 + this.phase * 1.3) * (this.amp * 0.45);
        const y = Math.min(h - 1, baseLevel + wave1 + wave2);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = theme.crestGlow;
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.restore();

      // 4. Vertical Neon Laser Rim on the right
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(w - 1.2, 0);
      ctx.lineTo(w - 1.2, Math.min(h, rightY1));
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = theme.laserRim;
      ctx.shadowColor = theme.laserRim;
      ctx.shadowBlur = 5;
      ctx.stroke();
      ctx.restore();

      // 5. Buoyant Micro-Bubbles
      ctx.save();
      this.bubbles.forEach(b => {
        if (b.y <= baseLevel) {
          b.update(w, baseLevel);
          b.draw(ctx);
        }
      });
      ctx.restore();
    }
  }

  // Auto-Initialization on DOM Ready
  function initAllLiquidScrollbars() {
    // 1. Universal Page Liquid Scrollbar (Across all pages)
    if (!document.getElementById('liquidPageScrollbar')) {
      const pageScrollbar = new LiquidScrollbar({
        isPage: true,
        parentElement: document.body
      });
      pageScrollbar.track.id = 'liquidPageScrollbar';
    }

    // 2. Recent Activity Timeline Scrollbar (Index page)
    const timelineList = document.getElementById('dashboardTimelineList');
    if (timelineList && !document.getElementById('liquidTimelineScrollbar')) {
      const timelineCard = timelineList.closest('.recent-timeline-card') || timelineList.parentElement;
      if (timelineCard) {
        const timelineScrollbar = new LiquidScrollbar({
          isPage: false,
          targetElement: timelineList,
          parentElement: timelineCard,
          className: 'timeline-liquid-track'
        });
        timelineScrollbar.track.id = 'liquidTimelineScrollbar';
      }
    }

    // 3. Notification Dropdown Scrollbar (All pages)
    const notifContainer = document.querySelector('.notif-list-container');
    if (notifContainer && !document.getElementById('liquidNotifScrollbar')) {
      const notifCard = notifContainer.closest('.notif-dropdown-card');
      if (notifCard) {
        // NOTE: Never mutate notifCard.style.position! It is already position: absolute.
        const notifScrollbar = new LiquidScrollbar({
          isPage: false,
          targetElement: notifContainer,
          parentElement: notifCard,
          className: 'notif-liquid-track'
        });
        notifScrollbar.track.id = 'liquidNotifScrollbar';

        // Re-check dimensions when notification dropdown opens
        const bellBtn = document.getElementById('notifBellBtn');
        if (bellBtn) {
          bellBtn.addEventListener('click', () => {
            setTimeout(() => notifScrollbar.updateDimensions(), 50);
            setTimeout(() => notifScrollbar.updateDimensions(), 250);
          });
        }
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAllLiquidScrollbars);
  } else {
    initAllLiquidScrollbars();
  }

  // Expose global instance map
  window.PulseLiquidScrollbar = LiquidScrollbar;
})();
