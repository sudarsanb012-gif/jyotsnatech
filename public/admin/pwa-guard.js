(function () {
  // Register Service Worker strictly scoped to /admin/ (Admin Web App only)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/admin/sw.js', { scope: '/admin/' }).catch(() => {});
    });
  }

  let deferredInstallPrompt = null;
  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIOS = () => /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const syncInstallButtons = () => {
    const installed = isStandalone();
    document.querySelectorAll('.admin-install-trigger').forEach((btn) => {
      if (installed) {
        btn.style.display = 'none';
      } else if (deferredInstallPrompt || isIOS()) {
        btn.style.display = 'inline-flex';
      } else {
        // Show install option on mobile/tablet or desktop when supported
        btn.style.display = 'inline-flex';
      }
    });
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    syncInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    syncInstallButtons();
    if (typeof showToast === 'function') showToast('Admin Web App installed');
  });

  window.triggerAdminAppInstall = async function () {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      try {
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          deferredInstallPrompt = null;
          syncInstallButtons();
        }
      } catch (_) {}
      return;
    }

    const msg = isIOS()
      ? 'To install the Admin App on iPhone/iPad: tap Share (square with arrow) in Safari and select "Add to Home Screen".'
      : 'To install the Admin App: open your browser menu (⋮) and choose "Install app" or "Add to Home screen".';
    if (typeof showToast === 'function') {
      showToast(msg);
    } else {
      const hint = document.getElementById('adminInstallHintText');
      if (hint) {
        hint.textContent = msg;
        hint.style.display = 'block';
      }
    }
  };

  // Orientation & Mobile/Tablet Guidance Overlay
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
        <p id="adminRotateDesc" style="margin:0 0 16px; font-size:13.5px; color:#475569; line-height:1.55;">
          Please rotate your device to landscape mode for a comfortable Admin Panel layout.
        </p>
        <p id="adminInstallHintText" style="display:none; margin:0 0 14px; font-size:12px; color:#1E3A8A; background:#EFF6FF; border:1px solid #BFDBFE; border-radius:10px; padding:10px 12px; line-height:1.45;"></p>
        <div style="display:flex; flex-direction:column; gap:9px;">
          <button type="button" id="adminRotateInstallBtn" class="admin-install-trigger" onclick="window.triggerAdminAppInstall()" style="display:inline-flex; align-items:center; justify-content:center; gap:8px; width:100%; padding:11px 16px; border-radius:12px; border:none; background:linear-gradient(135deg,#3E55B1,#263E9A); color:#ffffff; font-size:13px; font-weight:700; cursor:pointer;">
            <span class="material-symbols-outlined" style="font-size:18px;">install_mobile</span>
            <span>Install Admin Web App</span>
          </button>
          <button type="button" id="adminRotateDismissBtn" style="width:100%; padding:10px 16px; border-radius:12px; border:1px solid #CBD5E1; background:#F8FAFC; color:#334155; font-size:12.5px; font-weight:600; cursor:pointer;">
            Continue Anyway
          </button>
        </div>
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

    // 1. Mobile phone (portrait OR mobile device using "Desktop site" mode)
    const isPhoneHardware = hasTouch && minPhysical <= 540;
    const isMobileDesktopSite = isPhoneHardware && w > minPhysical + 80;
    const isMobilePortrait = w < 600 && isPortrait;

    // 2. Tablet screen in portrait (600px - 1024px portrait, or tablet touch screen in portrait)
    const isTabletPortrait = !isPhoneHardware && isPortrait && (
      (w >= 600 && w <= 1024) || (hasTouch && minPhysical >= 541 && maxPhysical <= 1366)
    );

    const dismissed = sessionStorage.getItem('admin_rotate_dismissed') === '1';
    const overlay = ensureRotateOverlay();
    const titleEl = document.getElementById('adminRotateTitle');
    const descEl = document.getElementById('adminRotateDesc');
    const installBtn = document.getElementById('adminRotateInstallBtn');

    if (dismissed || (!isPortrait && !isMobileDesktopSite)) {
      overlay.style.display = 'none';
      return;
    }

    if (isMobileDesktopSite || isMobilePortrait) {
      titleEl.textContent = 'Rotate Screen & Use Admin Web App';
      descEl.textContent = isMobileDesktopSite
        ? 'You are viewing Desktop mode on a mobile phone. Please rotate your screen to landscape and install/open the Admin Web App for the best experience.'
        : 'For the clearest tables and editors on mobile, please rotate your phone to landscape or install the Admin Web App.';
      if (installBtn) installBtn.style.display = isStandalone() ? 'none' : 'inline-flex';
      overlay.style.display = 'flex';
    } else if (isTabletPortrait) {
      titleEl.textContent = 'Rotate Tablet for Best Experience';
      descEl.textContent = 'You are using a tablet-sized screen in portrait mode. Please rotate your tablet to landscape for a much smoother Admin Panel experience.';
      if (installBtn) installBtn.style.display = isStandalone() ? 'none' : 'inline-flex';
      overlay.style.display = 'flex';
    } else {
      overlay.style.display = 'none';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    syncInstallButtons();
    evaluateDeviceGuidance();
    window.addEventListener('resize', evaluateDeviceGuidance, { passive: true });
    window.addEventListener('orientationchange', () => {
      sessionStorage.removeItem('admin_rotate_dismissed');
      setTimeout(evaluateDeviceGuidance, 180);
    });
  });
})();
