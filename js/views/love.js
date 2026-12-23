// "Deserves love" view: pieces that need a repair, don't fit, or wait.

import { state, findActiveItem } from '../state.js';
import { saveItems, saveSettings } from '../store.js';
import { esc, safeColor } from '../html.js';
import { getDeservesLoveGroups } from '../domain.js';
import { photoSrc } from '../photos.js';
import { startRemoval } from './detail.js';
import { renderAll } from '../render.js';

function renderLoveRow(group, entry) {
  const item = entry.item || entry;
  const id = esc(item.id);
  const waitingReason = entry.checkIn?.reason === 'not_me' ? 'Not really me' : 'Not sure';
  const src = photoSrc(item.photo);
  const image = src
    ? `<img src="${esc(src)}" alt="">`
    : `<span class="love-item-placeholder" style="--tile-color:${safeColor(item.colors?.[0], '#d8d8c8')}"><span class="tile-label">${esc(item.category || 'Garment')}</span></span>`;
  const keepAttrs = group.key === 'waiting' ? `data-check-in-id="${esc(entry.checkIn.id)}"` : '';
  const primaryAction = group.key === 'repair'
    ? `<button class="secondary-button" type="button" data-love-action="repair" data-item-id="${id}">Mark as repaired</button>`
    : group.key === 'fit'
      ? `<button class="secondary-button" type="button" data-love-action="fits" data-item-id="${id}">It fits again</button>`
      : '';
  return `<article class="love-item-row">
    <div class="love-item-identity"><div class="love-item-image">${image}</div><div><h3>${esc(item.name || 'Untitled garment')}</h3><p>${esc(item.category || 'Garment')}${group.key === 'waiting' ? ` · ${waitingReason}` : ''}</p></div></div>
    <div class="love-item-actions">${primaryAction}<button class="secondary-button" type="button" data-love-action="keep-item" data-group="${group.key}" data-item-id="${id}" ${keepAttrs}>Keep as it is</button><button class="secondary-button" type="button" data-love-action="pass-on" data-item-id="${id}">Passing it on</button></div>
  </article>`;
}

export function renderDeservesLove() {
  const groups = getDeservesLoveGroups({ items: state.items, checkIns: state.checkIns, loveDismissed: state.loveDismissed });
  const entries = groups.flatMap(group => group.items);
  const count = new Set(entries.map(entry => entry.item?.id || entry.id)).size;
  document.getElementById('deservesLoveCount').textContent = `${count} ${count === 1 ? 'piece' : 'pieces'}`;
  const groupMarkup = groups.filter(group => group.items.length).map(group => `
    <section class="love-group" aria-labelledby="love-${group.key}-title">
      <header class="love-group-header"><h2 id="love-${group.key}-title">${group.title}</h2><span>${group.items.length}</span></header>
      <div class="love-group-list">${group.items.map(entry => renderLoveRow(group, entry)).join('')}</div>
    </section>
  `).join('');
  document.getElementById('deservesLoveGroups').innerHTML = groupMarkup || '<p class="deserves-love-empty">Nothing waiting. Your closet is in good shape for now.</p>';
}

function dismiss(list, id) {
  if (id && !list.includes(id)) list.push(id);
}

export function bindLove() {
  document.getElementById('deservesLoveView').addEventListener('click', event => {
    const button = event.target.closest('[data-love-action]');
    if (!button) return;
    const item = findActiveItem(button.dataset.itemId);
    if (!item) return;
    const action = button.dataset.loveAction;
    const group = button.dataset.group;
    if (action === 'pass-on') {
      startRemoval(item);
      return;
    }
    if (action === 'repair' || (action === 'keep-item' && group === 'repair')) {
      item.condition = 'good';
    }
    if (action === 'fits' || (action === 'keep-item' && group === 'fit')) {
      item.fit_status = 'fits';
      if (action === 'fits') item.fit_feedback = 'fits_well';
    }
    if (action === 'keep-item' && group === 'waiting') {
      dismiss(state.loveDismissed.checkInIds, button.dataset.checkInId);
      saveSettings();
    }
    if (action === 'keep-item' && group === 'not-worn') {
      dismiss(state.loveDismissed.itemIds, item.id);
      saveSettings();
    }
    saveItems();
    renderAll();
  });
}
