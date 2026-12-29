function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.navigator.standalone === true
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function setupPwaInstall({
  installBtn,
  alertEl,
  hintTextEl,
  installConfirmBtn,
  installLaterBtn,
}) {
  let deferredPrompt = window.__pwaPrompt || null;

  function hideInstall() {
    if (installBtn) installBtn.hidden = true;
    hideAlert();
  }

  function showInstall() {
    if (isStandalone()) {
      hideInstall();
      return;
    }
    if (installBtn) installBtn.hidden = false;
  }

  function hideAlert() {
    if (alertEl) alertEl.hidden = true;
  }

  function showAlert() {
    if (isStandalone()) {
      hideInstall();
      return;
    }
    if (hintTextEl) {
      hintTextEl.textContent = "Install Pickle Court for full-screen play on this device.";
    }
    if (alertEl) alertEl.hidden = false;
    showInstall();
  }

  async function promptInstall() {
    if (isStandalone()) {
      hideInstall();
      return;
    }
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      window.__pwaPrompt = null;
      if (choice && choice.outcome === "accepted") hideInstall();
      else hideAlert();
      return;
    }
    if (hintTextEl) {
      hintTextEl.textContent = isIos()
        ? "On iPhone or iPad, tap Share, then Add to Home Screen."
        : "Use the install icon in the browser address bar, or the browser menu Install app.";
    }
    if (alertEl) alertEl.hidden = false;
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    window.__pwaPrompt = event;
    showInstall();
  });

  window.addEventListener("pwa-ready", () => {
    deferredPrompt = window.__pwaPrompt || deferredPrompt;
    showInstall();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    window.__pwaPrompt = null;
    hideInstall();
  });

  if (installBtn) {
    installBtn.addEventListener("click", () => {
      showAlert();
      promptInstall();
    });
  }

  if (installConfirmBtn) {
    installConfirmBtn.addEventListener("click", () => {
      promptInstall();
    });
  }

  if (installLaterBtn) {
    installLaterBtn.addEventListener("click", hideAlert);
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      const swUrl = new URL("sw.js", document.baseURI);
      navigator.serviceWorker.register(swUrl).catch(() => {
        /* Install can still work after a later successful register. */
      });
    });
  }

  showAlert();
}
