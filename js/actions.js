// Wardrobe actions used from more than one view.

import { state, findActiveItem } from './state.js';
import { saveItems } from './store.js';
import { getLocalDateString } from './dates.js';
import { showToast, hideToast } from './toast.js';
import { renderAll } from './render.js';

export function logWornItems(itemIds, date) {
  const today = getLocalDateString();
  const wornDate = date || today;
  // Dates are YYYY-MM-DD, so a string comparison is a date comparison.
  if (wornDate > today) {
    showToast("You can't log a wear for a future date.");
    return;
  }
  const changedIds = [];
  itemIds.forEach(id => {
    const item = findActiveItem(id);
    if (!item) return;
    item.worn_on = Array.isArray(item.worn_on) ? item.worn_on : [];
    if (!item.worn_on.includes(wornDate)) {
      item.worn_on.push(wornDate);
      item.last_worn_on = item.worn_on.slice().sort().at(-1);
      item.usage_level = item.usage_level || 'sometimes';
      changedIds.push(id);
    }
  });
  if (state.pendingWearUndo?.timer) clearTimeout(state.pendingWearUndo.timer);
  state.pendingWearUndo = { date: wornDate, itemIds: changedIds };
  saveItems();
  const dateLabel = wornDate === getLocalDateString() ? 'today' : wornDate;
  const message = changedIds.length ? `Wear noted for ${dateLabel}` : `Already noted for ${dateLabel}`;
  showToast(message, changedIds.length ? { actionId: 'undoWearLogBtn', actionLabel: 'Undo', duration: 6000 } : {});
  state.pendingWearUndo.timer = setTimeout(() => {
    state.pendingWearUndo = null;
  }, 6000);
  renderAll();
}

export function undoWornLog() {
  const pending = state.pendingWearUndo;
  if (!pending) return;
  clearTimeout(pending.timer);
  pending.itemIds.forEach(id => {
    const item = state.items.find(piece => piece.id === id);
    if (!item || !Array.isArray(item.worn_on)) return;
    item.worn_on = item.worn_on.filter(date => date !== pending.date);
    item.last_worn_on = item.worn_on.slice().sort().at(-1) || null;
  });
  state.pendingWearUndo = null;
  hideToast();
  saveItems();
  renderAll();
}
