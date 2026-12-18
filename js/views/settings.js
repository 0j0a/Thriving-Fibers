// Settings view: past garments, preferences, export and account deletion.

import { state, findItem } from '../state.js';
import { saveItems, saveSettings, deleteAccountAndData, onSyncStatus } from '../store.js';
import { esc, humanize } from '../html.js';
import { formatShortDate } from '../dates.js';
import { getArchivedItems, getKeptDuration, formatKeptDuration } from '../domain.js';
import { renderCheckInCard, renderOverview } from './catalog.js';
import { renderAll } from '../render.js';

const SYNC_LABELS = {
  pending: 'Saving…',
  saving: 'Saving…',
  saved: 'All changes saved',
  offline: 'Offline. Changes are kept on this device and sync when you are back online.',
  error: 'Could not reach the server. Changes are kept on this device; retrying.'
};

export function renderPastGarments() {
  const archived = getArchivedItems(state.items);
  const summary = document.getElementById('pastGarmentsSummary');
  const list = document.getElementById('pastGarmentsList');
  if (!archived.length) {
    summary.textContent = 'No garments removed yet';
    list.innerHTML = '<p class="past-garments-empty">Removed garments and their history will appear here.</p>';
    return;
  }

  const durations = archived.map(getKeptDuration).filter(duration => duration !== null);
  const average = durations.length ? durations.reduce((sum, duration) => sum + duration, 0) / durations.length : null;
  const thrownAway = archived.filter(item => item.status === 'discarded' || item.left_destination === 'throw_away').length;
  summary.textContent = `${archived.length} left · ${thrownAway} thrown away · ${formatKeptDuration(average)} average kept`;
  list.innerHTML = archived.map(item => {
    const wearCount = Array.isArray(item.worn_on) ? item.worn_on.length : 0;
    const reason = item.left_reason ? humanize(item.left_reason) : 'Reason not noted';
    const destination = item.left_destination ? humanize(item.left_destination) : item.status === 'left_closet' ? 'Destination not noted' : item.status;
    const date = item.left_on ? formatShortDate(item.left_on) : 'Date unavailable';
    return `<article class="past-garment-row">
      <div class="past-garment-main">
        <h3>${esc(item.name || 'Untitled garment')}</h3>
        <p>${esc(item.category || 'Garment')} · ${esc(reason)} · ${esc(destination)}</p>
      </div>
      <div class="past-garment-meta">
        <span>${formatKeptDuration(getKeptDuration(item))}</span>
        <span>Left ${esc(date)}</span>
        <span>Worn ${wearCount} time${wearCount === 1 ? '' : 's'}</span>
        <button class="secondary-button" type="button" data-restore-item="${esc(item.id)}">Restore</button>
      </div>
    </article>`;
  }).join('');
}

function exportData() {
  const payload = {
    exported_at: new Date().toISOString(),
    items: state.items,
    fits: state.savedFits,
    check_ins: state.checkIns
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'thrifi-export.json';
  link.click();
  URL.revokeObjectURL(url);
}

async function deleteAccount(button) {
  const confirmed = window.confirm('Delete your Thri-Fi account, all garments and all photos? This cannot be undone.');
  if (!confirmed) return;
  const errorMessage = document.getElementById('signOutError');
  button.disabled = true;
  errorMessage.hidden = true;
  try {
    await deleteAccountAndData();
  } catch (error) {
    console.error(error);
    button.disabled = false;
    errorMessage.textContent = `Could not delete your account: ${error.message || 'please try again.'}`;
    errorMessage.hidden = false;
  }
}

export function bindSettings() {
  document.getElementById('settingsView').addEventListener('click', event => {
    const restoreButton = event.target.closest('[data-restore-item]');
    if (!restoreButton) return;
    const item = findItem(restoreButton.dataset.restoreItem);
    if (!item) return;
    item.status = 'active';
    saveItems();
    renderAll();
  });

  document.getElementById('frequencySetting').addEventListener('change', event => {
    state.frequency = event.target.value;
    saveSettings();
    renderCheckInCard();
  });

  document.getElementById('showOverviewToggle').addEventListener('change', event => {
    state.showOverview = event.target.checked;
    saveSettings();
    renderOverview();
  });

  document.getElementById('exportDataBtn').addEventListener('click', exportData);

  const deleteButton = document.getElementById('deleteAccountBtn');
  deleteButton.addEventListener('click', () => deleteAccount(deleteButton));

  const syncStatus = document.getElementById('syncStatus');
  onSyncStatus(status => {
    syncStatus.textContent = SYNC_LABELS[status] || '';
    syncStatus.classList.toggle('is-warning', status === 'offline' || status === 'error');
  });
}
