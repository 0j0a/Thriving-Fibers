// The single in-memory state object shared by all views. Wardrobe data
// (items, savedFits, checkIns and the settings fields) is loaded and saved by
// store.js; everything else is screen state that lives only in memory.

export const state = {
  // Wardrobe data, persisted by store.js
  items: [],
  savedFits: [],
  checkIns: [],
  showOverview: true,
  frequency: 'weekly',
  importIntroDismissed: false,
  welcomeSeen: false,
  loveDismissed: { itemIds: [], checkInIds: [] },

  // Import draft, kept on this device only
  importPieces: [],

  // Screen state
  view: 'closet',
  segment: 'all',
  colourView: false,
  search: '',
  category: 'all',
  season: 'all',
  activity: 'all',
  fabric: 'all',
  photoQueue: [],
  queueIndex: 0,
  replacingQueuedPhotoId: null,
  importOverlayOpen: false,
  importCurrentIndex: 0,
  importTab: 'photos',
  finishOverviewOpen: false,
  pendingPhotoDelete: null,
  importStatusTimer: null,
  leavingDraft: null,
  wornTab: 'picker',
  wornStage: 'picker',
  wornSearch: '',
  wornCategory: 'all',
  wornColor: 'all',
  selectedItemIds: [],
  activeFitId: null,
  pendingWearUndo: null,
  fitRenameOpen: false
};

export function findItem(id) {
  return state.items.find(item => item.id === id) || null;
}

export function findActiveItem(id) {
  return state.items.find(item => item.id === id && item.status === 'active') || null;
}
