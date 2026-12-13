/**
 * Jyotsnatech — Master Interactive Engine & Holographic Dynamics
 * Coordinated with Jyotsnatech Palette (Royal Blue #2563EB, Solar Yellow #FFC72C, Amber #F59E0B, Sky Blue #38BDF8)
 * Features:
 * - Dynamic 3D Holographic Hover Spotlight & Cursor Tracking
 * - 3D Card Perspective Tilt
 * - Smart Nav with auto-reveal on scroll up
 * - Interactive Pricing Toggle (Monthly / Annual -20%)
 * - Interactive Case Study Tabs (Paytime, Bloom & Wild, Northland Studio)
 * - Expandable FAQ Accordion
 * - High-Conversion Free Email Deliverability & Spam Score Audit Form Handler
 * - Testimonial Carousel
 * - Video Reel Modal & Case Study Details Modals
 * - Privacy Policy Modal
 */

let cachedSettingsPromise = null;
function getSiteSettings() {
  if (!cachedSettingsPromise) {
    cachedSettingsPromise = fetch('/api/settings', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return cachedSettingsPromise;
}

document.addEventListener('DOMContentLoaded', () => {
  initWebMCPTools();
  initSmartNav();
  initMobileMenu();
  initPrivacyModal();
  initPricingToggle();
  initCaseTabs();
  initFaqAccordion();
  initContactForm();
  initNewsletterForms();
  initTestimonialsCarousel();
  initReelModal();
  initCaseStudyModals();
  initServiceDetailsModals();
  initServiceFloatingModal();
  initGalleryLoadMore();
  initEmailCategoryFilter();
  initBlogPage();
  initArticlePage();
  initAboutVideoAutoplay();

  let nonCriticalStarted = false;
  let visualStageStarted = false;

  const runNonCriticalInits = () => {
    if (nonCriticalStarted) return;
    nonCriticalStarted = true;
    initHoloHoverEngine();
    initHeroHeadlineHover();
    init3DCardTilt();
    initGlobalInteractiveHover();
    initScrollSpy();
    initScrollEffects();
    initContactDetailsHydration();
    initHomeBlogSection();
    initTeamSection();
    initPromoBannerAndPopup();
  };

  const runVisualCanvases = () => {
    if (visualStageStarted) return;
    visualStageStarted = true;
    initHeroAurora();
    initHero3DScene();
  };

  const scheduleDeferred = () => {
    const isMobileViewport = (window.innerWidth || 0) < 768;
    if ('requestIdleCallback' in window) {
      requestIdleCallback(runNonCriticalInits, { timeout: isMobileViewport ? 1800 : 800 });
      requestIdleCallback(runVisualCanvases, { timeout: isMobileViewport ? 2800 : 1400 });
    } else {
      setTimeout(runNonCriticalInits, isMobileViewport ? 600 : 250);
      setTimeout(runVisualCanvases, isMobileViewport ? 1400 : 700);
    }
  };

  const wakeAll = () => {
    runNonCriticalInits();
    runVisualCanvases();
  };

  ['pointerdown', 'keydown', 'scroll'].forEach(evt => {
    window.addEventListener(evt, wakeAll, { once: true, passive: true });
  });

  if (document.readyState === 'complete') {
    scheduleDeferred();
  } else {
    window.addEventListener('load', scheduleDeferred, { once: true });
  }
});

/* ==========================================================================
   0. Smart Navigation Header Scroll Controller (Hide on Scroll Down, Show on Scroll Up)
   ========================================================================== */
function initSmartNav() {
  const header = document.getElementById('main-header');
  if (!header) return;

  let lastScrollY = Math.max(0, window.pageYOffset || document.documentElement.scrollTop || 0);
  let headerVisible = true;
  let surfaceIsTop = header.classList.contains('bg-transparent');

  const showHeader = () => {
    if (headerVisible) return;
    headerVisible = true;
    header.classList.remove('-translate-y-full', 'opacity-0', 'pointer-events-none');
    header.classList.add('translate-y-0', 'opacity-100');
    header.style.transform = 'translateY(0)';
    header.style.opacity = '1';
    header.style.pointerEvents = 'auto';
  };

  const hideHeader = () => {
    if (!headerVisible) return;
    const mobileMenu = document.getElementById('mobile-menu');
    if (mobileMenu && !mobileMenu.classList.contains('hidden')) return;

    headerVisible = false;
    header.classList.remove('translate-y-0', 'opacity-100');
    header.classList.add('-translate-y-full', 'opacity-0', 'pointer-events-none');
    header.style.transform = 'translateY(-100%)';
    header.style.opacity = '0';
    header.style.pointerEvents = 'none';
  };

  const applyTopSurface = (isAtTop) => {
    if (surfaceIsTop === isAtTop) return;
    surfaceIsTop = isAtTop;
    if (isAtTop) {
      header.classList.remove('shadow-sm', 'bg-white/90', 'backdrop-blur-xl', 'border-slate-200/80');
      header.classList.add('bg-transparent', 'border-transparent', 'shadow-none');
    } else {
      header.classList.remove('bg-transparent', 'border-transparent', 'shadow-none');
      header.classList.add('shadow-sm', 'backdrop-blur-xl', 'bg-white/90', 'border-b', 'border-slate-200/80');
    }
  };

  const handleScroll = () => {
    const currentScrollY = Math.max(0, window.pageYOffset || document.documentElement.scrollTop || 0);
    const delta = currentScrollY - lastScrollY;

    // Very top of page: always visible with transparent hero surface
    if (currentScrollY <= 24) {
      applyTopSurface(true);
      showHeader();
      lastScrollY = currentScrollY;
      return;
    }

    // Anywhere below top: crisp frosted glass surface when visible
    applyTopSurface(false);

    // Disappear on scroll down, reappear on scroll up (small 3px deadband avoids trackpad micro-jitter)
    if (delta > 3) {
      hideHeader();
      lastScrollY = currentScrollY;
    } else if (delta < -3) {
      showHeader();
      lastScrollY = currentScrollY;
    }
  };

  window.addEventListener('scroll', handleScroll, { passive: true });
  if (lastScrollY > 24) {
    handleScroll();
  }
}

/* ==========================================================================
   0.5. Privacy Policy & Terms Floating Modals (Zero Crawlable Page Links)
   ========================================================================== */
function buildFloatingLegalModal({ modalId, title, badgeColor, closeBtnId, ackBtnId, bodyHtml }) {
  let modal = document.getElementById(modalId);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'fixed inset-0 z-50 modal-backdrop hidden items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto';
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div class="bg-white rounded-2xl sm:rounded-3xl overflow-hidden max-w-3xl w-full my-auto shadow-2xl relative border border-blue-200/80" role="dialog" aria-modal="true" aria-labelledby="${modalId}-title">
      <div class="p-4 sm:p-6 border-b border-slate-200/80 flex items-center justify-between gap-3 bg-gradient-to-r from-blue-50/90 via-white to-indigo-50/70">
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-3 h-3 rounded-full shrink-0" style="background:${badgeColor};"></span>
          <h3 id="${modalId}-title" class="font-extrabold text-slate-900 text-base sm:text-lg truncate">${title}</h3>
        </div>
        <button type="button" id="${closeBtnId}" aria-label="Close ${title}" class="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center text-xl leading-none cursor-pointer transition shrink-0">&times;</button>
      </div>
      <div class="legal-modal-body p-5 sm:p-7 max-h-[68vh] overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
        ${bodyHtml}
      </div>
      <div class="p-4 sm:p-5 bg-slate-50 border-t border-slate-200/80 flex items-center justify-end gap-3">
        <button type="button" id="${ackBtnId}" class="holo-btn-primary px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition cursor-pointer shadow-xs text-center">Close</button>
      </div>
    </div>
  `;
  return modal;
}

function wireSimpleModal(openSelector, modalId, closeIds) {
  const modal = document.getElementById(modalId);
  if (!modal) return;

  const open = (e) => {
    if (e) e.preventDefault();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
  };
  const close = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
  };

  document.querySelectorAll(openSelector).forEach(btn => {
    btn.addEventListener('click', open);
  });
  closeIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', close);
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
  });
}

function initPrivacyModal() {
  if (!document.querySelector('footer, .open-privacy-trigger, .open-terms-trigger, #open-privacy-btn, #open-terms-btn')) return;
  buildFloatingLegalModal({
    modalId: 'privacy-modal',
    title: 'Jyotsnatech Privacy Policy',
    badgeColor: '#3e55b1',
    closeBtnId: 'close-privacy-modal',
    ackBtnId: 'ack-privacy-modal',
    bodyHtml: `
      <div class="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-slate-700">
        <p class="font-semibold text-slate-900 mb-1">Effective Date: January 1, 2026 &bull; Jyotsnatech</p>
        <p>At Jyotsnatech, we protect the confidentiality and security of your business enquiries, email delivery infrastructure records, subscriber permissions, and career applications.</p>
      </div>
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-900">1. Information We Collect</h4>
        <p>We collect only the details you voluntarily provide through project enquiry forms, deliverability audits, newsletter subscriptions, and career applications.</p>
      </div>
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-900">2. Data Security &amp; Encryption</h4>
        <p>All client telemetry, SMTP credentials, form submissions, and uploaded resumes are transmitted over encrypted TLS connections with strict access controls.</p>
      </div>
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-900">3. Zero Third-Party Data Selling</h4>
        <p>Jyotsnatech never sells, rents, or leases client subscriber lists, audit data, contact enquiries, or candidate records to third parties.</p>
      </div>
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-900">4. Contact &amp; Data Rights</h4>
        <p>You may request review, correction, or deletion of your enquiry, newsletter, or application records at any time by writing to <a href="mailto:ops@jyotsnatech.com" class="text-blue-600 font-semibold hover:underline">ops@jyotsnatech.com</a>.</p>
      </div>
    `
  });

  buildFloatingLegalModal({
    modalId: 'terms-modal',
    title: 'Jyotsnatech Terms & Conditions',
    badgeColor: '#4b57aa',
    closeBtnId: 'close-terms-modal',
    ackBtnId: 'ack-terms-modal',
    bodyHtml: `
      <div class="p-4 rounded-2xl bg-blue-50/70 border border-blue-200/80 text-slate-700">
        <p class="font-semibold text-slate-900 mb-1">Effective Date: January 1, 2026 &bull; Jyotsnatech</p>
        <p>By accessing this website or engaging Jyotsnatech for email marketing, SMTP infrastructure, web engineering, or consulting services, you agree to these Terms &amp; Conditions.</p>
      </div>
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-900">1. Service Scope &amp; Deliverables</h4>
        <p>All technical engagements—including bulk email campaign architecture, dedicated SMTP configuration, authentication setup (SPF, DKIM, DMARC), web development, PHP/database solutions, and hosting operations—are governed by the written scope agreed between the client and Jyotsnatech.</p>
      </div>
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-900">2. Permission-Based Email &amp; Anti-Spam Compliance</h4>
        <p>All bulk email and SMTP delivery solutions are strictly limited to permission-based commercial and transactional communications compliant with CAN-SPAM, GDPR, and ISP sender standards.</p>
      </div>
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-900">3. Intellectual Property &amp; Contact</h4>
        <p>Website content, branding assets, and documentation remain the intellectual property of Jyotsnatech. For service or compliance questions, contact <a href="mailto:ops@jyotsnatech.com" class="text-blue-600 font-semibold hover:underline">ops@jyotsnatech.com</a>.</p>
      </div>
    `
  });

  wireSimpleModal('#open-privacy-btn, .open-privacy-trigger', 'privacy-modal', ['close-privacy-modal', 'ack-privacy-modal']);
  wireSimpleModal('#open-terms-btn, .open-terms-trigger', 'terms-modal', ['close-terms-modal', 'ack-terms-modal']);
}

/* ==========================================================================
   1. Mobile Navigation Menu (Strictly Mobile Viewports Only)
   ========================================================================== */
function initMobileMenu() {
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');
  if (!mobileBtn || !mobileMenu) return;

  const closeBtn = document.getElementById('mobile-menu-close');
  const mobileLinks = mobileMenu.querySelectorAll('a');

  const openMenu = () => {
    // Only open on mobile viewports (< 768px)
    if (window.innerWidth >= 768) return;
    mobileMenu.classList.remove('hidden');
    mobileMenu.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  const closeMenu = () => {
    mobileMenu.classList.add('hidden');
    mobileMenu.classList.remove('active');
    document.body.style.overflow = '';
  };

  mobileBtn.addEventListener('click', openMenu);
  if (closeBtn) closeBtn.addEventListener('click', closeMenu);

  // Close when clicking directly on the backdrop overlay
  mobileMenu.addEventListener('click', (e) => {
    if (e.target === mobileMenu) closeMenu();
  });

  // Close when pressing the Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mobileMenu.classList.contains('active')) {
      closeMenu();
    }
  });

  // Automatically close and reset if resized to desktop viewport
  window.addEventListener('resize', () => {
    if (window.innerWidth >= 768) {
      closeMenu();
    }
  });

  mobileLinks.forEach(link => {
    link.addEventListener('click', closeMenu);
  });
}

/* ==========================================================================
   2. Global Interactive Mouse & Touch-Sensitive Blueprint Grid Spotlight & Aura
   Tracks cursor & finger touch coordinates across the entire webpage on all pages
   to drive the luminous blueprint grid spotlight, micro-dot matrix, ambient aura,
   and dynamic holographic touch ripple waves.
   ========================================================================== */
function initGlobalInteractiveHover() {
  let mouseX = -1000;
  let mouseY = -1000;
  let targetX = -1000;
  let targetY = -1000;
  let rafActive = false;
  let touchFadeTimer = null;
  let lastRippleTime = 0;

  // Spawns luminous holographic touch ripple wave on touch screens
  const spawnTouchRipple = (x, y) => {
    const now = performance.now();
    if (now - lastRippleTime < 75) return; // Prevent excessive DOM nodes on fast drag
    lastRippleTime = now;

    const ripple = document.createElement('div');
    ripple.className = 'touch-hover-ripple';
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    document.body.appendChild(ripple);

    setTimeout(() => {
      if (ripple.parentNode) ripple.parentNode.removeChild(ripple);
    }, 800);
  };

  const updateGlobalCursor = () => {
    const dx = targetX - mouseX;
    const dy = targetY - mouseY;
    mouseX += dx * 0.32;
    mouseY += dy * 0.32;

    document.documentElement.style.setProperty('--cursor-x', `${mouseX.toFixed(1)}px`);
    document.documentElement.style.setProperty('--cursor-y', `${mouseY.toFixed(1)}px`);

    if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
      requestAnimationFrame(updateGlobalCursor);
    } else {
      rafActive = false;
    }
  };

  const handlePointerActive = (clientX, clientY, isTouch = false) => {
    targetX = clientX;
    targetY = clientY;

    if (!document.body.classList.contains('mouse-active')) {
      document.body.classList.add('mouse-active');
    }

    if (isTouch) {
      if (!document.body.classList.contains('touch-active')) {
        document.body.classList.add('touch-active');
      }
      if (touchFadeTimer) clearTimeout(touchFadeTimer);
      touchFadeTimer = setTimeout(() => {
        document.body.classList.remove('touch-active');
        document.body.classList.remove('mouse-active');
      }, 1000);
    }

    if (!rafActive) {
      rafActive = true;
      requestAnimationFrame(updateGlobalCursor);
    }
  };

  // Mouse move listener for desktop viewports
  window.addEventListener('mousemove', (e) => {
    handlePointerActive(e.clientX, e.clientY, false);
  }, { passive: true });

  // Touch screen listeners: touchstart & touchmove for mobile & touch displays
  window.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length > 0) {
      const touch = e.touches[0];
      handlePointerActive(touch.clientX, touch.clientY, true);
      spawnTouchRipple(touch.clientX, touch.clientY);
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length > 0) {
      const touch = e.touches[0];
      handlePointerActive(touch.clientX, touch.clientY, true);
      spawnTouchRipple(touch.clientX, touch.clientY);
    }
  }, { passive: true });

  window.addEventListener('touchend', () => {
    if (touchFadeTimer) clearTimeout(touchFadeTimer);
    touchFadeTimer = setTimeout(() => {
      document.body.classList.remove('touch-active');
      document.body.classList.remove('mouse-active');
    }, 700);
  }, { passive: true });

  window.addEventListener('touchcancel', () => {
    document.body.classList.remove('touch-active');
    document.body.classList.remove('mouse-active');
  }, { passive: true });

  window.addEventListener('mouseleave', () => {
    document.body.classList.remove('mouse-active');
    document.body.classList.remove('touch-active');
  });
}

/* ==========================================================================
   2.2. Interactive Holographic Card Hover & Coordinate Engine (Mouse & Touch)
   Tracks cursor & touch coordinates to drive radial spotlight & specular glare sweep
   ========================================================================== */
function initHoloHoverEngine() {
  const holoSelectors = [
    '.floating-metric-card',
    '.holo-card',
    '.card-3d',
    '.hover-lift',
    '.glass-card',
    '.testimonial-card',
    '.case-card-link',
    '.holo-surface',
    '.service-card',
    '.pricing-card',
    '.faq-item',
    '.gallery-card',
    '.modal-content'
  ].join(', ');

  let activeEl = null;
  let rafId = null;

  const resetEl = (el) => {
    if (!el) return;
    el.style.setProperty('--holo-x', '50%');
    el.style.setProperty('--holo-y', '50%');
    el.style.setProperty('--card-x', '50%');
    el.style.setProperty('--card-y', '50%');
  };

  const updateHoloCoords = (el, clientX, clientY) => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const xPct = Math.round((x / rect.width) * 100);
      const yPct = Math.round((y / rect.height) * 100);

      el.style.setProperty('--holo-x', `${x}px`);
      el.style.setProperty('--holo-y', `${y}px`);
      el.style.setProperty('--holo-x-pct', `${xPct}%`);
      el.style.setProperty('--holo-y-pct', `${yPct}%`);
      el.style.setProperty('--card-x', `${x}px`);
      el.style.setProperty('--card-y', `${y}px`);
    });
  };

  document.addEventListener('mousemove', (e) => {
    const target = e.target && e.target.closest ? e.target.closest(holoSelectors) : null;
    if (activeEl && activeEl !== target) {
      resetEl(activeEl);
    }
    activeEl = target;
    if (target) updateHoloCoords(target, e.clientX, e.clientY);
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!e.touches || !e.touches.length) return;
    const t = e.touches[0];
    const target = e.target && e.target.closest ? e.target.closest(holoSelectors) : null;
    if (target) updateHoloCoords(target, t.clientX, t.clientY);
  }, { passive: true });

  document.addEventListener('touchend', () => {
    if (rafId) cancelAnimationFrame(rafId);
    if (activeEl) {
      resetEl(activeEl);
      activeEl = null;
    }
  }, { passive: true });
}

/* ==========================================================================
   2.5. Hero Headline Interactive Dynamic Hover & 3D Tilt Engine (Mouse & Touch)
   ========================================================================== */
function initHeroHeadlineHover() {
  const headlineElements = document.querySelectorAll('.holo-glitch-hover, .gradient-text-hero, .flowing-water-tech');

  headlineElements.forEach(el => {
    let bounds = null;
    let rafId = null;

    const startHover = () => {
      bounds = el.getBoundingClientRect();
      el.style.transition = 'transform 0.15s ease-out, filter 0.3s ease';
    };

    const moveHover = (clientX, clientY) => {
      if (!bounds) bounds = el.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return;

      const mouseX = clientX - bounds.left;
      const mouseY = clientY - bounds.top;

      const xPercent = (mouseX / bounds.width) - 0.5;
      const yPercent = (mouseY / bounds.height) - 0.5;

      const rotX = -(yPercent * 12);
      const rotY = xPercent * 14;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        el.style.transform = `perspective(600px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-5px) scale(1.03)`;
      });
    };

    const endHover = () => {
      bounds = null;
      if (rafId) cancelAnimationFrame(rafId);
      el.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), filter 0.3s ease';
      el.style.transform = '';
      setTimeout(() => {
        el.style.transition = '';
      }, 400);
    };

    el.addEventListener('mouseenter', startHover);
    el.addEventListener('mousemove', (e) => moveHover(e.clientX, e.clientY));
    el.addEventListener('mouseleave', endHover);

    el.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 0) {
        startHover();
        moveHover(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    el.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 0) {
        moveHover(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    el.addEventListener('touchend', endHover, { passive: true });
    el.addEventListener('touchcancel', endHover, { passive: true });
  });
}

/* ==========================================================================
   3. 3D Card Perspective Tilt Engine (Floating Metric Cards & Grid Cards) (Mouse & Touch)
   ========================================================================== */
function init3DCardTilt() {
  // 3.1. Floating Metric Cards (Pause floating animation, apply 3D tilt & glare)
  const floatingCards = document.querySelectorAll('.floating-metric-card');
  floatingCards.forEach(card => {
    let bounds = null;
    let rafId = null;

    const startHover = () => {
      bounds = card.getBoundingClientRect();
      card.classList.add('is-hovered');
      card.style.transition = 'transform 0.15s ease-out, box-shadow 0.25s ease';
    };

    const moveHover = (clientX, clientY) => {
      if (!bounds) bounds = card.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return;

      const mouseX = clientX - bounds.left;
      const mouseY = clientY - bounds.top;

      card.style.setProperty('--card-x', `${mouseX}px`);
      card.style.setProperty('--card-y', `${mouseY}px`);

      const xPercent = (mouseX / bounds.width) - 0.5;
      const yPercent = (mouseY / bounds.height) - 0.5;

      const rotX = -(yPercent * 16);
      const rotY = xPercent * 18;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        card.style.transform = `perspective(700px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-5px) scale3d(1.06, 1.06, 1.06)`;
      });
    };

    const endHover = () => {
      bounds = null;
      if (rafId) cancelAnimationFrame(rafId);
      card.style.transition = 'transform 0.45s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.35s ease';
      card.style.transform = '';
      setTimeout(() => {
        card.classList.remove('is-hovered');
        card.style.transition = '';
      }, 350);
    };

    card.addEventListener('mouseenter', startHover);
    card.addEventListener('mousemove', (e) => moveHover(e.clientX, e.clientY));
    card.addEventListener('mouseleave', endHover);

    card.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 0) {
        startHover();
        moveHover(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    card.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 0) {
        moveHover(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    card.addEventListener('touchend', endHover, { passive: true });
    card.addEventListener('touchcancel', endHover, { passive: true });
  });

  // 3.2. General Section Cards (Holo cards, 3D cards, Hover-lift cards, Gallery cards)
  const tiltCards = document.querySelectorAll('.card-3d, .holo-card, .hover-lift, .gallery-card');
  tiltCards.forEach(card => {
    if (card.classList.contains('floating-metric-card')) return;

    let bounds = null;
    let rafId = null;

    const startHover = () => {
      bounds = card.getBoundingClientRect();
      card.style.transition = 'transform 0.15s ease-out, box-shadow 0.25s ease';
    };

    const moveHover = (clientX, clientY) => {
      if (!bounds) bounds = card.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return;

      const mouseX = clientX - bounds.left;
      const mouseY = clientY - bounds.top;

      const xPercent = (mouseX / bounds.width) - 0.5;
      const yPercent = (mouseY / bounds.height) - 0.5;

      const rotX = -(yPercent * 10);
      const rotY = xPercent * 12;

      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        card.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-6px) scale3d(1.02, 1.02, 1.02)`;
      });
    };

    const endHover = () => {
      bounds = null;
      if (rafId) cancelAnimationFrame(rafId);
      card.style.transition = 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.35s ease';
      card.style.transform = '';
      setTimeout(() => {
        card.style.transition = '';
      }, 400);
    };

    card.addEventListener('mouseenter', startHover);
    card.addEventListener('mousemove', (e) => moveHover(e.clientX, e.clientY));
    card.addEventListener('mouseleave', endHover);

    card.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 0) {
        startHover();
        moveHover(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    card.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 0) {
        moveHover(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    card.addEventListener('touchend', endHover, { passive: true });
    card.addEventListener('touchcancel', endHover, { passive: true });
  });
}

/* ==========================================================================
   4. Interactive Pricing Switcher (Monthly vs Yearly -20%)
   ========================================================================== */
function initPricingToggle() {
  const monthlyBtn = document.getElementById('pricing-monthly-btn');
  const yearlyBtn = document.getElementById('pricing-yearly-btn');
  const priceStarter = document.getElementById('price-starter');
  const priceGrowth = document.getElementById('price-growth');
  const pricePremium = document.getElementById('price-premium');
  const billingPeriodLabels = document.querySelectorAll('.billing-period-text');

  if (!monthlyBtn || !yearlyBtn) return;

  const setBilling = (isYearly) => {
    if (isYearly) {
      yearlyBtn.classList.add('bg-white', 'text-slate-900', 'shadow-sm', 'font-bold');
      yearlyBtn.classList.remove('text-slate-600', 'hover:text-slate-900');
      monthlyBtn.classList.remove('bg-white', 'text-slate-900', 'shadow-sm', 'font-bold');
      monthlyBtn.classList.add('text-slate-600', 'hover:text-slate-900');

      if (priceStarter) priceStarter.textContent = '$118';
      if (priceGrowth) priceGrowth.textContent = '$198';
      if (pricePremium) pricePremium.textContent = '$304';
      billingPeriodLabels.forEach(el => el.textContent = '/ month, billed annually');
    } else {
      monthlyBtn.classList.add('bg-white', 'text-slate-900', 'shadow-sm', 'font-bold');
      monthlyBtn.classList.remove('text-slate-600', 'hover:text-slate-900');
      yearlyBtn.classList.remove('bg-white', 'text-slate-900', 'shadow-sm', 'font-bold');
      yearlyBtn.classList.add('text-slate-600', 'hover:text-slate-900');

      if (priceStarter) priceStarter.textContent = '$148';
      if (priceGrowth) priceGrowth.textContent = '$248';
      if (pricePremium) pricePremium.textContent = '$380';
      billingPeriodLabels.forEach(el => el.textContent = '/ month');
    }
  };

  monthlyBtn.addEventListener('click', () => setBilling(false));
  yearlyBtn.addEventListener('click', () => setBilling(true));
}

/* ==========================================================================
   5. Interactive Case Study Tabs ("Over 100+ Enterprise Senders Trust Jyotsnatech")
   ========================================================================== */
function initCaseTabs() {
  const tabs = document.querySelectorAll('.case-tab-btn');
  const tabPanels = document.querySelectorAll('.case-tab-panel');

  if (!tabs.length || !tabPanels.length) return;

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const targetId = tab.getAttribute('data-target');

      // Update button active state
      tabs.forEach(t => {
        t.classList.remove('bg-blue-600', 'text-white', 'shadow-sm');
        t.classList.add('bg-white', 'text-slate-700', 'hover:bg-slate-50');
      });
      tab.classList.add('bg-blue-600', 'text-white', 'shadow-sm');
      tab.classList.remove('bg-white', 'text-slate-700', 'hover:bg-slate-50');

      // Update panel visibility
      tabPanels.forEach(panel => {
        if (panel.id === targetId) {
          panel.classList.remove('hidden');
          panel.classList.add('flex');
        } else {
          panel.classList.add('hidden');
          panel.classList.remove('flex');
        }
      });
    });
  });
}

/* ==========================================================================
   6. Clean, Modest FAQ Accordion Controller
   ========================================================================== */
function initFaqAccordion() {
  const faqSection = document.getElementById('faq');
  if (!faqSection) return;

  const bindAccordion = () => {
    const container = document.getElementById('faq-accordion-container');
    if (!container || container.dataset.bound === '1') return;
    container.dataset.bound = '1';

    container.addEventListener('click', (e) => {
      const trigger = e.target.closest('.faq-trigger');
      if (!trigger) return;
      const item = trigger.closest('.faq-item');
      const content = item && item.querySelector('.faq-content');
      const icon = item && item.querySelector('.faq-icon');
      if (!item || !content) return;

      const isOpen = !content.classList.contains('hidden');
      container.querySelectorAll('.faq-item').forEach(otherItem => {
        const otherTrigger = otherItem.querySelector('.faq-trigger');
        const otherContent = otherItem.querySelector('.faq-content');
        const otherIcon = otherItem.querySelector('.faq-icon');
        if (otherContent && otherContent !== content) {
          otherContent.classList.add('hidden');
          otherItem.classList.remove('border-blue-500', 'ring-1', 'ring-blue-100');
          if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
          if (otherIcon) otherIcon.style.transform = 'rotate(0deg)';
        }
      });

      if (isOpen) {
        content.classList.add('hidden');
        item.classList.remove('border-blue-500', 'ring-1', 'ring-blue-100');
        trigger.setAttribute('aria-expanded', 'false');
        if (icon) icon.style.transform = 'rotate(0deg)';
      } else {
        content.classList.remove('hidden');
        item.classList.add('border-blue-500', 'ring-1', 'ring-blue-100');
        trigger.setAttribute('aria-expanded', 'true');
        if (icon) icon.style.transform = 'rotate(180deg)';
      }
    });
  };

  bindAccordion();

  // Client-side sync fallback in case HTML was served from CDN/browser cache
  getSiteSettings()
    .then(data => {
      if (!data) return;
      const faq = data && data.settings && data.settings.serviceContent && data.settings.serviceContent.faq;
      if (!faq || !Array.isArray(faq.items) || !faq.items.length) return;
      const container = document.getElementById('faq-accordion-container');
      if (!container) return;

      const currentQuestions = Array.from(container.querySelectorAll('.faq-trigger span')).map(s => s.textContent.trim());
      const nextQuestions = faq.items.map(f => String(f.q || '').trim());
      if (JSON.stringify(currentQuestions) === JSON.stringify(nextQuestions)) return;

      const preEl = faqSection.querySelector('.site-preheading-text');
      const headEl = faqSection.querySelector('h2');
      if (preEl && faq.preheading) preEl.textContent = faq.preheading;
      if (headEl && faq.heading) headEl.textContent = faq.heading;

      container.innerHTML = faq.items.map((f, idx) => `
        <div class="faq-item bg-white/90 border border-slate-200/90 rounded-2xl overflow-hidden">
          <button type="button" aria-expanded="false" aria-controls="faq-ans-${idx + 1}" class="faq-trigger w-full px-6 py-5 flex items-center justify-between text-left gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
            <span class="font-bold text-slate-900 text-sm sm:text-base">${escapeHtmlText(f.q || '')}</span>
            <div class="faq-icon w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 shrink-0 transition-transform duration-300" aria-hidden="true">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/></svg>
            </div>
          </button>
          <div id="faq-ans-${idx + 1}" class="faq-content px-6 pb-5 pt-1 text-sm text-slate-600 leading-relaxed border-t border-slate-100 hidden">
            <p>${escapeHtmlText(f.a || '')}</p>
          </div>
        </div>
      `).join('');
      bindAccordion();
    })
    .catch(() => {});
}

/* ==========================================================================
   6B. Email Marketing & Infrastructure Interactive Category Filter Tabs
   ========================================================================== */
function initEmailCategoryFilter() {
  const tabs = document.querySelectorAll('.email-cat-tab');
  const groups = document.querySelectorAll('.email-cat-group');
  if (!tabs.length || !groups.length) return;

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const filter = tab.dataset.category || 'all';

      tabs.forEach(btn => {
        const isActive = btn === tab;
        btn.setAttribute('aria-pressed', String(isActive));
        btn.classList.toggle('bg-blue-600', isActive);
        btn.classList.toggle('text-white', isActive);
        btn.classList.toggle('border-blue-600', isActive);
        btn.classList.toggle('shadow-md', isActive);
        btn.classList.toggle('bg-white/85', !isActive);
        btn.classList.toggle('text-slate-700', !isActive);
        btn.classList.toggle('border-slate-200', !isActive);
      });

      groups.forEach(group => {
        const match = filter === 'all' || group.dataset.category === filter;
        group.classList.toggle('hidden', !match);
      });
    });
  });
}

/* ==========================================================================
   7. High-Conversion Free Email Deliverability & Spam Score Audit Form
   ========================================================================== */
function initAuditForm() {
  const auditForm = document.getElementById('audit-form');
  if (!auditForm) return;

  auditForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('audit-name')?.value.trim() || 'Valued Sender';
    const website = document.getElementById('audit-url')?.value.trim() || '';
    const email = document.getElementById('audit-email')?.value.trim() || '';
    const submitBtn = auditForm.querySelector('button[type="submit"]');

    if (!email) {
      showToast('⚠️ Please enter a valid work email address to receive your audit.');
      return;
    }

    const originalBtnText = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Evaluating DNS & MTA...</span>';
    }

    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, domain: website, email })
      });

      const data = await response.json();
      if (data.success) {
        showToast(data.message || `🚀 Deliverability audit queued for ${website}. Telemetry report sending to ${email}!`);
        auditForm.reset();
      } else {
        showToast(`⚠️ ${data.error || 'Failed to submit audit request. Please try again.'}`);
      }
    } catch (err) {
      showToast(`🚀 Thank you, ${name}! Your Email Deliverability & Spam Score Audit for ${website || 'your domain'} has been scheduled. Check ${email} shortly!`);
      auditForm.reset();
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnText;
      }
    }
  });
}

function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ==========================================================================
   8. Contact Form & Verified Contact Details Hydration
   ========================================================================== */
function initContactForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;

  const loadedAtInput = document.getElementById('contact-loaded-at');
  if (loadedAtInput) loadedAtInput.value = String(Date.now());

  const feedbackEl = document.getElementById('contact-form-feedback');
  const setFeedback = (ok, htmlMsg) => {
    if (!feedbackEl) return;
    feedbackEl.classList.remove('hidden', 'bg-rose-50', 'border', 'border-rose-200', 'text-rose-700', 'bg-emerald-50', 'border-emerald-200', 'text-emerald-800');
    if (ok) {
      feedbackEl.classList.add('bg-emerald-50', 'border', 'border-emerald-200', 'text-emerald-800');
    } else {
      feedbackEl.classList.add('bg-rose-50', 'border', 'border-rose-200', 'text-rose-700');
    }
    feedbackEl.innerHTML = htmlMsg;
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = (document.getElementById('contact-name')?.value || form.querySelector('input[type="text"]')?.value || '').trim();
    const email = (document.getElementById('contact-email')?.value || form.querySelector('input[type="email"]')?.value || '').trim();
    const company = (document.getElementById('contact-company')?.value || '').trim();
    const phone = (document.getElementById('contact-phone')?.value || '').trim();
    const serviceEl = document.getElementById('contact-service') || form.querySelector('select');
    const service = serviceEl ? (serviceEl.value || serviceEl.options[serviceEl.selectedIndex]?.text || 'Other Enquiry') : 'Other Enquiry';
    const budget = (document.getElementById('contact-budget')?.value || '').trim();
    const subject = (document.getElementById('contact-subject')?.value || '').trim();
    const message = (document.getElementById('contact-message')?.value || form.querySelector('textarea')?.value || '').trim();
    const website = (document.getElementById('contact-website')?.value || '').trim();
    const loadedAt = Number(document.getElementById('contact-loaded-at')?.value || 0);
    const submitBtn = form.querySelector('button[type="submit"]');

    if (!name || !email || !subject || !message) {
      const msg = 'Please complete all required fields: Full Name, Business Email, Subject, and Project Details.';
      setFeedback(false, escapeHtmlText(msg));
      showToast(msg);
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      const msg = 'Please enter a valid business email address.';
      setFeedback(false, escapeHtmlText(msg));
      showToast(msg);
      return;
    }

    const originalBtnText = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Sending Enquiry...</span>';
    }

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          company,
          phone,
          service,
          budget,
          subject,
          message,
          website,
          loadedAt
        })
      });

      const data = await response.json();
      if (response.ok && data.success) {
        const successMsg = data.message || 'Thank you. Your enquiry has been received.';
        setFeedback(true, escapeHtmlText(successMsg));
        showToast(successMsg);
        form.reset();
        if (loadedAtInput) loadedAtInput.value = String(Date.now());
      } else {
        const errMsg = data.error || 'Unable to submit your enquiry. Please check your details and try again.';
        setFeedback(false, escapeHtmlText(errMsg));
        showToast(errMsg);
      }
    } catch (err) {
      const netMsg = 'Unable to connect to the server right now. Please try again or reach us via our business email.';
      setFeedback(false, escapeHtmlText(netMsg));
      showToast(netMsg);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnText;
      }
    }
  });
}

async function initContactDetailsHydration() {
  try {
    const data = await getSiteSettings();
    if (!data) return;
    const contact = data?.settings?.contact;
    const socials = Array.isArray(data?.settings?.socials) ? data.settings.socials : [];

    // 1. Contact Page & Global Address / Email / Phone / Map / Hours Hydration
    if (contact) {
      const emailEl = document.getElementById('verified-contact-email');
      const phoneEl = document.getElementById('verified-contact-phone');
      const waEl = document.getElementById('verified-whatsapp-link');
      const addrEl = document.getElementById('verified-contact-address');
      const mapWrapper = document.getElementById('verified-map-wrapper');
      const mapEl = document.getElementById('verified-contact-map');
      const hoursCard = document.getElementById('verified-hours-card');
      const hoursEl = document.getElementById('verified-contact-hours');

      if (emailEl && contact.email) {
        emailEl.textContent = contact.email;
        emailEl.setAttribute('href', `mailto:${contact.email}`);
      }
      if (phoneEl && contact.phone) {
        phoneEl.textContent = contact.phone;
        const digits = contact.phone.replace(/[^+\d]/g, '');
        phoneEl.setAttribute('href', `tel:${digits}`);
        if (waEl) waEl.setAttribute('href', `https://wa.me/${digits.replace(/^\+/, '')}`);
      }
      if (addrEl && contact.address) {
        addrEl.textContent = contact.address;
      }
      if (mapWrapper && mapEl) {
        if (contact.showMap === false) {
          mapWrapper.classList.add('hidden');
        } else if (contact.mapLink && /^https:\/\/(www\.)?google\.com\/maps/i.test(contact.mapLink)) {
          mapEl.src = contact.mapLink;
          mapWrapper.classList.remove('hidden');
        }
      }
      if (hoursCard && hoursEl && contact.businessHours) {
        hoursEl.textContent = contact.businessHours;
        hoursCard.classList.remove('hidden');
        hoursCard.classList.add('flex');
      }

      // Sync Home #presence section (Address, Campus label, Map)
      const presenceSec = document.getElementById('presence');
      if (presenceSec) {
        if (contact.address) {
          const presenceAddr = presenceSec.querySelector('.presence-location-card p, .presence-location-card .text-sm.font-bold');
          if (presenceAddr) presenceAddr.textContent = contact.address;
        }
        if (contact.campus) {
          const campusLabel = presenceSec.querySelector('.presence-map-col .font-mono');
          if (campusLabel) campusLabel.textContent = contact.campus;
        }
        const presenceMap = presenceSec.querySelector('iframe');
        if (presenceMap) {
          if (contact.showMap === false) {
            presenceMap.closest('.presence-map-col')?.classList.add('hidden');
          } else if (contact.mapLink && /^https:\/\/(www\.)?google\.com\/maps/i.test(contact.mapLink)) {
            presenceMap.src = contact.mapLink;
          }
        }
      }

      // Sync all mailto: & tel: links across footers and cards
      if (contact.email) {
        document.querySelectorAll('a[href^="mailto:"]').forEach(a => {
          a.setAttribute('href', `mailto:${contact.email}`);
          const textSpan = a.querySelector('span.truncate, span.font-medium');
          if (textSpan && /@/.test(textSpan.textContent)) textSpan.textContent = contact.email;
          else if (/@/.test(a.textContent) && a.children.length === 0) a.textContent = contact.email;
        });
      }
      if (contact.phone) {
        const digits = contact.phone.replace(/[^+\d]/g, '');
        document.querySelectorAll('a[href^="tel:"]:not(.card-external-link)').forEach(a => {
          a.setAttribute('href', `tel:${digits}`);
          const textSpan = a.querySelector('span.font-medium, span:not([aria-hidden])');
          if (textSpan && /\d/.test(textSpan.textContent)) textSpan.textContent = contact.phone;
          else if (/\d/.test(a.textContent) && a.children.length === 0) a.textContent = contact.phone;
        });
      }
    }

    // 2. Social Media Links & Visibility Hydration across all pages & footers
    if (socials.length > 0) {
      const socialMatchers = {
        linkedin: /linkedin\.com/i,
        x: /(x\.com|twitter\.com)/i,
        instagram: /instagram\.com/i,
        facebook: /facebook\.com/i,
        youtube: /youtube\.com|youtu\.be/i,
        github: /github\.com/i
      };
      document.querySelectorAll('main a[href], footer a[href]').forEach(a => {
        const href = a.getAttribute('href') || '';
        const aria = (a.getAttribute('aria-label') || '').toLowerCase();
        const match = socials.find(s => {
          const id = (s.id || '').toLowerCase();
          if (aria && (aria === id || (id === 'x' && aria.includes('twitter')))) return true;
          const rx = socialMatchers[id];
          return rx ? rx.test(href) : false;
        });
        if (!match) return;
        if (match.url) a.setAttribute('href', match.url);
        if (match.visible === false) {
          a.classList.add('hidden');
          a.style.setProperty('display', 'none', 'important');
        } else {
          a.classList.remove('hidden');
          a.style.removeProperty('display');
        }
      });
    }
  } catch (e) {
    // Keep server-rendered defaults if settings fetch fails
  }
}

/* ==========================================================================
   8b. Newsletter Subscription Forms
   ========================================================================== */
function initNewsletterForms() {
  document.querySelectorAll('form').forEach(f => {
    const emailInput = f.querySelector('input[type="email"]');
    const submitBtn = f.querySelector('button[type="submit"]');
    const isNewsletter = f.id === 'newsletter-form' || (f.textContent.includes('Subscribe') && f.id !== 'contact-form' && f.id !== 'audit-form');

    if (isNewsletter && emailInput) {
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = emailInput.value.trim();
        const consentInput = f.querySelector('input[name="consent"]');
        const websiteInput = f.querySelector('input[name="website"]');
        const feedbackEl = f.querySelector('#newsletter-feedback');

        const setNewsFeedback = (ok, htmlMsg) => {
          if (!feedbackEl) return;
          feedbackEl.classList.remove('hidden', 'bg-rose-500/20', 'border', 'border-rose-300/40', 'text-rose-100', 'bg-emerald-500/20', 'border-emerald-300/40', 'text-emerald-100');
          if (ok) {
            feedbackEl.classList.add('bg-emerald-500/20', 'border', 'border-emerald-300/40', 'text-emerald-100');
          } else {
            feedbackEl.classList.add('bg-rose-500/20', 'border', 'border-rose-300/40', 'text-rose-100');
          }
          feedbackEl.innerHTML = htmlMsg;
        };

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email || !emailRegex.test(email)) {
          const msg = 'Please enter a valid email address.';
          setNewsFeedback(false, escapeHtmlText(msg));
          showToast(msg);
          return;
        }
        if (consentInput && !consentInput.checked) {
          const msg = 'Please confirm your privacy consent before subscribing.';
          setNewsFeedback(false, escapeHtmlText(msg));
          showToast(msg);
          return;
        }

        const origText = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<span>Subscribing...</span>';
        }

        try {
          const res = await fetch('/api/newsletter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              consent: consentInput ? consentInput.checked : true,
              website: websiteInput ? websiteInput.value.trim() : ''
            })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            const unsubHtml = data.unsubscribeUrl
              ? ` <a href="${escapeHtmlText(data.unsubscribeUrl)}" class="underline text-amber-300 hover:text-amber-200 ml-1">Unsubscribe anytime</a>.`
              : '';
            setNewsFeedback(true, `${escapeHtmlText(data.message)}${unsubHtml}`);
            showToast(data.message);
            f.reset();
          } else {
            const errMsg = data.error || 'Unable to process subscription right now.';
            setNewsFeedback(false, escapeHtmlText(errMsg));
            showToast(errMsg);
          }
        } catch (err) {
          const errMsg = 'Connection error while subscribing. Please try again shortly.';
          setNewsFeedback(false, escapeHtmlText(errMsg));
          showToast(errMsg);
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origText;
          }
        }
      });
    }
  });
}

/* ==========================================================================
   8c. Blog Listing, Search, Category Filter, Pagination & Article Page
   ========================================================================== */
function matchesBlogCategory(post, selectedCategory) {
  if (!selectedCategory || selectedCategory === 'All Articles') return true;
  const tag = (post.tag || '').trim().toLowerCase();
  const selected = selectedCategory.toLowerCase();
  if (tag === selected) return true;
  if (selected === 'smtp & infrastructure' && (tag.includes('smtp') || tag.includes('mta') || tag.includes('infrastructure'))) return true;
  if (selected === 'email deliverability' && (tag.includes('deliverability') || tag.includes('dmarc') || tag.includes('spf') || tag.includes('dkim') || tag.includes('mta'))) return true;
  if (selected === 'email marketing' && tag.includes('email marketing')) return true;
  if (selected === 'marketing automation' && tag.includes('automation')) return true;
  if (selected === 'web development' && (tag.includes('web') || tag.includes('php'))) return true;
  if (selected === 'digital technology' && (tag.includes('tech') || tag.includes('database') || tag.includes('domain') || tag.includes('hosting'))) return true;
  return false;
}

function formatPublishedDate(dateStr) {
  if (!dateStr) return '';
  const normalized = String(dateStr).includes('T') ? String(dateStr) : `${String(dateStr).replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return String(dateStr);
  return parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function initHomeBlogSection() {
  const homeGrid = document.getElementById('home-blog-grid');
  if (!homeGrid) return;

  fetch('/api/blog', { cache: 'no-store' })
    .then(res => res.json())
    .then(data => {
      const posts = (data && data.posts) || [];
      const homePosts = posts.filter(p => Number(p.show_on_home) === 1);
      if (homePosts.length === 0) return;

      const badgeStyles = [
        'text-brand-blue bg-blue-50',
        'text-amber-600 bg-amber-50',
        'text-sky-600 bg-sky-50'
      ];

      homeGrid.innerHTML = homePosts.map((p, idx) => {
        const href = `/blog/${encodeURIComponent(p.slug)}`;
        const dateLabel = formatPublishedDate(p.created_at);
        const badgeCls = badgeStyles[idx % badgeStyles.length];
        return `
          <a href="${href}" class="holo-card card-3d bg-gray-50 rounded-2xl p-6 border border-gray-100 hover-lift block transition-all group">
            <span class="text-[10px] font-bold uppercase ${badgeCls} px-2.5 py-1 rounded-full">${escapeHtmlText(p.tag || 'Insights')}</span>
            <h3 class="font-bold text-slate-900 text-base mt-3 group-hover:text-blue-600 transition-colors">${escapeHtmlText(p.title)}</h3>
            <p class="text-xs text-gray-500 mt-2 leading-relaxed">${escapeHtmlText(p.excerpt || '')}</p>
            <div class="text-[11px] text-gray-400 mt-4">${escapeHtmlText(p.read_time || '5 min read')}${dateLabel ? ` • ${escapeHtmlText(dateLabel)}` : ''}</div>
          </a>
        `;
      }).join('');
    })
    .catch(() => {});
}

function initBlogPage() {
  const grid = document.getElementById('blog-articles-grid');
  if (!grid) return;

  const featuredSection = document.getElementById('featured-insights');
  const featuredSlot = document.getElementById('featured-article-slot');
  const searchInput = document.getElementById('blog-search-input');
  const catButtons = document.querySelectorAll('.blog-cat-btn');
  const paginationWrap = document.getElementById('blog-pagination-wrap');
  const loadMoreBtn = document.getElementById('blog-load-more-btn');

  let allPosts = [];
  let activeCategory = 'All Articles';
  let searchQuery = '';
  let visibleCount = 6;

  const renderCard = (post) => {
    const href = `/blog/${encodeURIComponent(post.slug)}`;
    const dateLabel = formatPublishedDate(post.created_at);
    const hasImg = Boolean(post.image_url);
    const coverHtml = hasImg
      ? `<div class="h-44 rounded-2xl overflow-hidden mb-5 border border-slate-100"><img src="${escapeHtmlText(post.image_url)}" alt="${escapeHtmlText(post.title)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"/></div>`
      : `<div class="h-36 rounded-2xl mb-5 bg-gradient-to-br from-blue-50 via-indigo-50 to-sky-50 border border-blue-100 flex items-center justify-center"><span class="font-mono text-xs font-bold uppercase tracking-widest text-blue-600">${escapeHtmlText(post.tag || 'Insights')}</span></div>`;

    return `
      <article class="holo-card card-3d hover-lift bg-white/95 backdrop-blur-md rounded-3xl border border-slate-200/90 p-6 sm:p-7 flex flex-col justify-between group">
        <div>
          ${coverHtml}
          <div class="flex items-center justify-between text-xs font-mono text-slate-400 mb-3">
            <span class="text-blue-600 font-bold bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">${escapeHtmlText(post.tag || 'Insights')}</span>
            <span>${escapeHtmlText(post.read_time || '')}</span>
          </div>
          <h3 class="text-lg sm:text-xl font-bold text-slate-900 mb-2.5 group-hover:text-blue-600 transition-colors leading-snug">
            <a href="${href}">${escapeHtmlText(post.title)}</a>
          </h3>
          <p class="text-slate-600 text-xs sm:text-sm leading-relaxed mb-5">
            ${escapeHtmlText(post.excerpt || '')}
          </p>
        </div>
        <div class="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
          <span class="text-slate-500 font-mono">${escapeHtmlText(dateLabel)}</span>
          <a href="${href}" class="font-bold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1">
            <span>Read More</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </article>
    `;
  };

  const renderPosts = () => {
    const filtered = allPosts.filter(p => {
      const catOk = matchesBlogCategory(p, activeCategory);
      if (!catOk) return false;
      if (!searchQuery) return true;
      const hay = `${p.title || ''} ${p.excerpt || ''} ${p.content || ''} ${p.tag || ''}`.toLowerCase();
      return hay.includes(searchQuery);
    });

    if (!filtered.length) {
      grid.innerHTML = `
        <div class="col-span-full bg-white/90 rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <p class="text-sm font-bold text-slate-900">No published articles match your current filter.</p>
          <p class="text-xs text-slate-500">Try clearing your search query or selecting All Articles.</p>
        </div>
      `;
      if (paginationWrap) paginationWrap.classList.add('hidden');
      return;
    }

    const slice = filtered.slice(0, visibleCount);
    grid.innerHTML = slice.map(renderCard).join('');

    if (paginationWrap) {
      paginationWrap.classList.toggle('hidden', filtered.length <= visibleCount);
    }
  };

  const renderFeatured = (posts) => {
    if (!featuredSection || !featuredSlot) return;
    // Strictly show only an actual article marked as featured by the website administrator
    const featured = posts.find(p => Number(p.is_featured) === 1);
    if (!featured) {
      featuredSection.classList.add('hidden');
      return;
    }

    const href = `/blog/${encodeURIComponent(featured.slug)}`;
    const dateLabel = formatPublishedDate(featured.created_at);
    const imgBlock = featured.image_url
      ? `<img src="${escapeHtmlText(featured.image_url)}" alt="${escapeHtmlText(featured.title)}" class="w-full h-64 lg:h-full object-cover rounded-2xl border border-blue-100"/>`
      : `<div class="w-full h-56 lg:h-full min-h-[220px] rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-8 flex flex-col justify-between"><span class="text-xs font-mono uppercase tracking-widest text-amber-300">Featured Insights</span><div class="text-xl font-display font-bold leading-snug">${escapeHtmlText(featured.tag || 'Insights')}</div></div>`;

    featuredSlot.innerHTML = `
      <article class="holo-card card-3d bg-white/95 rounded-3xl border border-blue-200/90 p-6 sm:p-10 shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div class="lg:col-span-5 h-full">${imgBlock}</div>
        <div class="lg:col-span-7 space-y-4">
          <div class="flex flex-wrap items-center gap-3 text-xs font-mono">
            <span class="px-3 py-1 rounded-full bg-blue-50 text-blue-600 border border-blue-200 font-bold">${escapeHtmlText(featured.tag || 'Featured')}</span>
            <span class="text-slate-500">${escapeHtmlText(dateLabel)}</span>
            <span class="text-slate-300">•</span>
            <span class="text-slate-500">${escapeHtmlText(featured.read_time || '')}</span>
          </div>
          <h3 class="text-2xl sm:text-3xl font-display font-extrabold text-slate-900 leading-tight">${escapeHtmlText(featured.title)}</h3>
          <p class="text-slate-600 text-sm sm:text-base leading-relaxed">${escapeHtmlText(featured.excerpt || '')}</p>
          <div class="pt-2">
            <a href="${href}" class="holo-btn-primary inline-flex items-center gap-2 px-7 py-3 text-xs font-black uppercase tracking-widest">
              <span>Read Article</span>
              <span aria-hidden="true">→</span>
            </a>
          </div>
        </div>
      </article>
    `;
    featuredSection.classList.remove('hidden');
  };

  const filterContainer = document.getElementById('blog-category-filters');

  const renderCategoryFilters = (posts) => {
    if (!filterContainer) return;
    const uniqueTags = [...new Set(
      (posts || []).map(p => String(p.tag || '').trim()).filter(Boolean)
    )];
    const categories = ['All Articles', ...uniqueTags];
    filterContainer.innerHTML = categories.map(cat => {
      const active = cat === activeCategory;
      const cls = active
        ? 'blog-cat-btn px-4 py-2 rounded-full text-xs font-bold bg-blue-600 text-white border border-blue-600 shadow-sm transition cursor-pointer'
        : 'blog-cat-btn px-4 py-2 rounded-full text-xs font-semibold bg-white/90 text-slate-700 border border-slate-200 hover:border-blue-400 transition cursor-pointer';
      return `<button type="button" data-category="${escapeHtmlText(cat)}" aria-pressed="${active}" class="${cls}">${escapeHtmlText(cat)}</button>`;
    }).join('');
  };

  if (filterContainer) {
    filterContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.blog-cat-btn');
      if (!btn) return;
      activeCategory = btn.dataset.category || 'All Articles';
      visibleCount = 6;
      filterContainer.querySelectorAll('.blog-cat-btn').forEach(b => {
        const active = b === btn;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('bg-blue-600', active);
        b.classList.toggle('text-white', active);
        b.classList.toggle('border-blue-600', active);
        b.classList.toggle('shadow-sm', active);
        b.classList.toggle('font-bold', active);
        b.classList.toggle('font-semibold', !active);
        b.classList.toggle('bg-white/90', !active);
        b.classList.toggle('text-slate-700', !active);
        b.classList.toggle('border-slate-200', !active);
      });
      renderPosts();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = (e.target.value || '').trim().toLowerCase();
      visibleCount = 6;
      renderPosts();
    });
  }

  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', () => {
      visibleCount += 6;
      renderPosts();
    });
  }

  fetch('/api/blog')
    .then(res => res.json())
    .then(data => {
      allPosts = (data && data.posts) || [];
      renderCategoryFilters(allPosts);
      renderFeatured(allPosts);
      renderPosts();
    })
    .catch(() => {
      grid.innerHTML = `<div class="col-span-full py-8 text-center text-xs text-slate-500">Unable to load articles right now. Please refresh to try again.</div>`;
    });
}

function initArticlePage() {
  if (document.body.dataset.articlePage !== 'true') return;

  const coverWrap = document.getElementById('article-cover-wrap');
  if (coverWrap) {
    const coverSrc = coverWrap.dataset.cover || '';
    if (coverSrc && !coverSrc.endsWith('/logo.webp') && !coverSrc.endsWith('/logo-mark.png')) {
      coverWrap.classList.remove('hidden');
    }
  }

  const pageUrl = window.location.href;
  const pageTitle = document.title;
  const liBtn = document.getElementById('share-linkedin');
  const xBtn = document.getElementById('share-x');
  const copyBtn = document.getElementById('share-copy-btn');

  if (liBtn) liBtn.href = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(pageUrl)}`;
  if (xBtn) xBtn.href = `https://twitter.com/intent/tweet?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(pageTitle)}`;
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(pageUrl);
        showToast('Article link copied to clipboard.');
      } catch (e) {
        showToast('Copy the URL from your browser address bar.');
      }
    });
  }

  const relSection = document.getElementById('related-articles-section');
  const relGrid = document.getElementById('related-articles-grid');
  if (!relSection || !relGrid) return;

  const currentSlug = decodeURIComponent(window.location.pathname.split('/').pop() || '');
  fetch('/api/blog')
    .then(r => r.json())
    .then(data => {
      const others = ((data && data.posts) || []).filter(p => p.slug !== currentSlug).slice(0, 3);
      if (!others.length) return;
      relGrid.innerHTML = others.map(p => `
        <a href="/blog/${encodeURIComponent(p.slug)}" class="holo-card card-3d hover-lift bg-white/90 rounded-2xl border border-slate-200 p-5 block">
          <div class="text-[11px] font-mono text-blue-600 font-bold mb-2">${escapeHtmlText(p.tag || 'Insights')}</div>
          <h3 class="text-base font-bold text-slate-900 mb-2 leading-snug">${escapeHtmlText(p.title)}</h3>
          <p class="text-xs text-slate-600 line-clamp-2">${escapeHtmlText(p.excerpt || '')}</p>
        </a>
      `).join('');
      relSection.classList.remove('hidden');
    })
    .catch(() => {});
}

function initTeamSection() {
  const foundersGridHome = document.getElementById('foundersGridHome');
  const foundersGridAbout = document.getElementById('foundersGrid');
  const membersGridHome = document.getElementById('teamMembersGridHome');
  const membersGridAbout = document.getElementById('teamMembersGrid');
  const seeMoreWrap = document.getElementById('home-team-see-more-wrap');
  const seeMoreBtn = document.getElementById('home-team-see-more-btn');

  if (!foundersGridHome && !foundersGridAbout && !membersGridHome && !membersGridAbout) return;

  const badgeThemes = [
    { bg: 'bg-blue-600 text-white', pill: 'bg-blue-50 text-blue-700 border-blue-200/90', roleText: 'text-blue-600' },
    { bg: 'bg-indigo-600 text-white', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200/90', roleText: 'text-indigo-600' },
    { bg: 'bg-sky-600 text-white', pill: 'bg-sky-50 text-sky-700 border-sky-200/90', roleText: 'text-sky-600' }
  ];

  const getInitials = (name) => {
    const parts = String(name || 'JT').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'JT';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const formatDomain = (url) => {
    if (!url) return '';
    return String(url).replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  };

  // Strict photo-free square card markup (never renders portrait images)
  const renderSquareCard = (member, idx, extraClass = '') => {
    const t = badgeThemes[idx % badgeThemes.length];
    const initials = getInitials(member.name);
    const badgeLabel = member.is_founder ? 'Founder' : 'Team Member';
    const cleanPhoneHref = member.phone ? 'tel:' + String(member.phone).replace(/[^\d+]/g, '') : '';
    const hasPov = Boolean(member.is_founder);
    const websiteAttr = member.website ? `data-website="${escapeHtmlText(member.website)}"` : '';

    return `
      <article class="${hasPov ? 'founder-square-card' : 'team-member-square-card'} ${extraClass}" ${websiteAttr}>
        <div class="pointer-events-none absolute -right-10 -top-10 w-32 h-32 rounded-full ${idx % 2 === 0 ? 'bg-blue-500/10' : 'bg-indigo-500/10'} blur-2xl"></div>
        <div class="relative z-10">
          <div class="flex items-center justify-between gap-2 mb-4">
            <div class="w-12 h-12 rounded-2xl ${idx % 2 === 0 ? 'bg-gradient-to-br from-blue-600 to-sky-500' : 'bg-gradient-to-br from-indigo-600 to-violet-500'} text-white font-mono font-extrabold text-sm tracking-wider flex items-center justify-center shadow-md shadow-blue-500/20 select-none">
              ${escapeHtmlText(initials)}
            </div>
            <span class="px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider border ${t.pill}">
              ${escapeHtmlText(member.role || badgeLabel)}
            </span>
          </div>
          <h3 class="text-xl font-extrabold text-slate-900 tracking-tight leading-snug">${escapeHtmlText(member.name || '')}</h3>
          ${member.company ? `<div class="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mt-1"><span class="w-1.5 h-1.5 rounded-full ${idx % 2 === 0 ? 'bg-blue-500' : 'bg-indigo-500'}"></span><span>${escapeHtmlText(member.company)}</span></div>` : ''}
          ${member.bio ? `<p class="text-[13px] text-slate-600 mt-3 leading-relaxed line-clamp-3">${escapeHtmlText(member.bio)}</p>` : ''}
        </div>
        <div class="relative z-10 pt-4 mt-4 border-t border-slate-100/90 flex items-center justify-between gap-2">
          ${member.phone ? `
            <a href="${escapeHtmlText(cleanPhoneHref)}" class="card-external-link inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-50 hover:bg-blue-50 border border-slate-200/80 hover:border-blue-200 text-xs font-semibold text-slate-700 hover:text-blue-600 transition-all">
              <span class="text-blue-500 text-[11px]" aria-hidden="true">☎</span>
              <span>${escapeHtmlText(member.phone)}</span>
            </a>
          ` : '<span></span>'}
          ${hasPov && member.website ? `<a href="${escapeHtmlText(member.website)}" target="_blank" rel="noopener noreferrer" aria-label="Visit ${escapeHtmlText(member.name || '')} website" class="card-external-link inline-flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-blue-600 transition-colors"><span>Visit</span><span aria-hidden="true">↗</span></a>` : ''}
        </div>
      </article>
    `;
  };

  const renderTwoFoundersPOV = (f1, f2) => {
    const f1Quote = String(f1.pov_text || f1.bio || '').replace(/^"|"$/g, '');
    const f2Quote = String(f2.pov_text || f2.bio || '').replace(/^"|"$/g, '');
    return `
      ${renderSquareCard(f1, 0, 'founder-card-primary')}
      <div class="pov-box" aria-live="polite">
        <div class="pov-content">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="pov-pre-heading">${escapeHtmlText(f1.pov_pre_heading || "Founder's POV")}</span>
            <button type="button" class="pov-close-btn text-xs font-bold text-slate-400 hover:text-slate-700 px-1.5 py-0.5 rounded" aria-label="Close POV">&times;</button>
          </div>
          <h3 class="pov-title">${escapeHtmlText(f1.pov_title || f1.role || 'Vision')}</h3>
          <p class="pov-text">"${escapeHtmlText(f1Quote)}"</p>
          <div class="mt-4 text-[11px] font-bold text-slate-500">— ${escapeHtmlText(f1.name || '')}, ${escapeHtmlText(f1.role || '')}</div>
        </div>
        <div class="pov-content">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="pov-pre-heading">${escapeHtmlText(f2.pov_pre_heading || "Co-Founder's POV")}</span>
            <button type="button" class="pov-close-btn text-xs font-bold text-slate-400 hover:text-slate-700 px-1.5 py-0.5 rounded" aria-label="Close POV">&times;</button>
          </div>
          <h3 class="pov-title">${escapeHtmlText(f2.pov_title || f2.role || 'Perspective')}</h3>
          <p class="pov-text">"${escapeHtmlText(f2Quote)}"</p>
          <div class="mt-4 text-[11px] font-bold text-slate-500">— ${escapeHtmlText(f2.name || '')}, ${escapeHtmlText(f2.role || '')}</div>
        </div>
      </div>
      ${renderSquareCard(f2, 1, 'founder-card-secondary')}
    `;
  };

  const bindInteractivePOV = (grid, autoCycle = false) => {
    if (!grid) return;
    const cards = grid.querySelectorAll('.founder-square-card');
    const povBox = grid.querySelector('.pov-box');
    const povContents = povBox ? povBox.querySelectorAll('.pov-content') : [];
    const card1 = cards[0];
    const card2 = cards[1];
    const pov1 = povContents[0];
    const pov2 = povContents[1];
    if (!card1 || !card2 || !povBox || !pov1 || !pov2) return;

    // Prevent clicking phone/website links inside cards from toggling POV
    grid.querySelectorAll('.card-external-link').forEach(link => {
      link.addEventListener('click', (e) => e.stopPropagation());
    });

    const isHomeMobilePOVDisabled = () => grid.id === 'foundersGridHome' && window.innerWidth <= 768;

    let activeScrollY = 0;
    let autoCycleActive = Boolean(autoCycle);
    let currentPOV = 0;
    let autoTimer = null;

    const showPOV = (idx) => {
      if (isHomeMobilePOVDisabled()) return;
      if (idx === 0) {
        pov2.style.display = 'none';
        pov1.style.display = 'block';
        grid.classList.add('show-pov-0');
        grid.classList.remove('show-pov-1');
      } else {
        pov1.style.display = 'none';
        pov2.style.display = 'block';
        grid.classList.add('show-pov-1');
        grid.classList.remove('show-pov-0');
      }
    };

    const clearPOV = (force = false) => {
      if (!force && (grid.classList.contains('active-0') || grid.classList.contains('active-1'))) return;
      grid.classList.remove('show-pov-0', 'show-pov-1');
    };

    const pauseAutoCycle = () => {
      if (autoTimer) {
        clearInterval(autoTimer);
        autoTimer = null;
      }
    };

    const startAutoCycle = () => {
      if (!autoCycleActive) return;
      pauseAutoCycle();
      autoTimer = setInterval(() => {
        currentPOV = currentPOV === 0 ? 1 : 0;
        showPOV(currentPOV);
      }, 3800);
    };

    if (autoCycleActive) {
      showPOV(0);
      startAutoCycle();
    }

    card1.addEventListener('mouseenter', () => {
      if (autoCycleActive) {
        pauseAutoCycle();
        currentPOV = 0;
        showPOV(0);
      } else if (!grid.classList.contains('active-0') && !grid.classList.contains('active-1')) {
        showPOV(0);
      }
    });

    card2.addEventListener('mouseenter', () => {
      if (autoCycleActive) {
        pauseAutoCycle();
        currentPOV = 1;
        showPOV(1);
      } else if (!grid.classList.contains('active-0') && !grid.classList.contains('active-1')) {
        showPOV(1);
      }
    });

    grid.addEventListener('mouseleave', () => {
      if (autoCycleActive) {
        startAutoCycle();
      } else {
        clearPOV();
      }
    });

    const togglePin = (idx) => {
      autoCycleActive = false;
      pauseAutoCycle();
      const cls = idx === 0 ? 'active-0' : 'active-1';
      const otherCls = idx === 0 ? 'active-1' : 'active-0';
      if (grid.classList.contains(cls)) {
        grid.classList.remove(cls);
        clearPOV(true);
      } else {
        grid.classList.remove(otherCls);
        grid.classList.add(cls);
        showPOV(idx);
        activeScrollY = window.scrollY;
      }
    };

    const openCardWebsite = (card) => {
      const url = card && card.getAttribute('data-website');
      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    };

    card1.addEventListener('click', () => openCardWebsite(card1));
    card2.addEventListener('click', () => openCardWebsite(card2));
    card1.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCardWebsite(card1); }
    });
    card2.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openCardWebsite(card2); }
    });

    grid.querySelectorAll('.pov-close-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        autoCycleActive = false;
        pauseAutoCycle();
        grid.classList.remove('active-0', 'active-1');
        clearPOV(true);
      });
    });

    document.addEventListener('click', (e) => {
      if (!grid.contains(e.target)) {
        grid.classList.remove('active-0', 'active-1');
        clearPOV(true);
      }
    });

    window.addEventListener('scroll', () => {
      if (grid.classList.contains('active-0') || grid.classList.contains('active-1')) {
        if (Math.abs(window.scrollY - activeScrollY) > 220) {
          grid.classList.remove('active-0', 'active-1');
          clearPOV(true);
        }
      }
    }, { passive: true });
  };

  const renderSection = (foundersContainer, membersContainer, members, autoCyclePov) => {
    const isFounder = (m) => m.is_founder === 1 || m.is_founder === true || String(m.is_founder) === '1';
    const founders = members.filter(isFounder).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));
    const otherMembers = members.filter(m => !isFounder(m)).sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

    if (foundersContainer) {
      if (founders.length === 0) {
        foundersContainer.style.display = 'none';
      } else if (founders.length === 2) {
        foundersContainer.style.display = '';
        foundersContainer.innerHTML = renderTwoFoundersPOV(founders[0], founders[1]);
        bindInteractivePOV(foundersContainer, autoCyclePov);
      } else {
        foundersContainer.style.display = '';
        foundersContainer.innerHTML = founders.map((f, idx) => renderSquareCard(f, idx)).join('');
      }
    }

    if (membersContainer) {
      if (otherMembers.length === 0) {
        membersContainer.style.display = 'none';
        membersContainer.innerHTML = '';
        if (seeMoreWrap && membersContainer === membersGridHome) seeMoreWrap.style.display = 'none';
      } else {
        membersContainer.style.display = 'grid';
        let expanded = false;
        const limit = (membersContainer === membersGridHome && seeMoreBtn) ? 3 : otherMembers.length;
        const paintMembers = () => {
          const slice = expanded ? otherMembers : otherMembers.slice(0, limit);
          membersContainer.innerHTML = slice.map((m, idx) => renderSquareCard(m, idx)).join('');
          if (seeMoreWrap && membersContainer === membersGridHome) {
            seeMoreWrap.style.display = otherMembers.length > 3 ? '' : 'none';
          }
          if (seeMoreBtn && membersContainer === membersGridHome) {
            seeMoreBtn.innerHTML = expanded
              ? '<span>Show Fewer Members</span> <span aria-hidden="true">↑</span>'
              : '<span>See More Team Members</span> <span aria-hidden="true">↓</span>';
          }
        };
        paintMembers();

        if (seeMoreBtn && membersContainer === membersGridHome && !seeMoreBtn.dataset.boundTeamToggle) {
          seeMoreBtn.dataset.boundTeamToggle = 'true';
          seeMoreBtn.addEventListener('click', () => {
            expanded = !expanded;
            paintMembers();
          });
        }
      }
    }
  };

  fetch('/api/team')
    .then(r => r.json())
    .then(data => {
      const members = Array.isArray(data && data.team) ? data.team : [];
      if (!members.length) return;
      renderSection(foundersGridHome, membersGridHome, members, false);
      renderSection(foundersGridAbout, membersGridAbout, members, true);
    })
    .catch(() => {});
}

function initPromoBannerAndPopup() {
  if (!document.getElementById('main-header')) return;
  getSiteSettings()
    .then(data => {
      if (!data) return;
      const promo = data && data.settings && data.settings.promo;
      if (!promo) return;

      const popup = promo.popup || {};
      const normalizePopupUrl = (u) => {
        if (!u) return '';
        return !u.startsWith('http') && !u.startsWith('/') ? '/' + u : u;
      };
      const getResponsivePopupUrl = () => {
        const isMobile = window.innerWidth < 768;
        const raw = isMobile
          ? (popup.mobile_image || popup.desktop_image || '')
          : (popup.desktop_image || popup.mobile_image || '');
        return normalizePopupUrl(raw);
      };
      const popupImgUrl = getResponsivePopupUrl();
      const hasActivePopup = Boolean(popup.enabled && popupImgUrl);

      const showPromoPopup = () => {
        const activeUrl = getResponsivePopupUrl();
        if (!activeUrl) return;
        const existing = document.getElementById('jt-promo-popup');
        if (existing) existing.remove();

        const probe = new Image();
        probe.onload = () => {
          const overlay = document.createElement('div');
          overlay.id = 'jt-promo-popup';
          overlay.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.68);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;';

          const imgTag = `<img id="jt-promo-popup-img" src="${escapeHtmlText(activeUrl)}" alt="Promotional Offer" style="width:auto;max-width:100%;max-height:82vh;border-radius:16px;box-shadow:0 25px 50px -12px rgba(0,0,0,0.45);object-fit:contain;display:block;" />`;
          const innerContent = popup.link_url
            ? `<a href="${escapeHtmlText(popup.link_url)}" style="display:block;">${imgTag}</a>`
            : imgTag;

          overlay.innerHTML = `
            <div style="position:relative;max-width:min(680px,92vw);width:auto;">
              <button type="button" id="jt-popup-close" aria-label="Close promotion" style="position:absolute;top:-12px;right:-12px;width:32px;height:32px;border-radius:9999px;background:#ffffff;color:#0f172a;border:1px solid #e2e8f0;box-shadow:0 8px 20px rgba(0,0,0,0.18);display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700;cursor:pointer;line-height:1;">&times;</button>
              ${innerContent}
            </div>
          `;
          document.body.appendChild(overlay);

          const onResizePopup = () => {
            const imgEl = document.getElementById('jt-promo-popup-img');
            const nextUrl = getResponsivePopupUrl();
            if (imgEl && nextUrl && imgEl.getAttribute('src') !== nextUrl) {
              imgEl.setAttribute('src', nextUrl);
            }
          };
          window.addEventListener('resize', onResizePopup);

          const closeModal = () => {
            window.removeEventListener('resize', onResizePopup);
            overlay.remove();
          };
          const closeBtn = document.getElementById('jt-popup-close');
          if (closeBtn) closeBtn.addEventListener('click', closeModal);
          overlay.addEventListener('click', (e) => {
            if (e.target === overlay) closeModal();
          });
        };
        probe.onerror = () => {
          console.warn('Promotional popup image failed to load:', activeUrl);
        };
        probe.src = activeUrl;
      };

      // 1. Promotional Announcement Bar
      if (promo.enabled && promo.text && !document.getElementById('jt-promo-bar')) {
        const speed = Math.max(5, Math.min(120, Number(promo.speed) || 45));
        const bar = document.createElement('div');
        bar.id = 'jt-promo-bar';
        bar.style.cssText = `position:fixed;top:0;left:0;right:0;z-index:9990;height:36px;background:linear-gradient(90deg,#1d4ed8,#4338ca,#1e40af);color:#ffffff;font-size:12px;font-weight:600;display:flex;align-items:center;overflow:hidden;box-shadow:0 2px 10px rgba(15,23,42,0.15);--promo-speed:${speed}s;`;

        let ctaHtml = '';
        if (promo.btnText) {
          if (hasActivePopup) {
            ctaHtml = `<button type="button" class="jt-promo-cta-btn" style="display:inline-flex;align-items:center;padding:2px 10px;border-radius:9999px;background:#ffffff;color:#1d4ed8;font-weight:700;font-size:11px;border:none;cursor:pointer;">${escapeHtmlText(promo.btnText)}</button>`;
          } else if (promo.btnUrl) {
            ctaHtml = `<a href="${escapeHtmlText(promo.btnUrl)}" style="display:inline-flex;align-items:center;padding:2px 10px;border-radius:9999px;background:#ffffff;color:#1d4ed8;font-weight:700;font-size:11px;text-decoration:none;">${escapeHtmlText(promo.btnText)}</a>`;
          }
        }

        const itemHtml = `<span style="display:inline-flex;align-items:center;gap:12px;">${escapeHtmlText(promo.text)} ${ctaHtml}</span>`;
        bar.innerHTML = `
          <div style="flex:1;overflow:hidden;">
            <div class="promo-marquee-track" style="padding:0 16px;">${itemHtml}${itemHtml}${itemHtml}${itemHtml}</div>
          </div>
        `;
        document.body.prepend(bar);

        const header = document.getElementById('main-header');
        if (header) {
          header.style.transitionProperty = 'transform, opacity, background-color, border-color, box-shadow';
          header.style.top = '36px';
        }

        if (hasActivePopup) {
          bar.querySelectorAll('.jt-promo-cta-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
              e.preventDefault();
              showPromoPopup();
            });
          });
        }
      }

      // 2. Promotional Popup Image (once per visit/session, resets automatically if image URL changes)
      if (hasActivePopup) {
        const seenKey = 'jt_promo_popup_seen::' + popupImgUrl;
        if (!sessionStorage.getItem(seenKey)) {
          sessionStorage.setItem(seenKey, '1');
          showPromoPopup();
        }
      }
    })
    .catch(() => {});
}

function initAboutVideoAutoplay() {
  const aboutSection = document.getElementById('about');
  if (!aboutSection) return;

  const mp4Video = document.getElementById('about-home-video');
  const ytFrame = document.getElementById('about-yt-player');
  if (!mp4Video && !ytFrame) return;

  let ytStarted = false;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        if (mp4Video) {
          mp4Video.muted = true;
          mp4Video.play().catch(() => {});
        }
        if (ytFrame && !ytStarted) {
          ytStarted = true;
          const ytId = ytFrame.getAttribute('data-yt-id');
          if (ytId) {
            ytFrame.src = `https://www.youtube.com/embed/${ytId}?autoplay=1&mute=1&loop=1&playlist=${ytId}&playsinline=1&rel=0`;
          }
        }
      } else {
        if (mp4Video && !mp4Video.paused) {
          mp4Video.pause();
        }
      }
    });
  }, { threshold: 0.3 });

  observer.observe(aboutSection);
}

function showToast(message) {
  const existingToast = document.getElementById('toast-container');
  if (existingToast) existingToast.remove();

  const toast = document.createElement('div');
  toast.id = 'toast-container';
  toast.className = 'fixed bottom-6 right-6 z-50 bg-slate-900 text-white text-xs font-semibold px-5 py-4 rounded-2xl shadow-2xl flex items-center gap-3 border border-blue-500/40 animate-bounce';
  toast.innerHTML = `
    <span>${message}</span>
    <button type="button" aria-label="Dismiss notification" onclick="this.parentElement.remove()" class="text-slate-400 hover:text-white text-base leading-none ml-2">&times;</button>
  `;

  document.body.appendChild(toast);

  setTimeout(() => {
    if (toast.parentElement) {
      toast.style.transition = 'opacity 0.5s ease';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 500);
    }
  }, 5500);
}

/* ==========================================================================
   9. Testimonials Carousel
   ========================================================================== */
const testimonialsData = [
  {
    quote: `"Jyotsnatech completely transformed our email delivery strategy. Our inbox placement improved dramatically within weeks, and their team is always proactive, responsive, and deeply knowledgeable on ISP mandates."`,
    author: 'Linda Miller',
    role: 'COO of Paytime',
    initials: 'LM',
    badgeBg: 'bg-blue-100 border-blue-200 text-blue-700',
    stars: '★★★★★'
  },
  {
    quote: `"Professional, technically brilliant, and remarkably easy to work with. Highly recommend Jyotsnatech to any ambitious business looking to scale bulk email campaigns and SMTP infrastructure."`,
    author: 'Daniel Kim',
    role: 'CEO, Northland Studio',
    initials: 'DK',
    badgeBg: 'bg-amber-100 border-amber-200 text-amber-700',
    stars: '★★★★★'
  },
  {
    quote: `"Jyotsnatech engineered our highest-volume bulk email infrastructure to date. We delivered over 10M promotional emails during Black Friday with zero ISP throttling or IP blocks. Exceptional partners!"`,
    author: 'Elena Rostova',
    role: 'CMO, Pure Balance Health',
    initials: 'ER',
    badgeBg: 'bg-sky-100 border-sky-200 text-sky-700',
    stars: '★★★★★'
  }
];

let currentTestimonialIdx = 0;

let testimonialAutoTimer = null;
function stopTestimonialAutoSlide() {
  if (testimonialAutoTimer) {
    clearInterval(testimonialAutoTimer);
    testimonialAutoTimer = null;
  }
}

function initTestimonialsCarousel() {
  const prevBtn = document.getElementById('prev-testimonial');
  const nextBtn = document.getElementById('next-testimonial');
  if (!prevBtn || !nextBtn) return;

  const updateCarousel = () => {
    const card1 = document.getElementById('testimonial-card-1');
    const card2 = document.getElementById('testimonial-card-2');
    if (!card1 || !card2) return;

    const t1 = testimonialsData[currentTestimonialIdx % testimonialsData.length];
    const t2 = testimonialsData[(currentTestimonialIdx + 1) % testimonialsData.length];

    renderTestimonialCard(card1, t1);
    renderTestimonialCard(card2, t2);
  };

  prevBtn.addEventListener('click', () => {
    stopTestimonialAutoSlide();
    currentTestimonialIdx = (currentTestimonialIdx - 1 + testimonialsData.length) % testimonialsData.length;
    updateCarousel();
  });

  nextBtn.addEventListener('click', () => {
    stopTestimonialAutoSlide();
    currentTestimonialIdx = (currentTestimonialIdx + 1) % testimonialsData.length;
    updateCarousel();
  });

  // Auto-advance every 2s on mobile; stops when user clicks a card or "Show more"
  if (window.innerWidth <= 768) {
    stopTestimonialAutoSlide();
    testimonialAutoTimer = setInterval(() => {
      currentTestimonialIdx = (currentTestimonialIdx + 1) % testimonialsData.length;
      updateCarousel();
    }, 2000);
  }
}

function renderTestimonialCard(cardElem, data) {
  cardElem.style.opacity = '0';
  cardElem.style.transform = 'translateY(6px)';

  setTimeout(() => {
    const plainLen = String(data.quote || '').replace(/<[^>]*>/g, '').length;
    const needsToggle = plainLen > 125;
    cardElem.innerHTML = `
      <div>
        <div class="text-4xl font-serif text-brand-blue leading-none mb-3">“</div>
        <p class="testimonial-quote-text text-sm text-slate-600 leading-relaxed font-medium ${needsToggle ? 'line-clamp-3' : ''}">
          ${data.quote}
        </p>
        ${needsToggle ? `<button type="button" class="testimonial-more-btn mt-2 text-xs font-bold text-blue-600 hover:underline cursor-pointer">Show more</button>` : ''}
      </div>
      <div class="flex items-center gap-3 mt-6 pt-4 border-t border-gray-50">
        <div class="w-10 h-10 rounded-full ${data.badgeBg} border flex items-center justify-center font-bold text-sm">
          ${data.initials}
        </div>
        <div>
          <h3 class="text-xs font-bold text-slate-900">${data.author}</h3>
          <p class="text-[11px] text-slate-400 font-medium">${data.role}</p>
          <div class="text-amber-400 text-xs mt-0.5 tracking-wide" aria-label="5 out of 5 stars">${data.stars || '★★★★★'}</div>
        </div>
      </div>
    `;
    cardElem.onclick = () => stopTestimonialAutoSlide();
    const moreBtn = cardElem.querySelector('.testimonial-more-btn');
    const quoteEl = cardElem.querySelector('.testimonial-quote-text');
    if (moreBtn && quoteEl) {
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        stopTestimonialAutoSlide();
        const expanded = !quoteEl.classList.contains('line-clamp-3');
        quoteEl.classList.toggle('line-clamp-3', expanded);
        moreBtn.textContent = expanded ? 'Show more' : 'Show less';
      });
    }
    cardElem.style.transition = 'all 0.3s ease';
    cardElem.style.opacity = '1';
    cardElem.style.transform = 'translateY(0)';
  }, 150);
}

/* ==========================================================================
   10. ScrollSpy & Navigation Highlight
   ========================================================================== */
function initScrollSpy() {
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.desktop-nav-link');

  if (!sections.length || !navLinks.length) return;

  window.addEventListener('scroll', () => {
    let currentSectionId = '';
    const scrollPos = window.scrollY + 140;

    sections.forEach(section => {
      const sectionTop = section.offsetTop;
      const sectionHeight = section.offsetHeight;
      if (scrollPos >= sectionTop && scrollPos < sectionTop + sectionHeight) {
        currentSectionId = section.getAttribute('id');
      }
    });

    navLinks.forEach(link => {
      const href = link.getAttribute('href');
      if (href && !href.startsWith('#')) return;

      link.classList.remove('text-blue-600', 'font-bold');
      link.classList.add('text-slate-600');
      
      if (href === `#${currentSectionId}`) {
        link.classList.remove('text-slate-600');
        link.classList.add('text-blue-600', 'font-bold');
      }
    });
  });
}

/* ==========================================================================
   11. Video Reel Modal
   ========================================================================== */
function initReelModal() {
  const watchBtn = document.getElementById('watch-reel-btn');
  const modal = document.getElementById('reel-modal');
  const closeBtn = document.getElementById('close-reel-modal');

  if (!modal) return;

  const openModal = (e) => {
    if (e) e.preventDefault();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
  };

  const closeModal = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
    modal.querySelectorAll('video').forEach(v => { try { v.pause(); } catch (_) {} });
    modal.querySelectorAll('iframe').forEach(f => {
      const src = f.getAttribute('src');
      if (src) { f.setAttribute('src', src); }
    });
  };

  if (watchBtn) watchBtn.addEventListener('click', openModal);
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });
}

/* ==========================================================================
   12. Case Study Modals
   ========================================================================== */
function initCaseStudyModals() {
  const caseButtons = document.querySelectorAll('.open-case-study');
  const modal = document.getElementById('case-study-modal');
  const closeBtn = document.getElementById('close-case-modal');
  const modalTitle = document.getElementById('case-modal-title');
  const modalBody = document.getElementById('case-modal-body');

  if (!modal) return;

  const caseDetails = {
    'Bloom & Wild': {
      category: 'Bulk Email Campaigns & MTA Clustering',
      results: '10.2M Emails Delivered | 38.4% Peak Open Rate | 0 IP Blocks',
      description: 'We engineered a high-throughput dedicated MTA cluster with algorithmic IP rotation for Bloom & Wild. Dispatched 10M+ holiday flash sale emails with zero ISP throttling and unprecedented deliverability.'
    },
    'Paytime': {
      category: 'Fintech Transactional & Bulk Deliverability',
      results: 'High Inbox Placement | 0.01s OTP Latency | 2048-bit DKIM',
      description: 'Overhauled Paytime’s email deliverability and MTA infrastructure. Implemented strict DMARC policies, dedicated IP warmup ladders, and sub-second OTP relay speeds for fintech compliance.'
    },
    'Northland Studio': {
      category: 'B2B Email Automation & Outbound SMTP',
      results: '+310 B2B Enterprise Leads | 62.5% Open Rate | Automated Drip',
      description: 'Architected automated drip workflows and secondary domain IP warming pipelines for Northland Studio. Generated 310+ high-intent enterprise client contracts without impacting corporate domain reputation.'
    },
    'Pure Balance': {
      category: 'Subscriber Segmentation & Dynamic Drip Workflows',
      results: '4.8x Engagement Lift | 0.02% Spam Complaints | MySQL Queue Sync',
      description: 'Integrated dynamic PHP subscriber queues and automated behavior-triggered onboarding workflows. Scaled active audience engagement while maintaining a spotless ISP sender reputation.'
    }
  };

  const closeModal = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
  };

  caseButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const projectName = btn.getAttribute('data-project') || 'Bloom & Wild';
      const details = caseDetails[projectName] || caseDetails['Bloom & Wild'];

      if (modalTitle) modalTitle.innerText = projectName;
      if (modalBody) {
        modalBody.innerHTML = `
          <div class="inline-block px-3 py-1 rounded-full bg-blue-50 text-brand-blue text-xs font-bold uppercase mb-3">
            ${details.category}
          </div>
          <div class="text-sm font-bold text-blue-700 bg-blue-50/80 p-3 rounded-xl mb-4 border border-blue-200">
            📊 ${details.results}
          </div>
          <p class="text-sm text-slate-600 leading-relaxed mb-6">
            ${details.description}
          </p>
          <div class="flex justify-end">
            <button type="button" onclick="document.getElementById('case-study-modal').classList.add('hidden'); document.body.style.overflow='';" class="px-5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-semibold hover:bg-slate-800 transition">
              Close Preview
            </button>
          </div>
        `;
      }

      modal.classList.remove('hidden');
      modal.classList.add('flex');
      document.body.style.overflow = 'hidden';
    });
  });

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });
}

/* ==========================================================================
   12b. Services Page Detailed Floating Modals (Excludes Core Overview Cards)
   ========================================================================== */
function initServiceDetailsModals() {
  const sectionConfigs = [
    { id: 'email-solutions', category: 'Email Marketing & Delivery', accentText: 'text-blue-600', accentBadge: 'bg-blue-50 text-blue-700 border-blue-200', accentBox: 'bg-blue-50/70 border-blue-200/80' },
    { id: 'web-development', category: 'Website Design & Development', accentText: 'text-indigo-600', accentBadge: 'bg-indigo-50 text-indigo-700 border-indigo-200', accentBox: 'bg-indigo-50/70 border-indigo-200/80' },
    { id: 'php-database', category: 'PHP & Database Solutions', accentText: 'text-sky-600', accentBadge: 'bg-sky-50 text-sky-700 border-sky-200', accentBox: 'bg-sky-50/70 border-sky-200/80' },
    { id: 'infrastructure', category: 'Domain & Hosting Management', accentText: 'text-emerald-700', accentBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200', accentBox: 'bg-emerald-50/70 border-emerald-200/80' }
  ];

  const targetSections = sectionConfigs
    .map(cfg => ({ cfg, el: document.getElementById(cfg.id) }))
    .filter(item => item.el);

  if (targetSections.length === 0) return;

  const serviceDetailsMap = {
    'Bulk Email Marketing': {
      about: 'End-to-end bulk email campaign execution engineered for high-volume permission-based outreach without sacrificing sender reputation or inbox placement.',
      help: [
        'Plan structured send schedules, audience throttling, and ISP-friendly batching for large campaigns.',
        'Eliminate spam triggers in headers, subject lines, and HTML markup before dispatch.',
        'Monitor bounce handling, unsubscribes, and complaint feedback loops automatically.',
        'Scale promotional, announcement, and retention broadcasts reliably across growing subscriber lists.'
      ]
    },
    'SMTP & Email Delivery Services': {
      about: 'Dedicated SMTP relay infrastructure and tuned MTA routing designed to dispatch transactional and bulk mail rapidly with consistent mailbox acceptance.',
      help: [
        'Configure custom SMTP clusters, relay hosts, and TLS-encrypted submission endpoints.',
        'Optimize connection concurrency, retry backoffs, and queue routing across Gmail, Outlook, and Yahoo.',
        'Separate transactional OTP/receipt traffic from marketing streams to protect critical mail.',
        'Provide real-time delivery logs, bounce diagnostics, and operational SLA monitoring.'
      ]
    },
    'Email Marketing Automation': {
      about: 'Behavior-driven automated email journeys that engage prospects and customers at the right lifecycle moment without manual follow-up bottlenecks.',
      help: [
        'Design welcome sequences, onboarding drips, renewal reminders, and re-engagement flows.',
        'Connect website forms, CRM events, and database actions to automated trigger queues.',
        'Personalize send timing and conditional branches based on recipient interactions.',
        'Audit automation health regularly to keep conversion rates high and list fatigue low.'
      ]
    },
    'Email Campaign Design & Content Creation': {
      about: 'Responsive, high-clarity email templates and persuasive copywriting crafted to render cleanly across desktop, mobile, and dark-mode clients.',
      help: [
        'Build modular HTML email templates tested across Gmail, Apple Mail, and Outlook.',
        'Maintain healthy image-to-text ratios and accessible typography so messages pass spam filters.',
        'Write focused subject lines, preheaders, and CTA blocks aligned with campaign goals.',
        'Include compliant unsubscribe footers, physical business details, and brand styling.'
      ]
    },
    'Email List Management & Segmentation': {
      about: 'Disciplined contact hygiene, permission verification, and behavioral segmentation so every send targets engaged, valid recipients.',
      help: [
        'Remove invalid addresses, syntax errors, role accounts, and chronic hard bounces.',
        'Segment subscribers by engagement recency, lifecycle stage, purchase history, or interest.',
        'Implement double opt-in and automated sunset policies for unengaged contacts.',
        'Reduce bounce and spam-complaint rates to preserve strong domain reputation.'
      ]
    },
    'Email Deliverability Management': {
      about: 'Proactive inbox placement engineering focused on keeping your domain and IP reputation trusted by major mailbox providers.',
      help: [
        'Diagnose why campaigns land in Spam or Promotions tabs and pinpoint authentication or content gaps.',
        'Track Postmaster Tools, SNDS signals, blocklist status, and ISP deferral codes.',
        'Guide structured volume warmups after domain changes, migrations, or new infrastructure launches.',
        'Deliver practical remediation plans for bounced, throttled, or filtered email streams.'
      ]
    },
    'SPF, DKIM & DMARC Configuration': {
      about: 'Cryptographic domain authentication setup that proves message legitimacy to receiving mail servers and shields your brand from spoofing.',
      help: [
        'Audit and flatten bloated SPF TXT records so lookups remain under RFC limits.',
        'Generate and publish 2048-bit DKIM signing keys across every authorized sending platform.',
        'Deploy DMARC policies progressively from monitoring (p=none) toward enforcement (quarantine/reject).',
        'Verify aligned Return-Path/rDNS records and BIMI readiness for stronger brand trust.'
      ]
    },
    'Dedicated IP & SMTP IP Rotation': {
      about: 'Isolated sending IP environments and controlled IP rotation strategies tailored for organizations dispatching high daily email volumes.',
      help: [
        'Provision clean dedicated IPs with proper PTR/rDNS and forward-confirmed hostnames.',
        'Execute gradual multi-week warmup schedules matched to daily volume and engagement.',
        'Configure balanced pool rotation rules so no single IP hits sudden ISP rate thresholds.',
        'Isolate high-risk or cold streams from core transactional IPs.'
      ]
    },
    'Email Analytics & Reporting': {
      about: 'Clear operational visibility into delivery health, inbox engagement, bounce classifications, and conversion outcomes after every campaign.',
      help: [
        'Track delivered counts, soft vs. hard bounce breakdowns, and ISP-level acceptance rates.',
        'Measure opens, link clicks, unsubscribes, and campaign ROI without guesswork.',
        'Spot engagement drops early by mailbox domain (Gmail, Outlook, Yahoo, custom corporate).',
        'Turn campaign telemetry into actionable improvements for subject lines, timing, and segmentation.'
      ]
    },
    'Custom Business Website Design': {
      about: 'Tailored, conversion-focused web interfaces designed around your brand identity, trust credibility, and customer clarity.',
      help: [
        'Craft bespoke page layouts structured around your services, value proposition, and buyer journey.',
        'Establish cohesive typography, color hierarchy, and clean interactive visual polish.',
        'Optimize above-the-fold messaging and lead-capture pathways to drive higher enquiries.',
        'Avoid bloated generic templates with lightweight, brand-specific UI engineering.'
      ]
    },
    'Responsive Multi-Device Development': {
      about: 'Mobile-first frontend implementation ensuring seamless usability, crisp readability, and zero layout breakage across phones, tablets, and desktops.',
      help: [
        'Engineer fluid CSS Grid and Flexbox layouts tuned for 360px mobile screens through 4K displays.',
        'Design touch-friendly navigation drawers, interactive cards, modals, and forms for mobile users.',
        'Eliminate horizontal overflow, clipped text, and awkward spacing across browser engines.',
        'Validate cross-device interaction speed and visual consistency before deployment.'
      ]
    },
    'SEO-Friendly Structure & Speed': {
      about: 'Clean semantic HTML architecture, fast page loads, and technical SEO foundations built so search engines crawl and rank your business accurately.',
      help: [
        'Implement semantic headings, clean extensionless URLs, canonical tags, and XML sitemaps.',
        'Structure OpenGraph and JSON-LD Schema metadata for richer search and social previews.',
        'Minimize render-blocking scripts and optimize assets for fast Core Web Vitals.',
        'Maintain crawlable internal linking across service, blog, career, and contact pages.'
      ]
    },
    'Custom PHP Development': {
      about: 'Reliable, maintainable server-side PHP engineering built for custom business logic, form processing, integrations, and dynamic web platforms.',
      help: [
        'Develop clean, modular PHP endpoints for enquiry workflows, portals, and business automations.',
        'Implement strict server-side validation, prepared statements, CSRF/spam protection, and clean error handling.',
        'Integrate third-party REST APIs, email relays, CRM webhooks, and payment/notification pipelines.',
        'Refactor legacy PHP scripts for modern PHP versions, security hardening, and faster execution.'
      ]
    },
    'Database Integration & Architecture': {
      about: 'Well-structured relational database schemas (MySQL / PostgreSQL / SQLite) built for data integrity, fast queries, and smooth reporting.',
      help: [
        'Design normalized tables, foreign-key relationships, and proper indexing for high-traffic queries.',
        'Connect websites, admin dashboards, and subscriber queues cleanly without sync bottlenecks.',
        'Establish safe backup routines, migration scripts, and clean query tuning.',
        'Resolve slow queries, duplicate records, or broken CRM/web form data pipelines.'
      ]
    },
    'Backend Systems & Custom Web Apps': {
      about: 'Purpose-built internal dashboards, client portals, and administrative systems tailored around your exact operational workflows.',
      help: [
        'Build role-based admin dashboards to manage leads, content, careers, and system configurations.',
        'Create custom workflow tools with real-time filtering, status tracking, and CSV/Excel exports.',
        'Secure authentication flows using hashed credentials, signed tokens, and protected admin APIs.',
        'Maintain clean backend architecture that scales smoothly as team and client operations grow.'
      ]
    },
    'Domain Registration & DNS Setup': {
      about: 'Complete domain lifecycle coordination and precision DNS administration so websites, mail servers, and verification records resolve reliably.',
      help: [
        'Configure A, AAAA, CNAME, MX, TXT, SPF, DKIM, DMARC, and custom subdomains cleanly.',
        'Coordinate domain transfers, registrar locks, WHOIS privacy, and renewal reminders.',
        'Audit existing DNS zones to eliminate conflicting records or broken mail routing.',
        'Minimize propagation downtime during server, email, or website migrations.'
      ]
    },
    'Website Hosting & Server Configuration': {
      about: 'Dependable hosting provisioning and server tuning engineered for uptime, fast response times, and predictable traffic handling.',
      help: [
        'Select and configure VPS, cloud, or managed hosting environments matched to workload needs.',
        'Set up Node.js/PHP runtimes, reverse proxies, compression, caching headers, and firewall rules.',
        'Execute smooth website deployments and zero-downtime updates with Git/CI workflows.',
        'Monitor server resource utilization, disk usage, and uptime alerts proactively.'
      ]
    },
    'SSL Setup & Ongoing Technical Support': {
      about: 'End-to-end HTTPS encryption setup, automated certificate renewals, and responsive technical care keeping your site safe and up to date.',
      help: [
        'Provision and automate SSL/TLS certificates across root domains and subdomains.',
        'Enforce secure HTTPS redirects and resolve mixed-content or browser trust warnings.',
        'Handle ongoing updates, bug fixes, dependency patches, and content/UI adjustments.',
        'Provide direct engineering assistance whenever technical issues or scaling needs arise.'
      ]
    }
  };

  let modal = document.getElementById('service-detail-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'service-detail-modal';
    modal.className = 'fixed inset-0 z-50 modal-backdrop hidden items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl sm:rounded-3xl overflow-hidden max-w-4xl w-full my-auto shadow-2xl relative border border-blue-200/90" role="dialog" aria-modal="true" aria-labelledby="svc-modal-title">
        <div class="p-4 sm:p-6 border-b border-slate-200/80 flex items-start justify-between gap-3 bg-gradient-to-r from-blue-50/90 via-white to-indigo-50/80">
          <div class="flex items-start gap-3.5 min-w-0">
            <div id="svc-modal-icon" class="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0"></div>
            <div class="min-w-0">
              <span id="svc-modal-category" class="inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border mb-1.5">Service Overview</span>
              <h3 id="svc-modal-title" class="font-extrabold text-slate-900 text-lg sm:text-xl leading-snug">Service Details</h3>
            </div>
          </div>
          <button type="button" id="close-service-modal" aria-label="Close Service Window" class="w-10 h-10 rounded-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-100 text-slate-500 hover:text-slate-900 flex items-center justify-center text-xl leading-none cursor-pointer transition shrink-0">&times;</button>
        </div>
        <div id="svc-modal-body" class="p-5 sm:p-7 max-h-[68vh] overflow-y-auto space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed"></div>
        <div class="p-4 sm:p-6 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button type="button" id="cancel-service-modal" class="holo-btn-secondary px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer transition">Close</button>
          <a href="/contact#proposal-form" class="holo-btn-primary inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider">
            <span>Request This Service</span>
            <span aria-hidden="true">→</span>
          </a>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  const closeModal = () => {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
  };

  const openServiceModal = (card, cfg) => {
    const titleEl = card.querySelector('h3');
    const summaryEl = card.querySelector('p');
    const iconBox = card.querySelector('.w-11.h-11');
    const title = titleEl ? titleEl.textContent.trim() : 'Service';
    const shortSummary = summaryEl ? summaryEl.textContent.trim() : '';
    const detail = serviceDetailsMap[title] || {
      about: shortSummary || 'Structured engineering and operational delivery tailored to your business workflow.',
      help: [
        'Audit your current architecture, workflow requirements, and technical bottlenecks.',
        'Configure and implement reliable systems aligned with industry best practices.',
        'Provide clear documentation, monitoring, and ongoing engineering support.'
      ]
    };

    const modalTitle = document.getElementById('svc-modal-title');
    const modalCat = document.getElementById('svc-modal-category');
    const modalIcon = document.getElementById('svc-modal-icon');
    const modalBody = document.getElementById('svc-modal-body');

    if (modalTitle) modalTitle.textContent = title;
    if (modalCat) {
      modalCat.textContent = cfg.category;
      modalCat.className = `inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border mb-1.5 ${cfg.accentBadge}`;
    }
    if (modalIcon && iconBox) {
      modalIcon.className = iconBox.className;
      modalIcon.innerHTML = iconBox.innerHTML;
    }

    if (modalBody) {
      modalBody.innerHTML = `
        <div class="space-y-2">
          <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-900">About This Service</h4>
          <p class="text-slate-700 leading-relaxed">${escapeHtmlText(detail.about)}</p>
          ${shortSummary && detail.about !== shortSummary ? `<p class="text-xs text-slate-500 leading-relaxed">${escapeHtmlText(shortSummary)}</p>` : ''}
        </div>
        <div class="rounded-2xl border p-4 sm:p-6 ${cfg.accentBox}">
          <h4 class="text-[11px] font-extrabold uppercase tracking-wider text-slate-900 mb-3.5">How We Can Help</h4>
          <ul class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${detail.help.map(point => `
              <li class="flex items-start gap-2.5 text-slate-700">
                <span class="w-5 h-5 rounded-md bg-white border border-slate-200/80 ${cfg.accentText} flex items-center justify-center shrink-0 mt-0.5 font-bold text-[11px]">✓</span>
                <span>${escapeHtmlText(point)}</span>
              </li>
            `).join('')}
          </ul>
        </div>
      `;
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
  };

  targetSections.forEach(({ cfg, el }) => {
    const gridCards = el.querySelectorAll('.grid > div');
    gridCards.forEach(card => {
      if (card.dataset.svcModalBound === '1') return;
      card.dataset.svcModalBound = '1';
      card.classList.add('cursor-pointer', 'focus:outline-none', 'focus-visible:ring-2', 'focus-visible:ring-blue-600');
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');

      const titleText = (card.querySelector('h3') && card.querySelector('h3').textContent.trim()) || 'service';
      card.setAttribute('aria-label', `Open details for ${titleText}`);

      if (!card.querySelector('.svc-card-more-cta')) {
        const footerBar = document.createElement('div');
        footerBar.className = `svc-card-more-cta pt-4 mt-5 border-t border-slate-100 flex items-center justify-between text-xs font-bold font-mono ${cfg.accentText}`;
        footerBar.innerHTML = `<span>About &amp; How We Help</span><span aria-hidden="true" class="group-hover:translate-x-1 transition-transform">→</span>`;
        card.appendChild(footerBar);
      }

      card.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        openServiceModal(card, cfg);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openServiceModal(card, cfg);
        }
      });
    });
  });

  ['close-service-modal', 'cancel-service-modal'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', closeModal);
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) closeModal();
  });
}

function initServiceFloatingModal() {
  const pathNorm = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathNorm !== '/services') return;

  const serviceBriefs = {
    '/services/email-marketing': {
      num: '01',
      breadcrumb: 'Email Marketing',
      title: 'Email Marketing & Delivery Solutions',
      badgeBg: 'bg-blue-50 text-blue-700 border-blue-200/90',
      panelBg: 'bg-blue-50/70 border-blue-100',
      dotBg: 'bg-blue-600',
      textAccent: 'text-blue-600',
      cardBorder: 'border-blue-200/80',
      description: 'Email marketing and reliable delivery infrastructure allow businesses to reach customers directly in their primary inbox with timely promotions, onboarding sequences, and essential transactional notifications.',
      benefits: [
        'Higher primary inbox placement through proper SPF, DKIM, and DMARC domain authentication.',
        'Consistent audience engagement with clean list segmentation and automated follow-up journeys.',
        'Dedicated SMTP & IP isolation so your sending reputation stays protected as volume grows.',
        'Clear performance visibility across delivery, opens, clicks, and bounce hygiene.'
      ],
      howWeHelp: 'Jyotsnatech handles your entire email setup—from configuring dedicated SMTP relays, DNS authentication records, and warm-up pacing to designing responsive campaigns and automation workflows tailored to your audience.',
      ctaLabel: 'Discuss Email Marketing Requirements'
    },
    '/services/web-development': {
      num: '02',
      breadcrumb: 'Website Design & Dev',
      title: 'Website Design & Development',
      badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200/90',
      panelBg: 'bg-indigo-50 border-indigo-100',
      dotBg: 'bg-indigo-600',
      textAccent: 'text-indigo-600',
      cardBorder: 'border-indigo-200/80',
      description: 'Your website is your digital storefront—combining visual credibility, fast page speed, and clear navigation so visitors understand your offerings quickly and take action effortlessly on any screen.',
      benefits: [
        'Clean, mobile-responsive layouts that adapt seamlessly across phones, tablets, and desktops.',
        'Fast initial loading speed and stable layout ergonomics built for stronger Core Web Vitals.',
        'SEO-friendly page structure, semantic headings, and schema markup for better search visibility.',
        'Conversion-focused service sections and clear enquiry flows that turn traffic into real leads.'
      ],
      howWeHelp: 'Jyotsnatech designs and builds custom business websites around your brand identity—structuring clean visual interfaces, lightweight optimized assets, accessible navigation, and ready-to-convert contact workflows.',
      ctaLabel: 'Discuss Website Design & Development'
    },
    '/services/php-database': {
      num: '03',
      breadcrumb: 'PHP & Database',
      title: 'PHP & Database Solutions',
      badgeBg: 'bg-sky-50 text-sky-700 border-sky-200/90',
      panelBg: 'bg-sky-50 border-sky-100',
      dotBg: 'bg-sky-600',
      textAccent: 'text-sky-600',
      cardBorder: 'border-sky-200/80',
      description: 'Custom PHP applications and well-structured relational databases power dynamic business workflows—enabling secure lead capture, client portals, automated mail queues, and organized operational data.',
      benefits: [
        'Clean, maintainable server-side PHP logic tailored specifically to your business rules.',
        'Structured relational database schemas for fast lookups and dependable record integrity.',
        'Custom admin dashboards to manage content, enquiries, team updates, and uploads safely.',
        'Reliable API and webhook integrations connecting your website with CRM or SMTP systems.'
      ],
      howWeHelp: 'Jyotsnatech architects and develops custom PHP modules, database integrations, and administrative portals—ensuring your backend data stays accurate, backed up, and easy for your team to manage.',
      ctaLabel: 'Discuss PHP & Database Requirements'
    },
    '/services/domain-hosting': {
      num: '04',
      breadcrumb: 'Domain & Hosting',
      title: 'Domain & Hosting Management',
      badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      panelBg: 'bg-emerald-50 border-emerald-100',
      dotBg: 'bg-emerald-600',
      textAccent: 'text-emerald-700',
      cardBorder: 'border-emerald-200/80',
      description: 'Dependable domain administration, clean DNS routing, SSL security, and stable web hosting keep your website and email online around the clock without technical disruptions or misconfiguration.',
      benefits: [
        'Accurate DNS zone setup covering web records, email MX routing, and domain verification.',
        'SSL/TLS encryption and canonical HTTPS routing for visitor trust and browser security.',
        'Stable server configuration tuned for availability, asset compression, and smooth traffic handling.',
        'Smooth zero-downtime migrations and ongoing technical maintenance as your needs evolve.'
      ],
      howWeHelp: 'Jyotsnatech handles domain setup, DNS administration, hosting environment configuration, SSL provisioning, and continuous technical care so your online infrastructure runs smoothly without guesswork.',
      ctaLabel: 'Request Domain & Hosting Support'
    }
  };

  let overlay = null;
  let pushedState = false;

  const closeOverlay = (skipHistory = false) => {
    if (!overlay || overlay.classList.contains('hidden')) return;
    overlay.classList.add('hidden');
    overlay.classList.remove('flex');
    document.body.style.overflow = '';
    if (!skipHistory && pushedState && window.location.pathname !== '/services') {
      pushedState = false;
      history.pushState({}, '', '/services');
    }
  };

  const openOverlay = (slug, data) => {
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'svc-floating-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-labelledby', 'svc-floating-title');
      overlay.className = 'fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm hidden items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto';
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeOverlay();
      });
      document.body.appendChild(overlay);
    }

    const benefitsList = data.benefits.map(b => `
      <li class="flex items-start gap-2.5 text-sm text-slate-700 leading-relaxed">
        <span class="w-1.5 h-1.5 rounded-full ${data.dotBg} mt-2 shrink-0" aria-hidden="true"></span>
        <span>${b}</span>
      </li>
    `).join('');

    overlay.innerHTML = `
      <div class="svc-float-modal-card w-full max-w-4xl my-auto">
        <div class="text-center mb-4">
          <div class="inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-full bg-white/90 border border-blue-200/80 shadow-sm text-[11px] font-semibold uppercase tracking-[0.2em]">
            <span class="text-blue-600 font-bold">Home</span>
            <span class="text-slate-300" aria-hidden="true">//</span>
            <span class="text-blue-600 font-bold">Services</span>
            <span class="text-slate-300" aria-hidden="true">//</span>
            <span class="text-slate-600">${data.breadcrumb}</span>
          </div>
        </div>
        <div class="holo-card bg-white/95 backdrop-blur-xl rounded-2xl sm:rounded-3xl border ${data.cardBorder} shadow-2xl p-5 sm:p-8 lg:p-10 relative">
          <div class="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-100">
            <span class="px-3 py-1 rounded-full text-xs font-mono font-bold uppercase tracking-wider border ${data.badgeBg}">
              Service ${data.num} // Overview
            </span>
            <button type="button" id="svc-float-close-x" aria-label="Close service card" class="w-10 h-10 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200 flex items-center justify-center text-xl font-bold leading-none transition cursor-pointer shrink-0">
              &times;
            </button>
          </div>
          <h2 id="svc-floating-title" class="text-xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-2.5 leading-tight">
            ${data.title}
          </h2>
          <p class="text-sm sm:text-base text-slate-600 leading-relaxed mb-6">
            ${data.description}
          </p>
          <div class="rounded-2xl border p-4 sm:p-6 mb-6 ${data.panelBg}">
            <h3 class="text-xs font-mono font-bold uppercase tracking-widest ${data.textAccent} mb-3.5">
              How Your Business Benefits
            </h3>
            <ul class="grid grid-cols-1 md:grid-cols-2 gap-3.5">${benefitsList}</ul>
          </div>
          <div class="space-y-2 mb-7">
            <h3 class="text-base sm:text-lg font-extrabold text-slate-900">How Jyotsnatech Helps You</h3>
            <p class="text-sm sm:text-base text-slate-600 leading-relaxed">${data.howWeHelp}</p>
          </div>
          <div class="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <a href="/contact#proposal-form" class="holo-btn-primary px-7 py-3.5 rounded-xl text-xs font-extrabold tracking-widest uppercase cursor-pointer shadow-[0_8px_24px_rgba(39,100,165,0.28)] inline-flex items-center justify-center gap-2 text-center">
              <span>${data.ctaLabel}</span>
              <span aria-hidden="true">→</span>
            </a>
            <button type="button" id="svc-float-close-btn" class="holo-btn-secondary px-6 py-3.5 rounded-xl text-xs font-bold tracking-widest uppercase border border-slate-300/90 hover:border-blue-600 text-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer">
              <span>Close</span>
            </button>
          </div>
        </div>
      </div>
    `;

    overlay.classList.remove('hidden');
    overlay.classList.add('flex');
    document.body.style.overflow = 'hidden';

    const closeX = document.getElementById('svc-float-close-x');
    const closeBtn = document.getElementById('svc-float-close-btn');
    if (closeX) closeX.addEventListener('click', () => closeOverlay());
    if (closeBtn) closeBtn.addEventListener('click', () => closeOverlay());

    if (window.location.pathname !== slug) {
      pushedState = true;
      history.pushState({ serviceSlug: slug }, '', slug);
    }
  };

  document.addEventListener('click', (e) => {
    const link = e.target && e.target.closest ? e.target.closest('a[href^="/services/"]') : null;
    if (!link) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = link.getAttribute('href').replace(/\/+$/, '');
    const data = serviceBriefs[href];
    if (!data) return;
    e.preventDefault();
    openOverlay(href, data);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeOverlay();
  });

  window.addEventListener('popstate', () => {
    const cur = window.location.pathname.replace(/\/+$/, '');
    if (cur === '/services') {
      closeOverlay(true);
    } else if (serviceBriefs[cur]) {
      openOverlay(cur, serviceBriefs[cur]);
    }
  });
}

/* ==========================================================================
   12. Hero Liquid Aurora & Celestial Starlight Constellation System
   Imported from Jyotsna Digital Marketing 2 Home Page
   ========================================================================== */
class HeroLiquidAuroraSystem {
  constructor(canvasId = 'hero-aurora-canvas') {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d', { alpha: true });
    this.heroSection = document.getElementById('home') || document.getElementById('hero-section') || this.canvas.parentElement;
    
    // The aurora canvas and blueprint matrix are a fixed viewport background across all pages
    this.isFixed = true;

    this.mouse = { x: -2000, y: -2000, active: false };
    this.isRunning = false;
    this.dpr = 1;
    this.time = 0;
    this.lastFrameAt = 0;
    this.ripples = [];
    this.boundRender = this.render.bind(this);

    this.palette = [
      { r: 37, g: 99, b: 235 },    // Royal Blue (#2563EB)
      { r: 56, g: 189, b: 248 },   // Sky Blue (#38BDF8)
      { r: 245, g: 158, b: 11 },   // Solar Amber (#F59E0B)
      { r: 99, g: 102, b: 241 },   // Indigo (#6366F1)
      { r: 251, g: 191, b: 36 },   // Sunshine Yellow (#FBBF24)
      { r: 14, g: 165, b: 233 },   // Cyan Aqua (#0EA5E9)
      { r: 30, g: 64, b: 175 }     // Navy Blue (#1E40AF)
    ];

    this.initBlobs();
    this.initStars();
    this.init();
  }

  initBlobs() {
    const blobConfigs = [
      { u: 0.18, v: 0.35, rRatio: 0.28, color: this.palette[0], speed: 0.00065, phase: 0.0, ampX: 45, ampY: 30 },
      { u: 0.82, v: 0.38, rRatio: 0.26, color: this.palette[1], speed: 0.00055, phase: 1.8, ampX: 40, ampY: 35 },
      { u: 0.50, v: 0.22, rRatio: 0.24, color: this.palette[2], speed: 0.00075, phase: 3.2, ampX: 35, ampY: 25 },
      { u: 0.28, v: 0.72, rRatio: 0.30, color: this.palette[3], speed: 0.00050, phase: 4.5, ampX: 50, ampY: 35 },
      { u: 0.72, v: 0.70, rRatio: 0.27, color: this.palette[4], speed: 0.00060, phase: 2.1, ampX: 45, ampY: 40 },
      { u: 0.50, v: 0.62, rRatio: 0.32, color: this.palette[5], speed: 0.00045, phase: 5.6, ampX: 35, ampY: 30 },
      { u: 0.38, v: 0.44, rRatio: 0.22, color: this.palette[6], speed: 0.00080, phase: 0.9, ampX: 30, ampY: 25 },
      { u: 0.64, v: 0.46, rRatio: 0.23, color: this.palette[0], speed: 0.00070, phase: 2.7, ampX: 38, ampY: 28 }
    ];

    this.blobs = blobConfigs.map((cfg, idx) => ({
      ...cfg,
      id: idx,
      currentX: 0,
      currentY: 0,
      dispX: 0,
      dispY: 0,
      targetDispX: 0,
      targetDispY: 0,
      baseAlpha: 0.42,
      currentAlpha: 0.42,
      targetAlpha: 0.42,
      scale: 1,
      targetScale: 1,
      causticGlow: 0,
      targetCausticGlow: 0,
      pulsePhase: Math.random() * Math.PI * 2
    }));
  }

  initStars() {
    this.stars = [];
    const count = 68;

    for (let i = 0; i < count; i++) {
      const isSuper = i < 8;
      const isMedium = !isSuper && i < 28;
      const radius = isSuper
        ? (2.8 + Math.random() * 1.0)
        : (isMedium ? (1.7 + Math.random() * 0.7) : (0.9 + Math.random() * 0.5));

      const color = isSuper
        ? this.palette[i % this.palette.length]
        : (isMedium ? this.palette[Math.floor(Math.random() * this.palette.length)] : this.palette[6]);

      this.stars.push({
        u: 0.03 + Math.random() * 0.94,
        v: 0.05 + Math.random() * 0.90,
        baseX: 0,
        baseY: 0,
        x: 0,
        y: 0,
        radius,
        color,
        baseAlpha: isSuper ? 0.58 : (isMedium ? 0.36 : 0.22),
        currentAlpha: 0.25,
        targetAlpha: 0.25,
        glow: 0,
        targetGlow: 0,
        dispX: 0,
        dispY: 0,
        targetDispX: 0,
        targetDispY: 0,
        twinkleSpeed: 0.015 + Math.random() * 0.025,
        twinklePhase: Math.random() * Math.PI * 2,
        hasCrossFlare: isSuper
      });
    }
  }

  resize() {
    if (this.isFixed) {
      this.width = window.innerWidth || document.documentElement.clientWidth || 1400;
      this.height = window.innerHeight || document.documentElement.clientHeight || 900;
    } else {
      const section = this.heroSection || document.getElementById('home') || document.getElementById('hero-section');
      const sRect = section ? section.getBoundingClientRect() : null;
      this.width = (sRect && sRect.width > 0) ? sRect.width : (window.innerWidth || 1200);
      this.height = (sRect && sRect.height > 0) ? sRect.height : (section ? section.offsetHeight : 0) || (window.innerHeight || 850);
    }

    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.canvas.style.width = this.width + 'px';
    this.canvas.style.height = this.height + 'px';

    const minDim = Math.min(this.width, this.height);
    for (let b of this.blobs) {
      b.baseRadius = Math.max(160, minDim * b.rRatio);
      b.currentRadius = b.baseRadius;
    }

    for (let s of this.stars) {
      s.baseX = s.u * this.width;
      s.baseY = s.v * this.height;
    }
  }

  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize(), { passive: true });
    window.addEventListener('load', () => this.resize(), { passive: true });

    const updateMouse = (clientX, clientY) => {
      if (this.isFixed) {
        this.mouse.x = clientX;
        this.mouse.y = clientY;
        this.mouse.active = (
          clientX >= 0 && clientX <= this.width &&
          clientY >= 0 && clientY <= this.height
        );
      } else {
        const rect = this.canvas.getBoundingClientRect();
        this.mouse.x = clientX - rect.left;
        this.mouse.y = clientY - rect.top;
        this.mouse.active = (
          this.mouse.x >= -60 && this.mouse.x <= (this.width || rect.width) + 60 &&
          this.mouse.y >= -60 && this.mouse.y <= (this.height || rect.height) + 60
        );
      }

      if (!this.isRunning) {
        this.isRunning = true;
        requestAnimationFrame(this.boundRender);
      }
    };

    const triggerRipple = (clientX, clientY) => {
      let rx = clientX;
      let ry = clientY;
      if (!this.isFixed) {
        const rect = this.canvas.getBoundingClientRect();
        rx -= rect.left;
        ry -= rect.top;
      }
      this.ripples.push({
        x: rx,
        y: ry,
        radius: 12,
        maxRadius: Math.min(260, Math.max(120, this.width * 0.22)),
        speed: 4.2,
        alpha: 0.55,
        width: 2.2,
        color: { r: 56, g: 189, b: 248 }
      });
      this.ripples.push({
        x: rx,
        y: ry,
        radius: 4,
        maxRadius: Math.min(170, Math.max(80, this.width * 0.14)),
        speed: 3.0,
        alpha: 0.45,
        width: 1.5,
        color: { r: 37, g: 99, b: 235 }
      });
      if (this.ripples.length > 12) this.ripples.shift();
    };

    window.addEventListener('mousemove', (e) => updateMouse(e.clientX, e.clientY), { passive: true });
    
    window.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length > 0) {
        updateMouse(e.touches[0].clientX, e.touches[0].clientY);
        triggerRipple(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length > 0) {
        updateMouse(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });

    window.addEventListener('touchend', () => {
      setTimeout(() => {
        this.mouse.active = false;
      }, 700);
    }, { passive: true });

    window.addEventListener('touchcancel', () => {
      this.mouse.active = false;
    }, { passive: true });

    window.addEventListener('mouseleave', () => {
      this.mouse.active = false;
      this.mouse.x = -2000;
      this.mouse.y = -2000;
    });

    window.addEventListener('scroll', () => {
      if (!this.isRunning && !document.hidden) {
        if (this.isFixed || window.scrollY <= (this.height || 900) + 150) {
          this.isRunning = true;
          requestAnimationFrame(this.boundRender);
        }
      }
    }, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.isRunning = false;
      } else if (!this.isRunning) {
        this.isRunning = true;
        requestAnimationFrame(this.boundRender);
      }
    });

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.isRunning = true;
      requestAnimationFrame(this.boundRender);
    }
  }

  render(now = 0) {
    if (!this.isRunning || document.hidden) {
      this.isRunning = false;
      return;
    }
    const minInterval = this.width < 768 ? 50 : 0; // ~20fps on mobile to preserve main-thread headroom
    if (minInterval && this.lastFrameAt && (now - this.lastFrameAt < minInterval)) {
      requestAnimationFrame(this.boundRender);
      return;
    }
    this.lastFrameAt = now;
    this.time += 0.016;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, this.width, this.height);

    for (let b of this.blobs) {
      const driftX = Math.cos(this.time * b.speed * 60 + b.phase) * b.ampX;
      const driftY = Math.sin(this.time * b.speed * 50 + b.phase * 1.3) * b.ampY;
      const anchorX = this.width * b.u + driftX;
      const anchorY = this.height * b.v + driftY;

      if (this.mouse.active) {
        const dx = (anchorX + b.dispX) - this.mouse.x;
        const dy = (anchorY + b.dispY) - this.mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const disperseRadius = b.baseRadius * 1.25;

        if (dist < disperseRadius && dist > 1) {
          const proximity = 1 - (dist / disperseRadius);
          const pushForce = Math.pow(proximity, 1.3) * 90;
          const angle = Math.atan2(dy, dx);

          b.targetDispX = Math.cos(angle) * pushForce;
          b.targetDispY = Math.sin(angle) * pushForce;
          
          b.targetAlpha = Math.min(0.80, b.baseAlpha + proximity * 0.35);
          b.targetScale = 1.0 + proximity * 0.20;
          b.targetCausticGlow = proximity * 24;
        } else {
          b.targetDispX = 0;
          b.targetDispY = 0;
          b.targetAlpha = b.baseAlpha;
          b.targetScale = 1.0;
          b.targetCausticGlow = 0;
        }
      } else {
        b.targetDispX = 0;
        b.targetDispY = 0;
        b.targetAlpha = b.baseAlpha;
        b.targetScale = 1.0;
        b.targetCausticGlow = 0;
      }

      b.dispX += (b.targetDispX - b.dispX) * 0.085;
      b.dispY += (b.targetDispY - b.dispY) * 0.085;
      b.currentAlpha += (b.targetAlpha - b.currentAlpha) * 0.10;
      b.scale += (b.targetScale - b.scale) * 0.09;
      b.causticGlow += (b.targetCausticGlow - b.causticGlow) * 0.12;

      b.pulsePhase += 0.015;
      const breath = 1 + Math.sin(b.pulsePhase) * 0.04;

      b.currentX = anchorX + b.dispX;
      b.currentY = anchorY + b.dispY;
      b.currentRadius = b.baseRadius * b.scale * breath;
    }

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    // Soft cursor glow spotlight on light canvas
    if (this.mouse.active) {
      const spotGrad = ctx.createRadialGradient(
        this.mouse.x, this.mouse.y, 0,
        this.mouse.x, this.mouse.y, 260
      );
      spotGrad.addColorStop(0, 'rgba(37, 99, 235, 0.09)');
      spotGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.04)');
      spotGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = spotGrad;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // 1. Morphing Liquid Aurora Gradient Blobs
    for (let b of this.blobs) {
      const { currentX, currentY, currentRadius, color, currentAlpha, causticGlow } = b;
      
      const radGrad = ctx.createRadialGradient(
        currentX, currentY, currentRadius * 0.05,
        currentX, currentY, currentRadius
      );

      radGrad.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, ${currentAlpha * 0.24})`);
      radGrad.addColorStop(0.35, `rgba(${color.r}, ${color.g}, ${color.b}, ${currentAlpha * 0.13})`);
      radGrad.addColorStop(0.70, `rgba(${color.r}, ${color.g}, ${color.b}, ${currentAlpha * 0.04})`);
      radGrad.addColorStop(1, `rgba(${color.r}, ${color.g}, ${color.b}, 0)`);

      ctx.fillStyle = radGrad;
      ctx.beginPath();
      ctx.arc(currentX, currentY, currentRadius, 0, Math.PI * 2);
      ctx.fill();

      if (causticGlow > 3) {
        ctx.save();
        const coreGrad = ctx.createRadialGradient(
          currentX, currentY, 0,
          currentX, currentY, currentRadius * 0.35
        );
        coreGrad.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, ${causticGlow / 24 * 0.28})`);
        coreGrad.addColorStop(0.5, `rgba(${color.r}, ${color.g}, ${color.b}, ${causticGlow / 24 * 0.10})`);
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(currentX, currentY, currentRadius * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 2. Interactive Marketing Growth Waves (Fluid Harmonic Telemetry Splines)
    const waveCount = 2;
    for (let w = 0; w < waveCount; w++) {
      ctx.beginPath();
      const baseY = this.height * (0.42 + w * 0.24);
      const waveColor = w === 0 ? 'rgba(37, 99, 235, 0.16)' : 'rgba(56, 189, 248, 0.14)';
      ctx.strokeStyle = waveColor;
      ctx.lineWidth = 1.5;

      const segments = 40;
      const step = this.width / segments;
      for (let i = 0; i <= segments; i++) {
        const x = i * step;
        const freq = 0.0035 + w * 0.0015;
        let y = baseY + Math.sin(x * freq + this.time * (0.8 + w * 0.4)) * (24 + w * 12);
        
        // Gentle cursor ripple on waves
        if (this.mouse.active) {
          const dx = x - this.mouse.x;
          const dy = y - this.mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 180 && dist > 1) {
            const push = (1 - dist / 180) * 35;
            y += Math.sin(dist * 0.05 - this.time * 2) * push;
          }
        }

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 3. Constellation Telemetry Connections between nearby nodes (desktop/tablet)
    if (this.width >= 768) {
      for (let i = 0; i < this.stars.length; i++) {
        for (let j = i + 1; j < this.stars.length; j++) {
          const s1 = this.stars[i];
          const s2 = this.stars[j];
          const dx = s1.x - s2.x;
          const dy = s1.y - s2.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 95) {
            const lineAlpha = (1 - dist / 95) * 0.14 * (s1.currentAlpha + s2.currentAlpha);
            ctx.beginPath();
            ctx.strokeStyle = `rgba(37, 99, 235, ${lineAlpha})`;
            ctx.lineWidth = 0.8;
            ctx.moveTo(s1.x, s1.y);
            ctx.lineTo(s2.x, s2.y);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();

    // ==========================================================================
    // 4. CELESTIAL STARLIGHT CONSTELLATION NODES
    // ==========================================================================
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    for (let s of this.stars) {
      s.twinklePhase += s.twinkleSpeed;
      const twinkle = 0.82 + 0.18 * Math.sin(s.twinklePhase);

      if (this.mouse.active) {
        const dx = (s.baseX + s.dispX) - this.mouse.x;
        const dy = (s.baseY + s.dispY) - this.mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const proxRange = 130;

        if (dist < proxRange && dist > 1) {
          const prox = 1 - (dist / proxRange);
          s.targetAlpha = Math.min(1.0, s.baseAlpha + prox * 0.65);
          s.targetGlow = 4 + prox * 20;

          const push = Math.pow(prox, 1.2) * 20;
          const a = Math.atan2(dy, dx);
          s.targetDispX = Math.cos(a) * push;
          s.targetDispY = Math.sin(a) * push;
        } else {
          s.targetAlpha = s.baseAlpha;
          s.targetGlow = 0;
          s.targetDispX = 0;
          s.targetDispY = 0;
        }
      } else {
        s.targetAlpha = s.baseAlpha;
        s.targetGlow = 0;
        s.targetDispX = 0;
        s.targetDispY = 0;
      }

      s.currentAlpha += (s.targetAlpha - s.currentAlpha) * 0.14;
      s.glow += (s.targetGlow - s.glow) * 0.14;
      s.dispX += (s.targetDispX - s.dispX) * 0.12;
      s.dispY += (s.targetDispY - s.dispY) * 0.12;

      s.x = s.baseX + s.dispX;
      s.y = s.baseY + s.dispY;

      const { x, y, radius, color } = s;
      const alpha = s.currentAlpha * twinkle;

      if (s.glow > 2) {
        const aura = ctx.createRadialGradient(x, y, 0, x, y, radius + s.glow * 0.85);
        aura.addColorStop(0, `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha * 0.45})`);
        aura.addColorStop(0.45, `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha * 0.15})`);
        aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(x, y, radius + s.glow * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${Math.min(0.9, alpha * 0.85)})`;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();

      if (s.hasCrossFlare && s.glow > 6) {
        const flare = radius * 2.0 + s.glow * 0.5;
        ctx.strokeStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha * 0.70})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(x - flare, y);
        ctx.lineTo(x + flare, y);
        ctx.moveTo(x, y - flare);
        ctx.lineTo(x, y + flare);
        ctx.stroke();
      }
    }

    ctx.restore();

    // 5. Dynamic Touch Screen Holographic Ripples
    if (this.ripples && this.ripples.length > 0) {
      ctx.save();
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const rip = this.ripples[i];
        rip.radius += rip.speed;
        rip.alpha *= 0.94;

        ctx.beginPath();
        ctx.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rip.color.r}, ${rip.color.g}, ${rip.color.b}, ${rip.alpha})`;
        ctx.lineWidth = rip.width;
        ctx.stroke();

        if (rip.alpha < 0.01 || rip.radius >= rip.maxRadius) {
          this.ripples.splice(i, 1);
        }
      }
      ctx.restore();
    }

    requestAnimationFrame(this.boundRender);
  }
}

function initHeroAurora() {
  try {
    const canvas = document.getElementById('hero-aurora-canvas');
    if (canvas) {
      window.heroAurora = new HeroLiquidAuroraSystem('hero-aurora-canvas');
    }
  } catch (err) {
    console.warn('Hero aurora initialization notice:', err);
  }
}

/* ==========================================================================
   14. Interactive Gallery Load More Handlers (About Us & Home Page)
   ========================================================================== */
function initGalleryLoadMore() {
  // About Page Gallery (Starts with 2 rows, loads additional row)
  const aboutBtn = document.getElementById('about-gallery-load-more');
  if (aboutBtn) {
    aboutBtn.addEventListener('click', () => {
      const hiddenItems = document.querySelectorAll('.about-gallery-hidden');
      hiddenItems.forEach((item, index) => {
        setTimeout(() => {
          item.classList.remove('hidden');
          item.classList.add('gallery-revealed');
        }, index * 90);
      });
      aboutBtn.innerHTML = 'All 9 Highlights Displayed ✓';
      aboutBtn.classList.add('opacity-75', 'cursor-default');
      aboutBtn.disabled = true;
    });
  }

  // Home Page Gallery (Starts with 1 row, loads additional row)
  const homeBtn = document.getElementById('home-gallery-load-more');
  if (homeBtn) {
    homeBtn.addEventListener('click', () => {
      const hiddenItems = document.querySelectorAll('.home-gallery-hidden');
      hiddenItems.forEach((item, index) => {
        setTimeout(() => {
          item.classList.remove('hidden');
          item.classList.add('gallery-revealed');
        }, index * 90);
      });
      homeBtn.innerHTML = 'All 8 Highlights Displayed ✓';
      homeBtn.classList.add('opacity-75', 'cursor-default');
      homeBtn.disabled = true;
    });
  }
}

/* ==========================================================================
   15. Dynamic Scroll Effects: Progress Bar, Section Boundary Glow,
       Staggered Card Reveals & Parallax Ambient Orbs
   ========================================================================== */
function initScrollEffects() {
  const framedSections = document.querySelectorAll('section.section-framed');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const orbs = document.querySelectorAll('.section-orb');

  let progressBar = document.getElementById('scroll-progress-bar');
  const ensureProgressBar = () => {
    if (!progressBar) {
      progressBar = document.createElement('div');
      progressBar.id = 'scroll-progress-bar';
      document.body.appendChild(progressBar);
    }
    return progressBar;
  };

  if (!prefersReducedMotion && 'IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('section-in-view');
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

    framedSections.forEach(sec => sectionObserver.observe(sec));
  } else {
    framedSections.forEach(sec => sec.classList.add('section-in-view'));
  }

  // Scroll-Linked Progress Bar & Parallax Section Orbs (batched reads -> writes)
  let ticking = false;

  const updateScrollVisuals = () => {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const vh = window.innerHeight || 800;
    const docHeight = document.documentElement.scrollHeight - vh;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;

    const orbUpdates = [];
    if (!prefersReducedMotion && orbs.length && (window.innerWidth || 0) > 768) {
      orbs.forEach(orb => {
        const parent = orb.parentElement;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        if (rect.bottom >= -150 && rect.top <= vh + 150) {
          const centerProgress = ((rect.top + rect.height * 0.5) - vh * 0.5) / vh;
          const speed = parseFloat(orb.dataset.parallaxSpeed || '42');
          orbUpdates.push({ orb, offset: `${(centerProgress * speed).toFixed(1)}px` });
        }
      });
    }

    const bar = ensureProgressBar();
    bar.style.width = `${pct.toFixed(2)}%`;
    orbUpdates.forEach(({ orb, offset }) => {
      orb.style.setProperty('--orb-offset', offset);
    });
    ticking = false;
  };

  if ((window.scrollY || 0) > 0) {
    requestAnimationFrame(updateScrollVisuals);
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(updateScrollVisuals);
      ticking = true;
    }
  }, { passive: true });
}

/* ==========================================================================
   16. Hero 3D Polyhedra Canvas, Scattered Interactive 3D Elements & Text Tilt
   ========================================================================== */
function initHero3DScene() {
  const hero = document.getElementById('home') || document.querySelector('section[data-purpose="hero-presentation"]');
  const canvas = document.getElementById('hero-3d-stage-canvas');
  const headline3D = document.getElementById('hero-headline-3d');
  const scatterEls = document.querySelectorAll('.hero-scatter-el');

  if (!hero) return;
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let targetMouseX = 0;
  let targetMouseY = 0;
  let currentMouseX = 0;
  let currentMouseY = 0;

  if (!prefersReduced) {
    hero.addEventListener('mousemove', (e) => {
      const rect = hero.getBoundingClientRect();
      targetMouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1 to 1
      targetMouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1 to 1
    }, { passive: true });

    hero.addEventListener('mouseleave', () => {
      targetMouseX = 0;
      targetMouseY = 0;
    }, { passive: true });

    // Local 3D hover tilt inside each individual scattered element
    scatterEls.forEach(el => {
      const card = el.querySelector('.hero-scatter-card');
      if (!card) return;

      el.addEventListener('mousemove', (e) => {
        const rect = el.getBoundingClientRect();
        const lx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ly = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        card.style.setProperty('--card-rx', `${(-ly * 14).toFixed(1)}deg`);
        card.style.setProperty('--card-ry', `${(lx * 14).toFixed(1)}deg`);
      }, { passive: true });

      el.addEventListener('mouseleave', () => {
        card.style.removeProperty('--card-rx');
        card.style.removeProperty('--card-ry');
      }, { passive: true });
    });
  }

  if (prefersReduced) return;

  // Full-Viewport 3D Wireframe Polyhedra & Floating Particles
  let ctx = null, width = 0, height = 0;
  if (canvas && canvas.getContext) {
    ctx = canvas.getContext('2d');
    const resizeBg = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = hero.clientWidth || window.innerWidth;
      height = hero.clientHeight || window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeBg();
    window.addEventListener('resize', resizeBg);
  }

  const octaVerts = [
    [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, 1, 0]
  ];
  const octaEdges = [
    [0,1],[0,2],[0,3],[0,4],
    [5,1],[5,2],[5,3],[5,4],
    [1,2],[2,3],[3,4],[4,1]
  ];
  const shapes = [
    { xPct: 0.08, yPct: 0.25, z: 240, size: 32, rx: 0.3, ry: 0.5, vrx: 0.004, vry: 0.007, floatPhase: 0.0, color: 'rgba(62, 85, 177, 0.16)', nodeColor: 'rgba(62, 85, 177, 0.4)' },
    { xPct: 0.22, yPct: 0.80, z: 270, size: 28, rx: 0.7, ry: 1.2, vrx: -0.005, vry: 0.006, floatPhase: 2.0, color: 'rgba(99, 102, 241, 0.16)', nodeColor: 'rgba(99, 102, 241, 0.42)' },
    { xPct: 0.78, yPct: 0.22, z: 250, size: 30, rx: 1.1, ry: 0.2, vrx: 0.006, vry: -0.005, floatPhase: 1.2, color: 'rgba(56, 189, 248, 0.18)', nodeColor: 'rgba(56, 189, 248, 0.45)' },
    { xPct: 0.90, yPct: 0.76, z: 280, size: 26, rx: 0.9, ry: 0.6, vrx: 0.005, vry: -0.006, floatPhase: 3.4, color: 'rgba(245, 158, 11, 0.16)', nodeColor: 'rgba(245, 158, 11, 0.45)' }
  ];

  const particles = Array.from({ length: 28 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    z: 0.3 + Math.random() * 0.7,
    vy: -(0.00016 + Math.random() * 0.00028),
    r: 1.4 + Math.random() * 2.0,
    color: i % 4 === 0 ? 'rgba(245, 158, 11, 0.38)' : i % 2 === 0 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(62, 85, 177, 0.30)'
  }));

  const projectVertex = (vx, vy, vz, rx, ry, cx, cy, size) => {
    const cosY = Math.cos(ry), sinY = Math.sin(ry);
    const x1 = vx * cosY - vz * sinY;
    const z1 = vx * sinY + vz * cosY;
    const cosX = Math.cos(rx), sinX = Math.sin(rx);
    const y2 = vy * cosX - z1 * sinX;
    const z2 = vy * sinX + z1 * cosX;
    const fov = 340;
    const scale = fov / (fov + z2 * size * 0.65);
    return [cx + x1 * size * scale, cy + y2 * size * scale];
  };

  let t = 0;
  let rafId = null;
  let lastFrameAt = 0;

  const renderFrame = (now = 0) => {
    const minInterval = width < 768 ? 50 : 0;
    if (minInterval && lastFrameAt && (now - lastFrameAt < minInterval)) {
      rafId = requestAnimationFrame(renderFrame);
      return;
    }
    lastFrameAt = now;
    t += 0.016;
    currentMouseX += (targetMouseX - currentMouseX) * 0.075;
    currentMouseY += (targetMouseY - currentMouseY) * 0.075;

    // Subtle 3D perspective cursor tilt on centered headline (desktop only)
    if (headline3D && width >= 1024) {
      headline3D.style.transform = `perspective(900px) rotateX(${(-currentMouseY * 3.5).toFixed(2)}deg) rotateY(${(currentMouseX * 4.5).toFixed(2)}deg)`;
    }

    // Parallax 3D depth movement across scattered elements (hidden below lg)
    if (width >= 1024) {
      scatterEls.forEach(el => {
        const depth = parseFloat(el.dataset.depth || '24');
        const tx = currentMouseX * depth;
        const ty = currentMouseY * (depth * 0.75);
        const rx = -currentMouseY * 6;
        const ry = currentMouseX * 7;
        el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
      });
    }

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      particles.forEach(p => {
        p.y += p.vy;
        if (p.y < -0.05) p.y = 1.05;
        const px = p.x * width + currentMouseX * 22 * p.z;
        const py = p.y * height + currentMouseY * 16 * p.z;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      });

      shapes.forEach(s => {
        s.rx += s.vrx;
        s.ry += s.vry;
        const driftY = Math.sin(t * 1.1 + s.floatPhase) * 12;
        const cx = s.xPct * width + currentMouseX * (420 / s.z) * 14;
        const cy = s.yPct * height + driftY + currentMouseY * (420 / s.z) * 10;

        const projected = octaVerts.map(([vx, vy, vz]) =>
          projectVertex(vx, vy, vz, s.rx, s.ry, cx, cy, s.size)
        );

        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        octaEdges.forEach(([a, b]) => {
          ctx.moveTo(projected[a][0], projected[a][1]);
          ctx.lineTo(projected[b][0], projected[b][1]);
        });
        ctx.stroke();

        ctx.fillStyle = s.nodeColor;
        projected.forEach(([px, py]) => {
          ctx.beginPath();
          ctx.arc(px, py, 2.0, 0, Math.PI * 2);
          ctx.fill();
        });
      });
    }

    rafId = requestAnimationFrame(renderFrame);
  };

  if ('IntersectionObserver' in window) {
    const heroVisObs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting && !rafId) {
          rafId = requestAnimationFrame(renderFrame);
        } else if (!entry.isIntersecting && rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      });
    }, { threshold: 0.02 });
    heroVisObs.observe(hero);
  } else {
    rafId = requestAnimationFrame(renderFrame);
  }
}

/* ==========================================================================
   17. WebMCP Tool Registration (Chrome AI Agentic Browsing)
   ========================================================================== */
function initWebMCPTools() {
  const mc = (typeof navigator !== 'undefined' && navigator.modelContext)
    || (typeof document !== 'undefined' && document.modelContext);
  if (!mc || typeof mc.registerTool !== 'function') return;

  const tools = [
    {
      name: 'list_services',
      description: 'List active email marketing, SMTP infrastructure, web development, PHP/database, and hosting services offered by Jyotsnatech.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Optional keyword to filter services (e.g., smtp, email, php, domain, hosting).'
          }
        },
        additionalProperties: false
      },
      execute: async (input) => {
        const res = await fetch('/api/services');
        const data = await res.json();
        let items = (data && data.services) || [];
        const q = input && input.query ? String(input.query).trim().toLowerCase() : '';
        if (q) {
          items = items.filter((s) =>
            String(s.title || '').toLowerCase().includes(q)
            || String(s.description || '').toLowerCase().includes(q)
          );
        }
        return { content: [{ type: 'text', text: JSON.stringify(items) }] };
      }
    },
    {
      name: 'list_blog_articles',
      description: 'List published technical guides and articles on email deliverability, SPF/DKIM/DMARC, SMTP clusters, and digital growth.',
      inputSchema: {
        type: 'object',
        properties: {
          tag: {
            type: 'string',
            description: 'Optional article category or tag filter.'
          },
          limit: {
            type: 'integer',
            minimum: 1,
            maximum: 50,
            description: 'Maximum number of articles to return.'
          }
        },
        additionalProperties: false
      },
      execute: async (input) => {
        const res = await fetch('/api/blog');
        const data = await res.json();
        let posts = (data && data.posts) || [];
        const tag = input && input.tag ? String(input.tag).trim().toLowerCase() : '';
        if (tag) {
          posts = posts.filter((p) => String(p.tag || '').toLowerCase().includes(tag));
        }
        const limit = input && Number.isInteger(input.limit) ? Math.max(1, Math.min(50, input.limit)) : 20;
        return { content: [{ type: 'text', text: JSON.stringify(posts.slice(0, limit)) }] };
      }
    },
    {
      name: 'list_open_positions',
      description: 'List current open career roles and hiring opportunities at Jyotsnatech.',
      inputSchema: {
        type: 'object',
        properties: {
          department: {
            type: 'string',
            description: 'Optional department name filter.'
          }
        },
        additionalProperties: false
      },
      execute: async (input) => {
        const res = await fetch('/api/careers/jobs');
        const data = await res.json();
        let jobs = (data && data.jobs) || [];
        const dept = input && input.department ? String(input.department).trim().toLowerCase() : '';
        if (dept) {
          jobs = jobs.filter((j) => String(j.department || '').toLowerCase().includes(dept));
        }
        return { content: [{ type: 'text', text: JSON.stringify(jobs) }] };
      }
    },
    {
      name: 'get_company_contact_info',
      description: 'Get public contact details, office locations, and visible social links for Jyotsnatech.',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      execute: async () => {
        const res = await fetch('/api/settings');
        const data = await res.json();
        const s = (data && data.settings) || {};
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              siteName: (s.general && s.general.siteName) || 'Jyotsnatech',
              contact: s.contact || {},
              locations: s.locations || [],
              socials: (s.socials || []).filter((item) => item && item.visible !== false)
            })
          }]
        };
      }
    }
  ];

  for (const tool of tools) {
    try {
      mc.registerTool(tool);
    } catch (_) {}
  }
}
