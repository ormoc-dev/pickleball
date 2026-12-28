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

export function setupPwaInstall({ installBtn, hintEl, hintTextEl, hintCloseBtn }) {
  let deferredPrompt = window.__pwaPrompt || null;

  function hideInstall() {
    installBtn.hidden = true;
    hintEl.hidden = true;
  }

  function showInstall() {
    if (isStandalone()) {
      hideInstall();
      return;
    }
    installBtn.hidden = false;
  }

  function showHint(text) {
    hintTextEl.textContent = text;
    hintEl.hidden = false;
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

  installBtn.addEventListener("click", async () => {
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
      return;
    }
    if (isIos()) {
      showHint("On iPhone or iPad, tap Share, then Add to Home Screen.");
      return;
    }
    showHint("Use the install icon in the browser address bar, or the browser menu Install app.");
  });

  hintCloseBtn.addEventListener("click", () => {
    hintEl.hidden = true;
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      const swUrl = new URL("sw.js", document.baseURI);
      navigator.serviceWorker.register(swUrl).catch(() => {
        /* Install can still work after a later successful register. */
      });
    });
  }

  showInstall();
}
