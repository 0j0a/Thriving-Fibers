// "Add pieces" view: the single-piece form with a photo queue, and the
// full-screen import overlay for photographing a whole closet.

import { state } from '../state.js';
import { saveItems, saveSettings, saveImportDraft, getUserId } from '../store.js';
import { CATEGORIES, FABRICS, SEASONS, ACTIVITIES, SOURCES } from '../constants.js';
import { esc, safeColor } from '../html.js';
import { createId, createImportPiece, createItem, itemFromImportPiece } from '../domain.js';
import { photoSrc, prepareImage, storePhoto, removePhotos } from '../photos.js';
import { showToast, hideToast } from '../toast.js';
import { renderAll } from '../render.js';

const isUnfinished = piece => !piece.category || !piece.fabric;
const pieceLevel = piece => (piece.category && piece.fabric ? 'full' : piece.category ? 'half' : 'empty');

// ---- Draft persistence -----------------------------------------------------

function persistDraft() {
  const status = document.getElementById('importStatus');
  if (status) status.textContent = 'Saving...';
  const saved = saveImportDraft();
  clearTimeout(state.importStatusTimer);
  if (saved) {
    state.importStatusTimer = setTimeout(() => {
      if (status) status.textContent = 'All saved';
    }, 350);
  } else if (status) {
    status.textContent = 'Could not save on this device';
  }
  renderContinueCard();
}

function getImportCurrentPiece() {
  return state.importPieces[state.importCurrentIndex] || null;
}

function moveToNextImportPiece() {
  if (state.importCurrentIndex === state.importPieces.length - 1) {
    state.importPieces.push(createImportPiece());
  }
  state.importCurrentIndex = Math.min(state.importCurrentIndex + 1, state.importPieces.length - 1);
  state.importTab = 'photos';
}

function updateImportDots() {
  const dotRow = document.getElementById('importDotRow');
  if (!dotRow) return;
  dotRow.querySelectorAll('[data-import-index]').forEach((dot, index) => {
    if (index >= state.importPieces.length) return;
    dot.classList.remove('empty', 'half', 'full');
    dot.classList.add(pieceLevel(state.importPieces[index]));
  });
}

// ---- Photo delete with undo -----------------------------------------------

function queuePhotoDelete(role) {
  if (state.pendingPhotoDelete) commitPhotoDelete();
  const piece = getImportCurrentPiece();
  if (!piece || !piece[`${role}Photo`]) return;
  piece[`${role}DeletePending`] = true;
  state.pendingPhotoDelete = { pieceId: piece.id, role };
  renderImportOverlay();
  showToast('Photo deleted', { actionId: 'undoPhotoDeleteBtn', actionLabel: 'Undo', duration: 0 });
  state.pendingPhotoDelete.timer = setTimeout(commitPhotoDelete, 6000);
}

function undoPhotoDelete() {
  if (!state.pendingPhotoDelete) return;
  clearTimeout(state.pendingPhotoDelete.timer);
  const { pieceId, role } = state.pendingPhotoDelete;
  const piece = state.importPieces.find(item => item.id === pieceId);
  if (piece) delete piece[`${role}DeletePending`];
  state.pendingPhotoDelete = null;
  hideToast();
  renderImportOverlay();
}

function commitPhotoDelete() {
  if (!state.pendingPhotoDelete) return;
  clearTimeout(state.pendingPhotoDelete.timer);
  const { pieceId, role } = state.pendingPhotoDelete;
  const piece = state.importPieces.find(item => item.id === pieceId);
  if (piece) {
    removePhotos([piece[`${role}Photo`]]);
    delete piece[`${role}Photo`];
    delete piece[`${role}Thumbnail`];
    delete piece[`${role}DeletePending`];
  }
  state.pendingPhotoDelete = null;
  hideToast();
  persistDraft();
  renderImportOverlay();
}

// ---- Overlay ----------------------------------------------------------------

function openImportOverlay() {
  state.importOverlayOpen = true;
  if (!state.importPieces.length) {
    state.importPieces = [createImportPiece()];
    state.importCurrentIndex = 0;
  }
  persistDraft();
  renderImportOverlay();
}

export function closeImportOverlay() {
  state.importOverlayOpen = false;
  document.getElementById('importOverlay').hidden = true;
}

export function isImportOverlayOpen() {
  return state.importOverlayOpen;
}

export function renderContinueCard() {
  const card = document.getElementById('continueCard');
  const count = state.importPieces.filter(piece => piece.garmentPhoto || piece.labelPhoto || piece.category).length;
  card.hidden = !count;
  if (count) document.getElementById('continueCardTitle').textContent = `${count} photographed`;
}

function renderPhotoBox(piece, role) {
  const src = photoSrc(piece[`${role}Thumbnail`] || piece[`${role}Photo`]);
  const pending = piece[`${role}DeletePending`];
  const label = role === 'garment' ? 'Garment photo' : 'Label photo';
  if (!piece[`${role}Photo`] || pending) {
    return `<div class="import-photo-box camera-guide" aria-label="${label} not added"><span>${pending ? 'Photo will be deleted' : 'Add photo'}</span></div>`;
  }
  const image = src ? `<img src="${esc(src)}" alt="${label}">` : '<span>Loading photo…</span>';
  return `<div class="import-photo-box photo-thumb">${image}<button class="photo-delete" type="button" data-photo-delete="${role}" aria-label="Delete ${label}">×</button></div>`;
}

function renderStepActions() {
  return `
    <div class="import-step-actions">
      <button class="secondary-button" type="button" data-import-index="${Math.max(0, state.importCurrentIndex - 1)}" aria-label="Previous piece">← Previous</button>
      <button class="secondary-button" type="button" data-import-index="${state.importCurrentIndex + 1}" aria-label="Next piece">Next →</button>
    </div>
  `;
}

function renderPhotosTab(current) {
  const categoryHint = ['shoes', 'bags'].includes(current.category) ? 'Photograph from above, showing the whole item.' : 'Flat, from above, near a window, no flash.';
  return `
    <div class="import-photo-pair">
      <div class="import-photo-card">
        <label class="import-photo-label">Garment</label>
        ${renderPhotoBox(current, 'garment')}
        <p class="photo-hint">${categoryHint}</p>
        <button class="secondary-button" type="button" data-photo-role="garment">${current.garmentPhoto ? 'Replace photo' : 'Upload photo'}</button>
      </div>
      <div class="import-photo-card">
        <label class="import-photo-label">Label</label>
        ${renderPhotoBox(current, 'label')}
        <p class="photo-hint">Care and composition tags.</p>
        <button class="secondary-button" type="button" data-photo-role="label">${current.labelPhoto ? 'Replace photo' : 'Choose from gallery'}</button>
        <button class="secondary-button" type="button" data-photo-role="skip-label">Skip label</button>
      </div>
    </div>
    ${renderStepActions()}
  `;
}

function options(values, selected) {
  return values.map(value => `<option value="${value}" ${selected === value ? 'selected' : ''}>${value}</option>`).join('');
}

function multiOptions(values, selected = []) {
  return values.map(value => `<option value="${value}" ${selected.includes(value) ? 'selected' : ''}>${value}</option>`).join('');
}

function renderDetailsTab(current, previous) {
  const miniPhoto = (value, alt) => {
    const src = photoSrc(value);
    return src ? `<img src="${esc(src)}" alt="${alt}">` : '<span>No photo</span>';
  };
  return `
    <div class="import-details-grid">
      <div class="import-photos-inline">
        <div class="detail-mini-photo">${miniPhoto(current.garmentThumbnail || current.garmentPhoto, 'Garment photo')}</div>
        <div class="detail-mini-photo">${miniPhoto(current.labelThumbnail || current.labelPhoto, 'Label photo')}</div>
      </div>

      <label class="field-inline">
        <span>Category</span>
        <select name="importCategory">
          <option value="">Choose a category</option>
          ${options(CATEGORIES, current.category)}
        </select>
      </label>

      <label class="field-inline">
        <span>Fabric</span>
        <select name="importFabric">
          <option value="">Choose a fabric</option>
          ${options(FABRICS, current.fabric)}
        </select>
      </label>

      <button class="text-button" type="button" data-same-as-previous ${previous?.fabric ? '' : 'disabled'}>Same as previous</button>

      <label class="field-inline">
        <span>Colour</span>
        <input type="color" name="importColor" value="${safeColor(current.color, '#d3d8ae')}">
      </label>

      <button id="toggleMoreDetailsBtn" class="text-button" type="button" aria-expanded="${Boolean(current.moreDetailsOpen)}">${current.moreDetailsOpen ? 'Hide extra details' : 'Add more details'}</button>
      <div id="optionalImportDetails" class="optional-import-details" ${current.moreDetailsOpen ? '' : 'hidden'}>
        <label class="field-inline">
          <span>Name</span>
          <input type="text" name="importName" value="${esc(current.name)}" placeholder="Soft cotton cardigan">
        </label>
        <label class="field-inline">
          <span>Brand</span>
          <input type="text" name="importBrand" value="${esc(current.brand)}" placeholder="Optional">
        </label>
        <label class="field-inline">
          <span>Size</span>
          <input type="text" name="importSizeLabel" value="${esc(current.sizeLabel)}" placeholder="Optional">
        </label>
        <label class="field-inline">
          <span>Year it came to you</span>
          <input type="number" name="importYear" value="${esc(current.yearAcquired || new Date().getFullYear())}" min="1900">
        </label>
        <label class="field-inline">
          <span>Source</span>
          <select name="importSource">${options(SOURCES, current.source)}</select>
        </label>
        <label class="field-inline">
          <span>Condition</span>
          <select name="importCondition">${options(['good', 'needs_care'], current.condition)}</select>
        </label>
        <label class="field-inline">
          <span>Fit feedback</span>
          <select name="importFit">${options(['fits_well', 'runs_small', 'runs_large'], current.fitFeedback)}</select>
        </label>
        <label class="field-inline full-width">
          <span>Note</span>
          <textarea name="importNote" rows="3" placeholder="Optional">${esc(current.note)}</textarea>
        </label>
        <label class="field-inline">
          <span>Season</span>
          <select name="importSeasons" multiple>${multiOptions(SEASONS, current.seasons)}</select>
        </label>
        <label class="field-inline">
          <span>Activity</span>
          <select name="importActivities" multiple>${multiOptions(ACTIVITIES, current.activities)}</select>
        </label>
      </div>
      ${renderStepActions()}
    </div>
  `;
}

function renderFinishOverview(pieces) {
  const unfinished = pieces.map((piece, index) => ({ piece, index })).filter(({ piece }) => isUnfinished(piece));
  document.getElementById('finishImportHeading').textContent = unfinished.length ? 'A few pieces have room for more' : 'Your pieces are all described';
  document.getElementById('finishImportMessage').textContent = unfinished.length
    ? `${unfinished.length} ${unfinished.length === 1 ? 'piece has' : 'pieces have'} room for more.`
    : '';
  document.getElementById('finishImportGrid').innerHTML = unfinished.map(({ piece, index }) => {
    const src = photoSrc(piece.garmentThumbnail || piece.garmentPhoto);
    return `<button class="finish-import-item" type="button" data-finish-piece="${index}" aria-label="Open piece ${index + 1} details">
      ${src ? `<img src="${esc(src)}" alt="">` : '<span class="finish-photo-empty">No photo</span>'}
      <span>Piece ${index + 1}</span>
    </button>`;
  }).join('');
}

export function renderImportOverlay() {
  const overlay = document.getElementById('importOverlay');
  if (!state.importOverlayOpen || state.view !== 'add') {
    overlay.hidden = true;
    return;
  }

  overlay.hidden = false;
  const hideChrome = !state.importIntroDismissed || state.finishOverviewOpen;
  ['importDotRow', 'importCounter', 'jumpToUnfinishedBtn', 'finishImportBtn', 'saveAndCloseImportBtn']
    .forEach(id => { document.getElementById(id).hidden = hideChrome; });

  const intro = document.getElementById('importIntro');
  const content = document.getElementById('importContent');
  const finish = document.getElementById('importFinish');
  if (!state.importIntroDismissed) {
    intro.hidden = false;
    content.hidden = true;
    finish.hidden = true;
    return;
  }

  intro.hidden = true;
  content.hidden = state.finishOverviewOpen;
  finish.hidden = !state.finishOverviewOpen;
  if (!state.importPieces.length) state.importPieces = [createImportPiece()];
  state.importCurrentIndex = Math.min(state.importCurrentIndex, state.importPieces.length - 1);

  const pieces = state.importPieces;
  const dotRow = document.getElementById('importDotRow');
  dotRow.innerHTML = pieces.map((piece, index) => {
    const active = index === state.importCurrentIndex ? ' is-active' : '';
    const status = `${piece.category ? 'category set' : 'category missing'}, ${piece.fabric ? 'fabric set' : 'fabric missing'}`;
    return `<button class="import-dot ${pieceLevel(piece)}${active}" data-import-index="${index}" type="button" aria-label="Piece ${index + 1}, ${status}"></button>`;
  }).join('') + `<button class="import-dot add-dot" type="button" data-import-index="${pieces.length}" aria-label="Add new piece">+</button>`;
  dotRow.querySelector('.is-active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.getElementById('importCounter').textContent = `Piece ${state.importCurrentIndex + 1} of ${pieces.length}`;
  document.getElementById('jumpToUnfinishedBtn').disabled = !pieces.some(isUnfinished);

  if (state.finishOverviewOpen) {
    renderFinishOverview(pieces);
    return;
  }

  const current = getImportCurrentPiece();
  if (!current) return;
  document.querySelectorAll('.import-tab').forEach(button => button.classList.toggle('is-active', button.dataset.importTab === state.importTab));
  document.getElementById('importTabBody').innerHTML = state.importTab === 'photos'
    ? renderPhotosTab(current)
    : renderDetailsTab(current, pieces[state.importCurrentIndex - 1]);
}

// ---- Single-piece form with photo queue ------------------------------------

export function renderQueueState() {
  const queue = state.photoQueue;
  const current = queue[state.queueIndex];
  const form = document.getElementById('savePieceForm');
  const queueTitle = document.getElementById('queueTitle');
  const queueCounter = document.getElementById('queueCounter');
  const progressBar = document.getElementById('queueProgress');
  const previewWrap = document.getElementById('queuedPreviewWrap');

  if (!queue.length) {
    queueTitle.textContent = 'Capture all garments';
    queueCounter.textContent = '0 of 0';
    progressBar.style.width = '0%';
    previewWrap.hidden = true;
    form.reset();
    return;
  }

  const position = state.queueIndex + 1;
  queueTitle.textContent = `Review item ${position} of ${queue.length}`;
  queueCounter.textContent = `${position} of ${queue.length}`;
  progressBar.style.width = `${(position / queue.length) * 100}%`;
  previewWrap.hidden = false;
  document.getElementById('queuedPreviewImage').src = photoSrc(current.photo);
  document.getElementById('queuedPreviewText').textContent = current.fileName || `Garment ${position}`;

  form.querySelector('[name="name"]').value = `Garment ${position}`;
  form.querySelector('[name="category"]').value = 'tops';
  form.querySelector('[name="fabric"]').value = 'cotton';
  form.querySelector('[name="yearAcquired"]').value = new Date().getFullYear();
}

function readPieceForm(form) {
  const value = name => form.querySelector(`[name="${name}"]`).value;
  const checked = name => Array.from(form.querySelectorAll(`[name="${name}"]:checked`)).map(box => box.value);
  return {
    name: value('name').trim() || 'Untitled piece',
    category: value('category'),
    fabric: value('fabric'),
    colors: [value('color')],
    seasons: checked('seasons'),
    activities: checked('activities'),
    brand: value('brand').trim(),
    size_label: value('sizeLabel').trim(),
    year_acquired: Number(value('yearAcquired')) || new Date().getFullYear(),
    source: value('source'),
    condition: value('condition'),
    fit_feedback: value('fitFeedback'),
    note: value('note').trim()
  };
}

function onSavePiece(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = readPieceForm(form);
  const photo = state.photoQueue[state.queueIndex]?.photo || '';
  const existing = form.dataset.id ? state.items.find(piece => piece.id === form.dataset.id) : null;
  if (existing) {
    Object.assign(existing, fields, photo ? { photo } : {});
  } else {
    state.items.unshift(createItem({ ...fields, photo }));
  }
  saveItems();

  if (state.photoQueue.length) {
    state.photoQueue.splice(state.queueIndex, 1);
    if (state.photoQueue.length) {
      state.queueIndex = Math.min(state.queueIndex, state.photoQueue.length - 1);
      form.reset();
      renderQueueState();
      return;
    }
  }

  state.photoQueue = [];
  state.queueIndex = 0;
  form.reset();
  delete form.dataset.id;
  renderAll();
}

async function onPhotoBatch(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  if (!files.length) return;

  const userId = getUserId();
  const prepared = [];
  for (const file of files) {
    const dataUrl = await prepareImage(file, 1200);
    prepared.push({ id: createId('queued'), photo: await storePhoto(userId, dataUrl), fileName: file.name });
  }

  if (state.replacingQueuedPhotoId) {
    const index = state.photoQueue.findIndex(item => item.id === state.replacingQueuedPhotoId);
    if (index >= 0) state.photoQueue[index] = prepared[0];
    state.replacingQueuedPhotoId = null;
    renderQueueState();
    return;
  }

  state.photoQueue = prepared;
  state.queueIndex = 0;
  state.importPieces = prepared.map(photo => ({ ...createImportPiece(), garmentPhoto: photo.photo }));
  state.importCurrentIndex = 0;
  state.importTab = 'photos';
  state.importIntroDismissed = false;
  openImportOverlay();
  renderQueueState();
}

function onFinishImport() {
  const finished = state.importPieces.filter(piece => piece.category);
  finished.forEach(piece => {
    if (piece.itemId && state.items.some(item => item.id === piece.itemId)) return;
    const item = itemFromImportPiece(piece);
    piece.itemId = item.id;
    state.items.unshift(item);
  });
  saveItems();
  state.importPieces = state.importPieces.filter(piece => !piece.itemId);
  persistDraft();
  state.finishOverviewOpen = false;
  closeImportOverlay();
  renderAll();
}

async function onImportPhoto(event) {
  const [file] = Array.from(event.target.files || []);
  event.target.value = '';
  if (!file) return;
  const role = event.target.dataset.role || 'garment';
  const current = getImportCurrentPiece();
  if (!current) return;
  const status = document.getElementById('importStatus');
  if (status) status.textContent = 'Uploading photo...';
  const dataUrl = await prepareImage(file, 1200);
  const previous = current[`${role}Photo`];
  current[`${role}Photo`] = await storePhoto(getUserId(), dataUrl);
  delete current[`${role}Thumbnail`];
  if (previous && previous !== current[`${role}Photo`]) removePhotos([previous]);
  persistDraft();
  if (role === 'label') moveToNextImportPiece();
  renderImportOverlay();
}

const IMPORT_FIELDS = {
  importCategory: 'category',
  importFabric: 'fabric',
  importColor: 'color',
  importName: 'name',
  importBrand: 'brand',
  importSizeLabel: 'sizeLabel',
  importSource: 'source',
  importCondition: 'condition',
  importFit: 'fitFeedback',
  importNote: 'note'
};

function onImportFieldInput(event) {
  const current = getImportCurrentPiece();
  if (!current) return;
  const field = event.target.name;
  if (IMPORT_FIELDS[field]) current[IMPORT_FIELDS[field]] = event.target.value;
  if (field === 'importYear') current.yearAcquired = Number(event.target.value) || new Date().getFullYear();
  if (field === 'importSeasons') current.seasons = Array.from(event.target.selectedOptions).map(option => option.value);
  if (field === 'importActivities') current.activities = Array.from(event.target.selectedOptions).map(option => option.value);
  persistDraft();
  updateImportDots();
}

function onOverlayClick(event) {
  if (event.target === event.currentTarget) {
    closeImportOverlay();
    return;
  }

  const tab = event.target.closest('[data-import-tab]');
  if (tab) {
    state.importTab = tab.dataset.importTab;
    renderImportOverlay();
    return;
  }

  const dot = event.target.closest('[data-import-index]');
  if (dot) {
    const index = Number(dot.dataset.importIndex);
    if (index >= state.importPieces.length) {
      state.importPieces.push(createImportPiece());
      state.importCurrentIndex = state.importPieces.length - 1;
      state.importTab = 'photos';
    } else {
      state.importCurrentIndex = index;
    }
    renderImportOverlay();
    return;
  }

  if (event.target.closest('#jumpToUnfinishedBtn')) {
    const index = state.importPieces.findIndex(isUnfinished);
    if (index >= 0) {
      state.importCurrentIndex = index;
      state.importTab = 'details';
      state.finishOverviewOpen = false;
      renderImportOverlay();
    }
    return;
  }

  const deletePhoto = event.target.closest('[data-photo-delete]');
  if (deletePhoto) {
    queuePhotoDelete(deletePhoto.dataset.photoDelete);
    return;
  }

  const finishPiece = event.target.closest('[data-finish-piece]');
  if (finishPiece) {
    state.importCurrentIndex = Number(finishPiece.dataset.finishPiece);
    state.importTab = 'details';
    state.finishOverviewOpen = false;
    renderImportOverlay();
    return;
  }

  if (event.target.closest('[data-same-as-previous]')) {
    const current = getImportCurrentPiece();
    const previous = state.importPieces[state.importCurrentIndex - 1];
    if (current && previous?.fabric) {
      current.fabric = previous.fabric;
      persistDraft();
      renderImportOverlay();
    }
    return;
  }

  const toggle = event.target.closest('#toggleMoreDetailsBtn');
  if (toggle) {
    const current = getImportCurrentPiece();
    const optionalFields = document.getElementById('optionalImportDetails');
    optionalFields.hidden = !optionalFields.hidden;
    toggle.setAttribute('aria-expanded', String(!optionalFields.hidden));
    toggle.textContent = optionalFields.hidden ? 'Add more details' : 'Hide extra details';
    if (current) current.moreDetailsOpen = !optionalFields.hidden;
    persistDraft();
    return;
  }

  const photoAction = event.target.closest('[data-photo-role]');
  if (photoAction) {
    const role = photoAction.dataset.photoRole;
    if (role === 'skip-label') {
      const current = getImportCurrentPiece();
      if (current) {
        removePhotos([current.labelPhoto]);
        current.labelPhoto = '';
        delete current.labelThumbnail;
      }
      persistDraft();
      if (current?.garmentPhoto) moveToNextImportPiece();
      renderImportOverlay();
      return;
    }
    const input = document.getElementById('importPhotoInput');
    input.dataset.role = role;
    input.click();
  }
}

function dismissImportIntro() {
  state.importIntroDismissed = true;
  saveSettings();
}

export function bindImport() {
  document.getElementById('savePieceForm').addEventListener('submit', onSavePiece);
  document.getElementById('photoBatchInput').addEventListener('change', onPhotoBatch);
  document.getElementById('importPhotoInput').addEventListener('change', onImportPhoto);
  document.getElementById('importOverlay').addEventListener('click', onOverlayClick);
  document.getElementById('importTabBody').addEventListener('input', onImportFieldInput);

  document.getElementById('uploadClosetBtn').addEventListener('click', openImportOverlay);
  document.getElementById('continueImportBtn').addEventListener('click', openImportOverlay);
  document.getElementById('closeImportOverlay').addEventListener('click', closeImportOverlay);
  document.getElementById('saveAndCloseImportBtn').addEventListener('click', closeImportOverlay);
  document.getElementById('doneImportBtn').addEventListener('click', onFinishImport);

  document.getElementById('removeQueuedPhotoBtn').addEventListener('click', () => {
    if (!state.photoQueue.length) return;
    state.photoQueue.splice(state.queueIndex, 1);
    state.queueIndex = Math.max(0, Math.min(state.queueIndex, state.photoQueue.length - 1));
    renderQueueState();
  });

  document.getElementById('retakeQueuedPhotoBtn').addEventListener('click', () => {
    if (!state.photoQueue.length) return;
    state.replacingQueuedPhotoId = state.photoQueue[state.queueIndex]?.id || null;
    document.getElementById('photoBatchInput').click();
  });

  document.getElementById('startImportBtn').addEventListener('click', () => {
    dismissImportIntro();
    openImportOverlay();
  });

  document.getElementById('dismissImportIntroBtn').addEventListener('click', () => {
    dismissImportIntro();
    renderImportOverlay();
  });

  document.getElementById('finishImportBtn').addEventListener('click', () => {
    state.finishOverviewOpen = true;
    renderImportOverlay();
  });

  document.getElementById('finishLaterBtn').addEventListener('click', () => {
    state.finishOverviewOpen = false;
    closeImportOverlay();
  });

  document.getElementById('toast').addEventListener('click', event => {
    if (event.target.closest('#undoPhotoDeleteBtn')) undoPhotoDelete();
  });
}
