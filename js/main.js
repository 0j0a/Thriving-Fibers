// Entry point: registers the service worker, starts authentication and,
// once someone is signed in, loads their wardrobe and wires up the views.

import { state } from './state.js';
import { startAuth } from './auth.js';
import { initStore } from './store.js';
import { renderAll } from './render.js';
import { bindCatalog } from './views/catalog.js';
import { bindDetail, closeDetail } from './views/detail.js';
import { bindLove } from './views/love.js';
import { bindSettings } from './views/settings.js';
import { bindImport, closeImportOverlay, isImportOverlayOpen } from './views/import.js';
import { bindWorn } from './views/worn.js';
import { bindTester, closeTesterDialog, maybeShowWelcome } from './views/tester.js';

if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(error => {
      console.warn('Service worker registration failed', error);
    });
  });
}

function bindGlobal() {
  document.addEventListener('click', event => {
    const viewButton = event.target.closest('[data-view]');
    if (!viewButton) return;
    state.view = viewButton.dataset.view;
    renderAll();
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (closeTesterDialog()) return;
    if (isImportOverlayOpen()) {
      closeImportOverlay();
      return;
    }
    closeDetail();
  });
}

let started = false;

function startApp(user) {
  if (started) return;
  started = true;
  bindGlobal();
  bindCatalog();
  bindDetail();
  bindLove();
  bindSettings();
  bindImport();
  bindWorn();
  bindTester();
  initStore(user.id, renderAll).then(maybeShowWelcome);
}

startAuth({ onAuthenticated: startApp });
