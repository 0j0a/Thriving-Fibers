import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSegmentForItem, averageYears, matchesSearch, filterCatalog, getDueCheckInItem,
  getDeservesLoveGroups, itemFromImportPiece, createImportPiece, formatKeptDuration
} from '../js/domain.js';
import { SAMPLE_ITEMS } from '../js/constants.js';

const allFilters = { segment: 'all', category: 'all', season: 'all', activity: 'all', fabric: 'all', search: '' };

test('segments follow usage and condition', () => {
  assert.equal(getSegmentForItem({ usage_level: 'not_anymore', condition: 'needs_care' }), 'ready_to_pass_on');
  assert.equal(getSegmentForItem({ condition: 'needs_care' }), 'needs_care');
  assert.equal(getSegmentForItem({ usage_level: 'often' }), 'in_rotation');
  assert.equal(getSegmentForItem({}), 'not_reviewed');
});

test('averageYears uses the given year', () => {
  assert.equal(averageYears([{ year_acquired: 2020 }, { year_acquired: 2024 }], 2026), 4);
  assert.equal(averageYears([], 2026), 0);
});

test('search looks at garment fields, not photo data', () => {
  const item = { name: 'Wool blazer', brand: 'Lark', photo: 'data:image/jpeg;base64,QUJD', colors: ['#fff'] };
  assert.ok(matchesSearch(item, 'lark'));
  assert.ok(!matchesSearch(item, 'base64'));
});

test('filterCatalog hides archived pieces and applies filters', () => {
  const items = [...SAMPLE_ITEMS, { ...SAMPLE_ITEMS[0], id: 'gone', status: 'left_closet' }];
  assert.equal(filterCatalog(items, allFilters).length, SAMPLE_ITEMS.length);
  assert.deepEqual(filterCatalog(items, { ...allFilters, fabric: 'wool' }).map(item => item.id), ['item-3', 'item-6']);
});

test('check-in picks the never-asked piece first and respects never', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  assert.equal(getDueCheckInItem(SAMPLE_ITEMS, 'weekly', now).id, 'item-4');
  assert.equal(getDueCheckInItem(SAMPLE_ITEMS, 'never', now), null);
});

test('deserves love groups repairs and long-unworn pieces', () => {
  const groups = getDeservesLoveGroups({
    items: SAMPLE_ITEMS,
    checkIns: [],
    loveDismissed: { itemIds: ['item-1'], checkInIds: [] },
    today: '2026-12-14'
  });
  const byKey = Object.fromEntries(groups.map(group => [group.key, group.items.map(item => item.id)]));
  assert.deepEqual(byKey.repair, ['item-3']);
  assert.ok(!byKey['not-worn'].includes('item-1'), 'dismissed pieces stay hidden');
  assert.ok(byKey['not-worn'].includes('item-2'));
});

test('import pieces become complete items', () => {
  const piece = { ...createImportPiece(), category: 'tops', fabric: 'linen', garmentPhoto: 'u/1.jpg', labelPhoto: 'u/2.jpg' };
  const item = itemFromImportPiece(piece, new Date('2026-01-02T00:00:00Z'));
  assert.equal(item.status, 'active');
  assert.equal(item.photo, 'u/1.jpg');
  assert.equal(item.label_photo, 'u/2.jpg');
  assert.match(item.id, /^item-/);
});

test('formatKeptDuration', () => {
  assert.equal(formatKeptDuration(null), 'Time kept unavailable');
  assert.equal(formatKeptDuration(0.5), 'Less than a year');
  assert.equal(formatKeptDuration(2.5), 'About 2 years, 6 months');
});
