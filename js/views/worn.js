// "Worn today" view: pick pieces, see the outfit, log it, save fits.

import { state, findActiveItem } from '../state.js';
import { saveFits } from '../store.js';
import { CATEGORIES, OUTFIT_ORDER, DEFAULT_COLOR } from '../constants.js';
import { esc, safeColor } from '../html.js';
import { getLastWornDate, getLocalDateString, formatShortDate } from '../dates.js';
import { getActiveItems, createId } from '../domain.js';
import { photoSrc } from '../photos.js';
import { logWornItems, undoWornLog } from '../actions.js';

const colorOf = item => safeColor(item.colors?.[0], DEFAULT_COLOR);

function itemImage(item, alt, placeholderClass) {
  const src = photoSrc(item.photo);
  return src
    ? `<img src="${esc(src)}" alt="${esc(alt)}">`
    : `<span class="${placeholderClass}" style="--tile-color:${colorOf(item)}"><span class="tile-label">${esc(item.category)}</span></span>`;
}

export function renderWornToday() {
  document.querySelectorAll('[data-worn-tab]').forEach(tab => {
    const active = tab.dataset.wornTab === state.wornTab;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  const showingOverview = state.wornStage === 'overview';
  document.getElementById('wornPickerPanel').hidden = state.wornTab !== 'picker' || showingOverview;
  document.getElementById('wornOutfitOverview').hidden = !showingOverview;
  document.getElementById('savedFitsPanel').hidden = state.wornTab !== 'fits' || showingOverview;

  if (state.wornTab === 'picker') renderWornPicker();
  if (showingOverview) renderWornOverview();
  if (state.wornTab === 'fits' && !showingOverview) renderSavedFits();
}

function renderWornPickerTile(item, compact = false) {
  const selected = state.selectedItemIds.includes(item.id);
  const name = esc(item.name);
  return `<button type="button" class="worn-piece-tile${compact ? ' is-compact' : ''}${selected ? ' is-selected' : ''}" data-select-worn-item="${esc(item.id)}" aria-pressed="${selected}" aria-label="${selected ? 'Deselect' : 'Select'} ${name}">
    <span class="worn-piece-image">${itemImage(item, '', 'worn-tile-placeholder')}<span class="worn-selected-mark" aria-hidden="true">${selected ? '✓' : '+'}</span></span>
    <span class="worn-piece-name">${name}</span>
    ${compact ? `<span class="worn-piece-date">${esc(getLastWornDate(item))}</span>` : ''}
  </button>`;
}

function renderWornPicker() {
  const activeItems = getActiveItems(state.items);
  const categorySelect = document.getElementById('wornCategoryFilter');
  categorySelect.innerHTML = ['all', ...CATEGORIES].map(category => `<option value="${category}">${category === 'all' ? 'All categories' : category}</option>`).join('');
  categorySelect.value = state.wornCategory;
  document.getElementById('wornSearch').value = state.wornSearch;

  const colorList = [...new Set(activeItems.map(colorOf))];
  document.getElementById('wornColourFilters').innerHTML =
    `<button type="button" class="worn-colour-filter-button ${state.wornColor === 'all' ? 'is-active' : ''}" data-worn-color="all" aria-label="All colours" aria-pressed="${state.wornColor === 'all'}">All</button>` +
    colorList.map(color => `<button type="button" class="worn-colour-swatch ${state.wornColor === color ? 'is-active' : ''}" data-worn-color="${color}" style="--swatch-color:${color}" aria-label="Filter by ${color}" aria-pressed="${state.wornColor === color}"></button>`).join('');

  const recent = activeItems
    .filter(item => getLastWornDate(item))
    .sort((a, b) => getLastWornDate(b).localeCompare(getLastWornDate(a)))
    .slice(0, 6);
  document.getElementById('recentlyWornSection').hidden = !recent.length;
  document.getElementById('recentlyWornList').innerHTML = recent.map(item => renderWornPickerTile(item, true)).join('');

  const visibleItems = activeItems.filter(item => {
    if (state.wornCategory !== 'all' && item.category !== state.wornCategory) return false;
    if (state.wornColor !== 'all' && colorOf(item) !== state.wornColor) return false;
    if (state.wornSearch && !(item.name || '').toLowerCase().includes(state.wornSearch)) return false;
    return true;
  });
  document.getElementById('wornPieceGrid').innerHTML = visibleItems.length
    ? visibleItems.map(item => renderWornPickerTile(item)).join('')
    : '<p class="worn-empty-state">No pieces match these filters.</p>';

  const selectedCount = state.selectedItemIds.filter(id => findActiveItem(id)).length;
  document.getElementById('wornSelectionCount').textContent = `${selectedCount} piece${selectedCount === 1 ? '' : 's'} selected`;
  document.getElementById('seeOutfitBtn').disabled = selectedCount === 0;
}

function getOutfitItems() {
  return state.selectedItemIds.map(findActiveItem).filter(Boolean)
    .sort((a, b) => OUTFIT_ORDER.indexOf(a.category) - OUTFIT_ORDER.indexOf(b.category));
}

function renderWornOverview() {
  const fit = state.savedFits.find(savedFit => savedFit.id === state.activeFitId);
  document.getElementById('wornOutfitTitle').textContent = fit?.name || "Today's outfit";
  document.getElementById('wornOutfitCollage').innerHTML = getOutfitItems().map(item => {
    const src = photoSrc(item.photo);
    const image = src
      ? `<img src="${esc(src)}" alt="${esc(item.name)}">`
      : `<div class="worn-collage-placeholder" style="--tile-color:${colorOf(item)}">${esc(item.category)}</div>`;
    return `<article class="worn-collage-piece"><div class="worn-collage-image">${image}</div><div><h3>${esc(item.name)}</h3><span>${esc(item.category)}</span></div></article>`;
  }).join('');

  const dateInput = document.getElementById('wearDateInput');
  dateInput.max = getLocalDateString();
  if (!dateInput.value) dateInput.value = getLocalDateString();
  dateInput.closest('label').hidden = Boolean(fit);
  document.getElementById('logWornOutfitBtn').hidden = Boolean(fit);
  document.getElementById('saveFitForm').hidden = Boolean(fit);
  const savedActions = document.getElementById('savedFitActions');
  savedActions.hidden = !fit;
  updateWearActionLabels();
  if (!fit) return;

  document.getElementById('renameSavedFitBtn').hidden = state.fitRenameOpen;
  document.getElementById('deleteSavedFitBtn').hidden = state.fitRenameOpen;
  const renameForm = document.getElementById('renameFitForm');
  if (state.fitRenameOpen && !renameForm) {
    savedActions.insertAdjacentHTML('beforeend', `<form id="renameFitForm" class="rename-fit-form"><label><span>Fit name</span><input id="renameFitInput" type="text" value="${esc(fit.name)}" placeholder="A name for this fit"></label><button class="primary-button" type="submit">Save name</button></form>`);
  } else if (!state.fitRenameOpen && renameForm) {
    renameForm.remove();
  }
}

function updateWearActionLabels() {
  const dateInput = document.getElementById('wearDateInput');
  if (!dateInput) return;
  const label = dateInput.value === getLocalDateString() ? 'Wore this today' : 'Wore this on selected date';
  document.getElementById('logWornOutfitBtn').textContent = label;
  document.getElementById('logSavedFitBtn').textContent = label;
}

function renderSavedFits() {
  const list = document.getElementById('savedFitsList');
  if (!state.savedFits.length) {
    list.innerHTML = '<p class="worn-empty-state">No saved fits yet.</p>';
    return;
  }
  list.innerHTML = state.savedFits.map(fit => {
    const fitItems = fit.itemIds.map(findActiveItem).filter(Boolean);
    const previews = fitItems.slice(0, 4).map(item => {
      const src = photoSrc(item.photo);
      return src ? `<img src="${esc(src)}" alt="">` : `<span class="saved-fit-swatch" style="--tile-color:${colorOf(item)}"></span>`;
    }).join('');
    return `<button type="button" class="saved-fit-card" data-open-fit="${esc(fit.id)}">
      <span class="saved-fit-collage">${previews}</span>
      <span class="saved-fit-card-copy"><strong>${esc(fit.name || 'Saved fit')}</strong><small>${fitItems.length} pieces · saved ${esc(formatShortDate(fit.created_at || ''))}</small></span>
      <span aria-hidden="true">→</span>
    </button>`;
  }).join('');
}

function toggleSelectedItem(itemId) {
  state.selectedItemIds = state.selectedItemIds.includes(itemId)
    ? state.selectedItemIds.filter(id => id !== itemId)
    : [...state.selectedItemIds, itemId];
}

function onWornClick(event) {
  const tab = event.target.closest('[data-worn-tab]');
  if (tab) {
    state.wornTab = tab.dataset.wornTab;
    state.wornStage = 'picker';
    state.activeFitId = null;
    renderWornToday();
    return;
  }

  const color = event.target.closest('[data-worn-color]');
  if (color) {
    state.wornColor = color.dataset.wornColor;
    renderWornPicker();
    return;
  }

  const selectPiece = event.target.closest('[data-select-worn-item]');
  if (selectPiece) {
    toggleSelectedItem(selectPiece.dataset.selectWornItem);
    renderWornPicker();
    return;
  }

  if (event.target.closest('#seeOutfitBtn') || event.target.closest('#backToWornPickerBtn')) {
    state.wornStage = event.target.closest('#seeOutfitBtn') ? 'overview' : 'picker';
    state.activeFitId = null;
    renderWornToday();
    return;
  }

  const openFit = event.target.closest('[data-open-fit]');
  if (openFit) {
    const fit = state.savedFits.find(savedFit => savedFit.id === openFit.dataset.openFit);
    if (!fit) return;
    state.selectedItemIds = fit.itemIds.filter(id => findActiveItem(id));
    state.activeFitId = fit.id;
    state.wornTab = 'fits';
    state.wornStage = 'overview';
    document.getElementById('wearDateInput').value = getLocalDateString();
    renderWornToday();
    return;
  }

  if (event.target.closest('#logWornOutfitBtn, #logSavedFitBtn')) {
    logWornItems(state.selectedItemIds, document.getElementById('wearDateInput').value);
    return;
  }

  if (event.target.closest('#renameSavedFitBtn')) {
    state.fitRenameOpen = true;
    renderWornToday();
    document.getElementById('renameFitInput')?.focus();
    return;
  }

  if (event.target.closest('#deleteSavedFitBtn')) {
    state.savedFits = state.savedFits.filter(fit => fit.id !== state.activeFitId);
    saveFits();
    state.activeFitId = null;
    state.wornStage = 'picker';
    renderWornToday();
  }
}

function onWornSubmit(event) {
  if (event.target.id === 'saveFitForm') {
    event.preventDefault();
    const itemIds = [...new Set(state.selectedItemIds)].filter(id => findActiveItem(id));
    if (!itemIds.length) return;
    const fit = {
      id: createId('fit'),
      name: document.getElementById('fitNameInput').value.trim(),
      itemIds,
      created_at: new Date().toISOString()
    };
    state.savedFits.unshift(fit);
    saveFits();
    state.activeFitId = fit.id;
    renderWornToday();
    return;
  }

  if (event.target.id === 'renameFitForm') {
    event.preventDefault();
    const fit = state.savedFits.find(savedFit => savedFit.id === state.activeFitId);
    if (!fit) return;
    fit.name = document.getElementById('renameFitInput').value.trim();
    saveFits();
    state.fitRenameOpen = false;
    renderWornToday();
  }
}

export function bindWorn() {
  document.getElementById('wornSearch').addEventListener('input', event => {
    state.wornSearch = event.target.value.trim().toLowerCase();
    renderWornPicker();
  });
  document.getElementById('wornCategoryFilter').addEventListener('change', event => {
    state.wornCategory = event.target.value;
    renderWornPicker();
  });
  document.getElementById('wearDateInput').addEventListener('change', updateWearActionLabels);
  document.getElementById('wornTodayView').addEventListener('click', onWornClick);
  document.getElementById('wornTodayView').addEventListener('submit', onWornSubmit);
  document.getElementById('toast').addEventListener('click', event => {
    if (event.target.closest('#undoWearLogBtn')) undoWornLog();
  });
}
