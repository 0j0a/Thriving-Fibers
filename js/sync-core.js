// Pure helpers for syncing local records with Supabase tables. Rows are
// always built in the same key order so JSON snapshots can be compared to
// find what changed since the last successful sync.

const text = value => (value === undefined || value === '' ? null : value);
const list = value => (Array.isArray(value) ? value : []);

export function itemToRow(item) {
  return {
    id: item.id,
    name: item.name || 'Untitled piece',
    category: text(item.category),
    fabric: text(item.fabric),
    colors: list(item.colors),
    seasons: list(item.seasons),
    activities: list(item.activities),
    brand: text(item.brand),
    size_label: text(item.size_label),
    year_acquired: Number.isFinite(Number(item.year_acquired)) && item.year_acquired !== null ? Number(item.year_acquired) : null,
    source: text(item.source),
    condition: text(item.condition),
    fit_feedback: text(item.fit_feedback),
    fit_status: text(item.fit_status),
    usage_level: text(item.usage_level),
    last_asked_at: text(item.last_asked_at),
    snoozed_until: text(item.snoozed_until),
    note: text(item.note),
    import_state: text(item.import_state),
    status: item.status || 'active',
    left_reason: text(item.left_reason),
    left_destination: text(item.left_destination),
    left_note: text(item.left_note),
    left_on: text(item.left_on),
    created_at: item.created_at || new Date().toISOString(),
    photo_path: text(item.photo),
    label_photo_path: text(item.label_photo),
    worn_on: list(item.worn_on),
    last_worn_on: text(item.last_worn_on)
  };
}

export function itemFromRow(row) {
  const { photo_path: photo, label_photo_path: labelPhoto, user_id: _userId, ...rest } = row;
  return {
    ...rest,
    brand: rest.brand || '',
    size_label: rest.size_label || '',
    note: rest.note || '',
    fabric: rest.fabric || '',
    photo: photo || '',
    label_photo: labelPhoto || ''
  };
}

export function fitToRow(fit) {
  return {
    id: fit.id,
    name: text(fit.name),
    item_ids: list(fit.itemIds),
    created_at: fit.created_at || new Date().toISOString()
  };
}

export function fitFromRow(row) {
  return { id: row.id, name: row.name || '', itemIds: list(row.item_ids), created_at: row.created_at };
}

export function checkInToRow(checkIn) {
  return {
    id: checkIn.id,
    item_id: checkIn.item_id || checkIn.itemId || null,
    reason: text(checkIn.reason),
    created_at: checkIn.created_at || new Date().toISOString()
  };
}

export function checkInFromRow(row) {
  return { id: row.id, item_id: row.item_id, reason: row.reason, created_at: row.created_at };
}

export function normalizeLoveDismissed(value) {
  return {
    itemIds: Array.isArray(value?.itemIds) ? value.itemIds : [],
    checkInIds: Array.isArray(value?.checkInIds) ? value.checkInIds : []
  };
}

export function settingsToRow(settings) {
  return {
    show_overview: settings.show_overview !== false,
    frequency: settings.frequency || 'weekly',
    import_intro_dismissed: Boolean(settings.import_intro_dismissed),
    welcome_seen: Boolean(settings.welcome_seen),
    love_dismissed: normalizeLoveDismissed(settings.love_dismissed)
  };
}

export function snapshotOf(rows) {
  return Object.fromEntries(rows.map(row => [row.id, JSON.stringify(row)]));
}

export function diffRows(rows, snapshot) {
  const seen = new Set();
  const upserts = [];
  rows.forEach(row => {
    seen.add(row.id);
    if (snapshot[row.id] !== JSON.stringify(row)) upserts.push(row);
  });
  const deletes = Object.keys(snapshot).filter(id => !seen.has(id));
  return { upserts, deletes };
}

// Combines what is on the server with what is on this device.
// - snapshot === null: this device has never synced (for example data from
//   before Supabase sync existed). Keep everything from the server and add
//   local rows the server does not know yet.
// - otherwise: start from the server and re-apply only the local changes
//   made since the last successful sync, so edits made offline survive.
export function mergeOnLoad({ localRows, snapshot, remoteRows }) {
  if (snapshot === null) {
    const remoteIds = new Set(remoteRows.map(row => row.id));
    return [...localRows.filter(row => !remoteIds.has(row.id)), ...remoteRows];
  }
  const { upserts, deletes } = diffRows(localRows, snapshot);
  const deleted = new Set(deletes);
  const changed = new Map(upserts.map(row => [row.id, row]));
  const merged = remoteRows
    .filter(row => !deleted.has(row.id))
    .map(row => changed.get(row.id) || row);
  const mergedIds = new Set(merged.map(row => row.id));
  const added = upserts.filter(row => !mergedIds.has(row.id));
  return [...added, ...merged];
}
