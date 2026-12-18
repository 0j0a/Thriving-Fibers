// Loads and saves wardrobe data.
//
// Supabase is the source of truth. A copy is cached in localStorage per user
// so the app opens instantly and keeps working offline. Views change `state`
// and then call one of the save*() functions; a debounced sync pushes only
// the records that changed since the last successful sync.

import { state } from './state.js';
import { SAMPLE_ITEMS } from './constants.js';
import { getSupabase } from './supabase.js';
import {
  itemToRow, itemFromRow, fitToRow, fitFromRow, checkInToRow, checkInFromRow,
  settingsToRow, normalizeLoveDismissed, snapshotOf, diffRows, mergeOnLoad
} from './sync-core.js';
import { isDataUrl, uploadDataUrl, refreshPhotoUrls, removePhotos, removeAllPhotos } from './photos.js';

const CACHE_KEY = 'cache-v2';
const DRAFT_KEY = 'thrifi-import-draft';
const LEGACY_KEYS = [
  'thrifi-v1-items',
  'thrifi-v1-settings',
  'thrifi-v1-fits',
  'thrifi-v1-check-ins',
  'thrifi-v1-love-dismissed',
  'thrifi-import-intro-dismissed'
];
const COLLECTIONS = {
  items: { table: 'items', stateKey: 'items', toRow: itemToRow, fromRow: itemFromRow },
  fits: { table: 'fits', stateKey: 'savedFits', toRow: fitToRow, fromRow: fitFromRow },
  checkIns: { table: 'check_ins', stateKey: 'checkIns', toRow: checkInToRow, fromRow: checkInFromRow }
};
const SYNC_DELAY_MS = 600;
const MAX_RETRY_MS = 120000;

let userId = null;
let onRemoteChange = () => {};
let pulled = false;
let seededWithSamples = false;
let snapshots = emptySnapshots();
let syncTimer = null;
let retryTimer = null;
let retryDelay = 15000;
let syncing = false;
let syncAgain = false;
const statusListeners = new Set();

function emptySnapshots() {
  return { items: null, fits: null, checkIns: null, settings: null };
}

function scopedKey(name) {
  if (!userId) throw new Error('Wardrobe data is only available after signing in.');
  return `thrifi-user:${userId}:${name}`;
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (error) {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('Could not write to browser storage', error);
    return false;
  }
}

// ---- Sync status ---------------------------------------------------------

export function onSyncStatus(listener) {
  statusListeners.add(listener);
}

function setStatus(status) {
  statusListeners.forEach(listener => listener(status));
}

// ---- Settings ------------------------------------------------------------

function currentSettingsRow() {
  return settingsToRow({
    show_overview: state.showOverview,
    frequency: state.frequency,
    import_intro_dismissed: state.importIntroDismissed,
    welcome_seen: state.welcomeSeen,
    love_dismissed: state.loveDismissed
  });
}

function applySettingsRow(row) {
  const settings = settingsToRow(row);
  state.showOverview = settings.show_overview;
  state.frequency = settings.frequency;
  state.importIntroDismissed = settings.import_intro_dismissed;
  state.welcomeSeen = settings.welcome_seen;
  state.loveDismissed = settings.love_dismissed;
}

// ---- Local cache ---------------------------------------------------------

function persistLocal() {
  const saved = writeJson(scopedKey(CACHE_KEY), {
    version: 2,
    items: state.items,
    fits: state.savedFits,
    checkIns: state.checkIns,
    settings: currentSettingsRow(),
    snapshots,
    seededWithSamples
  });
  if (saved) LEGACY_KEYS.forEach(key => localStorage.removeItem(scopedKey(key)));
}

// Moves data saved before accounts existed into the signed-in user's space.
function migrateUnscopedStorage() {
  const migrationKey = 'thrifi-v1-auth-migrated';
  if (localStorage.getItem(migrationKey) === 'true') return;
  [...LEGACY_KEYS, DRAFT_KEY].forEach(key => {
    const legacyValue = localStorage.getItem(key);
    if (legacyValue !== null && localStorage.getItem(scopedKey(key)) === null) {
      localStorage.setItem(scopedKey(key), legacyValue);
    }
    localStorage.removeItem(key);
  });
  localStorage.setItem(migrationKey, 'true');
}

// Reads the per-user localStorage format used before Supabase sync.
function readLegacyCache() {
  const items = readJson(scopedKey('thrifi-v1-items'), null);
  const settings = readJson(scopedKey('thrifi-v1-settings'), {});
  return {
    items,
    fits: readJson(scopedKey('thrifi-v1-fits'), []),
    checkIns: readJson(scopedKey('thrifi-v1-check-ins'), []),
    settings: {
      show_overview: settings.showOverview,
      frequency: settings.frequency,
      import_intro_dismissed: readJson(scopedKey('thrifi-import-intro-dismissed'), false) === true,
      love_dismissed: readJson(scopedKey('thrifi-v1-love-dismissed'), {})
    },
    snapshots: emptySnapshots(),
    seededWithSamples: false
  };
}

function loadLocal() {
  migrateUnscopedStorage();
  const cache = readJson(scopedKey(CACHE_KEY), null) || readLegacyCache();
  seededWithSamples = Boolean(cache.seededWithSamples);
  if (Array.isArray(cache.items)) {
    state.items = cache.items;
  } else {
    state.items = structuredClone(SAMPLE_ITEMS);
    seededWithSamples = true;
  }
  state.savedFits = Array.isArray(cache.fits) ? cache.fits : [];
  state.checkIns = Array.isArray(cache.checkIns) ? cache.checkIns : [];
  applySettingsRow(cache.settings || {});
  snapshots = { ...emptySnapshots(), ...cache.snapshots };
  state.importPieces = readJson(scopedKey(DRAFT_KEY), []);
}

// ---- Remote --------------------------------------------------------------

function allPhotoPaths() {
  return [
    ...state.items.flatMap(item => [item.photo, item.label_photo]),
    ...state.importPieces.flatMap(piece => [piece.garmentPhoto, piece.labelPhoto])
  ];
}

async function pullRemote() {
  const supabase = getSupabase();
  try {
    const [items, fits, checkIns, settings] = await Promise.all([
      supabase.from('items').select('*').order('created_at', { ascending: false }),
      supabase.from('fits').select('*').order('created_at', { ascending: false }),
      supabase.from('check_ins').select('*').order('created_at', { ascending: true }),
      supabase.from('user_settings').select('*').maybeSingle()
    ]);
    const failed = [items, fits, checkIns, settings].find(result => result.error);
    if (failed) throw failed.error;

    const remote = { items: items.data, fits: fits.data, checkIns: checkIns.data };
    Object.entries(COLLECTIONS).forEach(([name, collection]) => {
      const remoteRows = remote[name].map(row => collection.toRow(collection.fromRow(row)));
      let localRows = state[collection.stateKey].map(collection.toRow);
      // Sample pieces are only for an empty closet; never mix them into real data.
      if (name === 'items' && seededWithSamples && remoteRows.length) localRows = [];
      const merged = mergeOnLoad({ localRows, snapshot: snapshots[name], remoteRows });
      state[collection.stateKey] = merged.map(collection.fromRow);
      snapshots[name] = snapshotOf(remoteRows);
    });

    const localSettings = JSON.stringify(currentSettingsRow());
    const localSettingsChanged = snapshots.settings !== null && localSettings !== snapshots.settings;
    if (settings.data && !localSettingsChanged) applySettingsRow(settings.data);
    snapshots.settings = settings.data ? JSON.stringify(settingsToRow(settings.data)) : '';

    pulled = true;
    seededWithSamples = false;
    retryDelay = 15000;
    persistLocal();
    await refreshPhotoUrls(allPhotoPaths());
    onRemoteChange();
    scheduleSync(0);
  } catch (error) {
    console.warn('Could not load wardrobe from Supabase', error);
    setStatus(navigator.onLine ? 'error' : 'offline');
    scheduleRetry();
  }
}

async function uploadPendingPhotos() {
  for (const item of state.items) {
    for (const field of ['photo', 'label_photo']) {
      if (isDataUrl(item[field])) {
        item[field] = await uploadDataUrl(userId, item[field]);
        persistLocal();
      }
    }
  }
}

async function pushCollection(name, collection) {
  const supabase = getSupabase();
  const snapshot = snapshots[name];
  const rows = state[collection.stateKey].map(collection.toRow);
  const { upserts, deletes } = diffRows(rows, snapshot);

  if (upserts.length) {
    const { error } = await supabase
      .from(collection.table)
      .upsert(upserts.map(row => ({ ...row, user_id: userId })), { onConflict: 'user_id,id' });
    if (error) throw error;
  }
  if (deletes.length) {
    const { error } = await supabase.from(collection.table).delete().eq('user_id', userId).in('id', deletes);
    if (error) throw error;
  }

  if (name === 'items') {
    const replaced = [];
    upserts.forEach(row => {
      const previous = snapshot[row.id] ? JSON.parse(snapshot[row.id]) : null;
      if (previous?.photo_path && previous.photo_path !== row.photo_path) replaced.push(previous.photo_path);
      if (previous?.label_photo_path && previous.label_photo_path !== row.label_photo_path) replaced.push(previous.label_photo_path);
    });
    deletes.forEach(id => {
      const previous = JSON.parse(snapshot[id]);
      replaced.push(previous.photo_path, previous.label_photo_path);
    });
    await removePhotos(replaced);
  }

  const next = { ...snapshot };
  upserts.forEach(row => { next[row.id] = JSON.stringify(row); });
  deletes.forEach(id => { delete next[id]; });
  snapshots[name] = next;
}

async function pushSettings() {
  const row = currentSettingsRow();
  const json = JSON.stringify(row);
  if (json === snapshots.settings) return;
  const { error } = await getSupabase()
    .from('user_settings')
    .upsert({ user_id: userId, ...row, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
  snapshots.settings = json;
}

async function sync() {
  if (!userId) return;
  if (!pulled) {
    await pullRemote();
    return;
  }
  if (syncing) {
    syncAgain = true;
    return;
  }
  syncing = true;
  setStatus('saving');
  try {
    await uploadPendingPhotos();
    for (const [name, collection] of Object.entries(COLLECTIONS)) {
      await pushCollection(name, collection);
    }
    await pushSettings();
    persistLocal();
    retryDelay = 15000;
    setStatus('saved');
  } catch (error) {
    console.warn('Could not sync wardrobe', error);
    persistLocal();
    setStatus(navigator.onLine ? 'error' : 'offline');
    scheduleRetry();
  } finally {
    syncing = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync(0);
    }
  }
}

function scheduleSync(delay = SYNC_DELAY_MS) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(sync, delay);
}

function scheduleRetry() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => scheduleSync(0), retryDelay);
  retryDelay = Math.min(retryDelay * 2, MAX_RETRY_MS);
}

// ---- Public API ----------------------------------------------------------

export async function initStore(id, onChange) {
  userId = id;
  onRemoteChange = onChange;
  loadLocal();
  onChange();
  window.addEventListener('online', () => scheduleSync(0));
  await pullRemote();
}

function save() {
  persistLocal();
  setStatus('pending');
  scheduleSync();
}

export const saveItems = save;
export const saveFits = save;
export const saveCheckIns = save;
export const saveSettings = save;

// The import draft stays on this device only.
export function saveImportDraft() {
  return writeJson(scopedKey(DRAFT_KEY), state.importPieces);
}

// Feedback is write-only for testers: it is inserted directly and never
// cached or synced back.
export async function sendFeedback({ kind, message, context }) {
  const { error } = await getSupabase().from('feedback').insert({
    user_id: userId,
    kind,
    message,
    ...context
  });
  if (error) throw error;
}

export function getUserId() {
  return userId;
}

// Deletes all photos, wardrobe rows and the account itself, then clears
// this device. Requires the delete_my_account() function from schema.sql.
export async function deleteAccountAndData() {
  clearTimeout(syncTimer);
  clearTimeout(retryTimer);
  const supabase = getSupabase();
  await removeAllPhotos(userId);
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  Object.keys(localStorage)
    .filter(key => key.startsWith(`thrifi-user:${userId}:`))
    .forEach(key => localStorage.removeItem(key));
  await supabase.auth.signOut();
}
