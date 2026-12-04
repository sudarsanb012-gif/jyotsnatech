(function () {
  // Register Service Worker strictly scoped to /admin/ so the browser handles native PWA installability
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }).catch(() => {});
    });
  }

  let rotateModalEl = null;

  function ensureRotateOverlay() {
    if (rotateModalEl) return rotateModalEl;
    rotateModalEl = document.createElement('div');
    rotateModalEl.id = 'adminRotateGuardModal';
    rotateModalEl.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:10050',
      'background:rgba(15,23,42,0.72)', 'backdrop-filter:blur(8px)',
      '-webkit-backdrop-filter:blur(8px)', 'display:none',
      'align-items:center', 'justify-content:center', 'padding:18px'
    ].join(';');

    rotateModalEl.innerHTML = `
      <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:22px; max-width:410px; width:100%; padding:26px 22px; text-align:center; box-shadow:0 24px 56px rgba(15,23,42,0.28); font-family:inherit;">
        <div style="width:56px; height:56px; border-radius:16px; background:#EEF2FF; border:1px solid #C7D2FE; color:#3E55B1; display:flex; align-items:center; justify-content:center; margin:0 auto 14px;">
          <span class="material-symbols-outlined" style="font-size:30px;">screen_rotation</span>
        </div>
        <h3 id="adminRotateTitle" style="margin:0 0 8px; font-size:18px; font-weight:800; color:#0F172A;">Rotate Screen for Better Experience</h3>
        <p id="adminRotateDesc" style="margin:0 0 18px; font-size:13.5px; color:#475569; line-height:1.55;">
          Please rotate your device to landscape mode for a comfortable Admin Panel layout.
        </p>
        <button type="button" id="adminRotateDismissBtn" style="width:100%; padding:10px 16px; border-radius:12px; border:1px solid #CBD5E1; background:#F8FAFC; color:#334155; font-size:12.5px; font-weight:600; cursor:pointer;">
          Continue Anyway
        </button>
      </div>
    `;
    document.body.appendChild(rotateModalEl);
    document.getElementById('adminRotateDismissBtn').addEventListener('click', () => {
      sessionStorage.setItem('admin_rotate_dismissed', '1');
      rotateModalEl.style.display = 'none';
    });
    return rotateModalEl;
  }

  function evaluateDeviceGuidance() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isPortrait = h > w;
    const minPhysical = Math.min(window.screen.width || w, window.screen.height || h);
    const maxPhysical = Math.max(window.screen.width || w, window.screen.height || h);
    const hasTouch = (navigator.maxTouchPoints || 0) > 0 || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    const isPhoneHardware = hasTouch && minPhysical <= 540;
    const isMobileDesktopSite = isPhoneHardware && w > minPhysical + 80;
    const isMobilePortrait = w < 600 && isPortrait;
    const isTabletPortrait = !isPhoneHardware && isPortrait && (
      (w >= 600 && w <= 1024) || (hasTouch && minPhysical >= 541 && maxPhysical <= 1366)
    );

    const dismissed = sessionStorage.getItem('admin_rotate_dismissed') === '1';
    const overlay = ensureRotateOverlay();
    const titleEl = document.getElementById('adminRotateTitle');
    const descEl = document.getElementById('adminRotateDesc');

    if (dismissed || (!isPortrait && !isMobileDesktopSite)) {
      overlay.style.display = 'none';
      return;
    }

    if (isMobileDesktopSite || isMobilePortrait) {
      titleEl.textContent = 'Rotate Screen & Use Admin Web App';
      descEl.textContent = isMobileDesktopSite
        ? 'You are viewing Desktop mode on a mobile phone. Please rotate your screen to landscape and use the Admin Web App for the best experience.'
        : 'For the clearest tables and editors on mobile, please rotate your phone to landscape mode or use the Admin Web App.';
      overlay.style.display = 'flex';
    } else if (isTabletPortrait) {
      titleEl.textContent = 'Rotate Tablet for Best Experience';
      descEl.textContent = 'You are using a tablet-sized screen in portrait mode. Please rotate your tablet to landscape for a much smoother Admin Panel experience.';
      overlay.style.display = 'flex';
    } else {
      overlay.style.display = 'none';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    evaluateDeviceGuidance();
    window.addEventListener('resize', evaluateDeviceGuidance, { passive: true });
    window.addEventListener('orientationchange', () => {
      sessionStorage.removeItem('admin_rotate_dismissed');
      setTimeout(evaluateDeviceGuidance, 180);
    });
  });
})();
