import test from 'node:test';
import assert from 'node:assert/strict';
import { itemToRow, itemFromRow, snapshotOf, diffRows, mergeOnLoad, settingsToRow } from '../js/sync-core.js';
import { SAMPLE_ITEMS } from '../js/constants.js';

const row = (id, name) => ({ id, name });

test('item rows round-trip without spurious changes', () => {
  const rows = SAMPLE_ITEMS.map(itemToRow);
  const again = rows.map(r => itemToRow(itemFromRow({ ...r, user_id: 'u' })));
  assert.deepEqual(diffRows(again, snapshotOf(rows)), { upserts: [], deletes: [] });
});

test('photo fields map to storage paths', () => {
  const r = itemToRow({ ...SAMPLE_ITEMS[0], photo: 'u/a.jpg', label_photo: '' });
  assert.equal(r.photo_path, 'u/a.jpg');
  assert.equal(r.label_photo_path, null);
  assert.equal(itemFromRow(r).photo, 'u/a.jpg');
});

test('diffRows finds changed, new and deleted rows', () => {
  const snapshot = snapshotOf([row('a', 'A'), row('b', 'B'), row('c', 'C')]);
  const { upserts, deletes } = diffRows([row('a', 'A'), row('b', 'B2'), row('d', 'D')], snapshot);
  assert.deepEqual(upserts.map(r => r.id), ['b', 'd']);
  assert.deepEqual(deletes, ['c']);
});

test('first sync on a device keeps local-only rows', () => {
  const merged = mergeOnLoad({ localRows: [row('old', 'Old')], snapshot: null, remoteRows: [row('r', 'R')] });
  assert.deepEqual(merged.map(r => r.id), ['old', 'r']);
});

test('offline edits survive a reload, server changes come in', () => {
  const snapshot = snapshotOf([row('a', 'A'), row('b', 'B'), row('c', 'C')]);
  const localRows = [row('new', 'N'), row('a', 'A-local'), row('b', 'B')];          // edited a, deleted c, added new
  const remoteRows = [row('a', 'A'), row('b', 'B-server'), row('c', 'C'), row('x', 'X')]; // server changed b, added x
  const merged = mergeOnLoad({ localRows, snapshot, remoteRows });
  assert.deepEqual(merged, [row('new', 'N'), row('a', 'A-local'), row('b', 'B-server'), row('x', 'X')]);
});

test('settings rows are normalised', () => {
  assert.deepEqual(settingsToRow({ love_dismissed: { checkInIds: ['c'] } }), {
    show_overview: true,
    frequency: 'weekly',
    import_intro_dismissed: false,
    welcome_seen: false,
    love_dismissed: { itemIds: [], checkInIds: ['c'] }
  });
});
