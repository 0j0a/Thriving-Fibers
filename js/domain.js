// Pure wardrobe logic: no DOM, no storage. Everything here can be unit tested
// with `npm test`.

import { getLastWornDate, getLocalDateString } from './dates.js';

export function getActiveItems(items) {
  return items.filter(item => item.status === 'active');
}

export function getArchivedItems(items) {
  return items
    .filter(item => item.status === 'left_closet' || ['donated', 'sold', 'discarded'].includes(item.status))
    .sort((a, b) => new Date(b.left_on || 0) - new Date(a.left_on || 0));
}

export function getSegmentForItem(item) {
  if (item.usage_level === 'not_anymore') return 'ready_to_pass_on';
  if (item.condition === 'needs_care') return 'needs_care';
  if (item.usage_level === 'rarely') return 'rarely_worn';
  if (['often', 'sometimes'].includes(item.usage_level)) return 'in_rotation';
  return 'not_reviewed';
}

export function averageYears(items, currentYear = new Date().getFullYear()) {
  if (!items.length) return 0;
  const total = items.reduce((sum, item) => sum + (currentYear - Number(item.year_acquired || currentYear)), 0);
  return total / items.length;
}

export function getKeptDuration(item) {
  const acquiredYear = Number(item.year_acquired);
  const leftDate = item.left_on ? new Date(`${item.left_on}T00:00:00`) : null;
  if (!Number.isFinite(acquiredYear) || !leftDate || Number.isNaN(leftDate.getTime())) return null;
  const acquiredDate = new Date(acquiredYear, 0, 1);
  return Math.max(0, (leftDate - acquiredDate) / (365.2425 * 24 * 60 * 60 * 1000));
}

export function formatKeptDuration(years) {
  if (years === null) return 'Time kept unavailable';
  if (years < 1) return 'Less than a year';
  const wholeYears = Math.floor(years);
  const months = Math.floor((years - wholeYears) * 12);
  return `About ${wholeYears} year${wholeYears === 1 ? '' : 's'}${months ? `, ${months} month${months === 1 ? '' : 's'}` : ''}`;
}

const SEARCH_FIELDS = ['name', 'brand', 'category', 'fabric', 'note', 'size_label', 'source', 'condition', 'usage_level'];
const SEARCH_LIST_FIELDS = ['colors', 'seasons', 'activities'];

export function matchesSearch(item, query) {
  if (!query) return true;
  const haystack = [
    ...SEARCH_FIELDS.map(field => item[field]),
    ...SEARCH_LIST_FIELDS.flatMap(field => item[field] || [])
  ].filter(Boolean).join(' ').toLowerCase();
  return haystack.includes(query);
}

export function filterCatalog(items, filters) {
  return getActiveItems(items).filter(item => {
    if (filters.segment !== 'all' && getSegmentForItem(item) !== filters.segment) return false;
    if (filters.category !== 'all' && item.category !== filters.category) return false;
    if (filters.season !== 'all' && !(item.seasons || []).includes(filters.season)) return false;
    if (filters.activity !== 'all' && !(item.activities || []).includes(filters.activity)) return false;
    if (filters.fabric !== 'all' && item.fabric !== filters.fabric) return false;
    return matchesSearch(item, filters.search);
  });
}

export function getDueCheckInItem(items, frequency, now = new Date()) {
  if (frequency === 'never') return null;
  const frequencyDays = { weekly: 7, monthly: 30 };
  return getActiveItems(items)
    .filter(item => {
      if (!item.last_asked_at) return true;
      if (item.snoozed_until) return new Date(item.snoozed_until) <= now;
      const daysSince = (now - new Date(item.last_asked_at)) / 86400000;
      return daysSince >= (frequencyDays[frequency] || 7);
    })
    .sort((a, b) => new Date(a.last_asked_at || '2000-01-01') - new Date(b.last_asked_at || '2000-01-01'))[0] || null;
}

export function getDeservesLoveGroups({ items, checkIns, loveDismissed, today = getLocalDateString() }) {
  const active = getActiveItems(items);
  const needsRepair = active.filter(item => ['needs_repair', 'needs_care'].includes(item.condition));
  const repairIds = new Set(needsRepair.map(item => item.id));
  const doesntFit = active.filter(item => item.fit_status === 'no_longer_fits' && !repairIds.has(item.id));
  const flaggedIds = new Set([...repairIds, ...doesntFit.map(item => item.id)]);
  const latestWaitingByItem = new Map();
  checkIns.forEach(checkIn => {
    const itemId = checkIn.item_id || checkIn.itemId;
    if (!itemId || !['not_me', 'not_sure'].includes(checkIn.reason) || loveDismissed.checkInIds.includes(checkIn.id)) return;
    if (!active.some(item => item.id === itemId) || flaggedIds.has(itemId)) return;
    latestWaitingByItem.set(itemId, checkIn);
  });
  const waiting = Array.from(latestWaitingByItem, ([itemId, checkIn]) => ({
    item: active.find(piece => piece.id === itemId),
    checkIn
  }));
  const waitingIds = new Set(waiting.map(entry => entry.item.id));
  const todayDate = new Date(`${today}T00:00:00`);
  const notWorn = active.filter(item => {
    if (flaggedIds.has(item.id) || waitingIds.has(item.id) || loveDismissed.itemIds.includes(item.id)) return false;
    const lastDate = getLastWornDate(item) || item.created_at?.slice(0, 10);
    if (!lastDate) return item.usage_level === 'rarely';
    const daysSince = (todayDate - new Date(`${lastDate}T00:00:00`)) / 86400000;
    return item.usage_level === 'rarely' || daysSince > 60;
  });
  return [
    { key: 'repair', title: 'Needs a repair', items: needsRepair },
    { key: 'fit', title: "Doesn't fit anymore", items: doesntFit },
    { key: 'not-worn', title: 'Not worn in a while', items: notWorn },
    { key: 'waiting', title: 'Waiting', items: waiting }
  ];
}

export function createId(prefix) {
  const random = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : Math.random().toString(16).slice(2);
  return `${prefix}-${random}`;
}

export function createImportPiece() {
  return {
    id: createId('import-piece'),
    garmentPhoto: '',
    labelPhoto: '',
    category: '',
    fabric: '',
    color: '#d3d8ae',
    name: '',
    brand: '',
    sizeLabel: '',
    yearAcquired: new Date().getFullYear(),
    source: 'new',
    condition: 'good',
    fitFeedback: 'fits_well',
    seasons: [],
    activities: [],
    note: ''
  };
}

export function createItem(fields, now = new Date()) {
  return {
    id: createId('item'),
    name: 'Untitled piece',
    category: 'other',
    fabric: '',
    colors: ['#d3d8ae'],
    seasons: [],
    activities: [],
    brand: '',
    size_label: '',
    year_acquired: now.getFullYear(),
    source: 'new',
    condition: 'good',
    fit_feedback: 'fits_well',
    fit_status: null,
    usage_level: null,
    last_asked_at: null,
    snoozed_until: null,
    note: '',
    import_state: 'described',
    status: 'active',
    left_reason: null,
    left_destination: null,
    left_note: null,
    left_on: null,
    created_at: now.toISOString(),
    photo: '',
    label_photo: '',
    worn_on: [],
    last_worn_on: null,
    ...fields
  };
}

export function itemFromImportPiece(piece, now = new Date()) {
  return createItem({
    name: piece.name || 'Untitled piece',
    category: piece.category,
    fabric: piece.fabric || '',
    colors: [piece.color || '#d3d8ae'],
    seasons: piece.seasons || [],
    activities: piece.activities || [],
    brand: piece.brand || '',
    size_label: piece.sizeLabel || '',
    year_acquired: Number(piece.yearAcquired) || now.getFullYear(),
    source: piece.source || 'new',
    condition: piece.condition || 'good',
    fit_feedback: piece.fitFeedback || 'fits_well',
    note: piece.note || '',
    photo: piece.garmentPhoto || '',
    label_photo: piece.labelPhoto || ''
  }, now);
}
