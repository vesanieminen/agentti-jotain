/* The standalone HTML keeps orientation controls but needs no network or worker. */
(() => {
  'use strict';
  const stage = document.querySelector('#stage');
  const portrait = matchMedia('(orientation: portrait)');
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mobile = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
  const isSite = !window.embedded && window.isSecureContext && 'serviceWorker' in navigator &&
    /^https?:$/.test(location.protocol);
  let installed = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches ||
    (matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement);
  let offer, status = isSite ? 'loading' : 'unavailable';
  const changed = () => window.dispatchEvent(new Event('vaista:app'));
  const rotated = () => stage.classList.contains('turned');
  const fullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const canExpand = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);

  if (isSite) {
    addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      offer = e;
      changed();
    });
    addEventListener('appinstalled', () => {
      offer = null;
      installed = true;
      changed();
    });
    addEventListener('load', async () => {
      try {
        const registration = await navigator.serviceWorker.register('./sw.js', {
          scope: './', updateViaCache: 'none'
        });
        if (!registration.active && registration.installing) {
          const worker = registration.installing;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'redundant' && !registration.active) {
              status = 'unavailable';
              changed();
            }
          });
        }
        await navigator.serviceWorker.ready;
        status = 'ready';
      } catch {
        status = 'unavailable';
      }
      changed();
    }, {once: true});
  }
  async function install() {
    if (!offer) return false;
    const pending = offer;
    offer = null;
    try {
      await pending.prompt();
      await pending.userChoice;
      return true;
    } catch { return false; }
    finally { changed(); }
  }

  // Request the native landscape surface on devices that support it. iPhone
  // browsers can refuse both APIs, so a user may also rotate the game itself.
  async function lock() {
    if (!mobile || !screen.orientation?.lock) return;
    try { await screen.orientation.lock('landscape'); } catch { /* OS preference */ }
  }
  async function expand() {
    const root = document.documentElement;
    if (!fullscreen() && canExpand()) {
      try {
        if (root.requestFullscreen) await root.requestFullscreen({navigationUI:'hide'});
        else await root.webkitRequestFullscreen();
      } catch { /* Keep playing in the browser viewport. */ }
    }
    await lock();
  }
  async function toggleFullscreen() {
    if (!fullscreen()) return expand();
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else await document.webkitExitFullscreen();
    } catch { /* Browser already left fullscreen. */ }
  }
  function landscape() {
    if (rotated()) {
      stage.classList.remove('turned');
      try { screen.orientation?.unlock?.(); } catch { /* Lock unavailable. */ }
    } else {
      // Respond synchronously to the tap even while a native rotation is pending.
      if (portrait.matches) stage.classList.add('turned');
      if (installed) lock();
      else expand();
    }
    changed();
  }
  function sync() {
    if (!portrait.matches) stage.classList.remove('turned');
    changed();
  }
  portrait.addEventListener('change', sync);
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  if (installed && mobile) {
    if (portrait.matches) stage.classList.add('turned');
    lock();
  }

  window.Platform = {
    ios, install, rotated, fullscreen, canExpand, toggleFullscreen, landscape,
    get status() { return status; },
    get installed() { return installed; },
    get installable() { return isSite && !installed; },
    get promptReady() { return !!offer; },
    get showRotate() { return mobile && portrait.matches; }
  };
})();
