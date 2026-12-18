// Re-renders every view from `state`.

import { state } from './state.js';
import { renderOverview, renderCheckInCard, renderCatalog, renderFilters } from './views/catalog.js';
import { renderPastGarments } from './views/settings.js';
import { renderDeservesLove } from './views/love.js';
import { renderWornToday } from './views/worn.js';
import { renderQueueState, renderContinueCard, renderImportOverlay } from './views/import.js';

export function renderAll() {
  document.querySelectorAll('[data-view]').forEach(button => {
    button.classList.toggle('is-active', button.dataset.view === state.view);
  });
  document.querySelectorAll('.view').forEach(view => {
    view.hidden = view.id !== `${state.view}View`;
  });

  if (state.view === 'add') renderQueueState();
  renderOverview();
  renderCheckInCard();
  renderCatalog();
  renderPastGarments();
  renderDeservesLove();
  renderWornToday();
  renderFilters();
  renderContinueCard();
  renderImportOverlay();
}
