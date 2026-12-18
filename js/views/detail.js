// The garment detail card and the three-step "leaving my closet" flow.

import { state, findItem } from '../state.js';
import { saveItems } from '../store.js';
import { esc, safeColor, humanize } from '../html.js';
import { getLocalDateString, localDateDaysAgo } from '../dates.js';
import { logWornItems } from '../actions.js';
import { renderAll } from '../render.js';

const REASON_OPTIONS = [
  ['doesnt_fit', "Doesn't fit"],
  ['worn_out', 'Worn out or damaged'],
  ['not_me', 'Not really me'],
  ['dont_wear', "Don't wear it"],
  ['replaced', 'Replaced it'],
  ['other', 'Other']
];
const DESTINATION_OPTIONS = [
  ['donate', 'Donate'],
  ['sell', 'Sell'],
  ['give', 'Give to someone'],
  ['swap', 'Swap'],
  ['recycle', 'Textile recycling'],
  ['repurpose', 'Repurpose'],
  ['throw_away', 'Throw away'],
  ['undecided', 'Not decided yet']
];

function detailCard() {
  return document.getElementById('detailCard');
}

function renderItemDetail(item) {
  return `
    <div class="detail-card__panel">
      <button class="detail-card__close ghost-button" type="button" data-close-detail aria-label="Close item details">×</button>
      <div class="detail-card__top">
        <div class="detail-card__photo" style="background:${safeColor(item.colors?.[0])}"></div>
        <div>
          <p class="eyebrow text-uppercase">${esc(item.category)}</p>
          <h3 id="detailTitle">${esc(item.name)}</h3>
          <p>${esc(item.fabric)} · ${esc(item.brand || 'No brand noted')}</p>
        </div>
      </div>
      <dl class="detail-list">
        <div><dt>Year acquired</dt><dd>${esc(item.year_acquired)}</dd></div>
        <div><dt>Source</dt><dd>${esc(item.source)}</dd></div>
        <div><dt>Fit</dt><dd>${esc(humanize(item.fit_feedback))}</dd></div>
        <div><dt>Condition</dt><dd>${esc(humanize(item.condition))}</dd></div>
      </dl>
      <div class="detail-actions">
        <button class="secondary" type="button" data-worn-today="${esc(item.id)}">Worn today</button>
        <button class="secondary" type="button" data-worn-yesterday="${esc(item.id)}">Worn yesterday</button>
        <button class="danger-button" type="button" data-remove-item="${esc(item.id)}">Remove garment</button>
      </div>
    </div>
  `;
}

function renderOptions(options, selected) {
  return options.map(([value, label]) => `<option value="${value}" ${selected === value ? 'selected' : ''}>${label}</option>`).join('');
}

function renderItemRemovalPrompt(item, step, draft) {
  const id = esc(item.id);
  let stepContent = '';
  if (step === 'reason') {
    stepContent = `
      <h3>What's the reason?</h3>
      <label class="field-inline">
        <span>Reason (optional)</span>
        <select name="leftReason">
          <option value="">Choose a reason or skip</option>
          ${renderOptions(REASON_OPTIONS, draft.left_reason)}
        </select>
      </label>
      <div class="detail-actions">
        <button class="secondary-button" type="button" data-cancel-removal="${id}">Keep garment</button>
        <button class="secondary-button" type="button" data-leave-step="destination" data-skip-step="true">Skip</button>
        <button class="primary-button" type="button" data-leave-step="destination">Next</button>
      </div>
    `;
  } else if (step === 'destination') {
    stepContent = `
      <h3>What will happen to it?</h3>
      <label class="field-inline">
        <span>Destination (optional)</span>
        <select name="leftDestination">
          <option value="">Choose a destination or skip</option>
          ${renderOptions(DESTINATION_OPTIONS, draft.left_destination)}
        </select>
      </label>
      <div class="detail-actions">
        <button class="secondary-button" type="button" data-cancel-removal="${id}">Keep garment</button>
        <button class="secondary-button" type="button" data-leave-step="note" data-skip-step="true">Skip</button>
        <button class="primary-button" type="button" data-leave-step="note">Next</button>
      </div>
    `;
  } else {
    stepContent = `
      <h3>Anything you'd like to note?</h3>
      <label class="field-inline">
        <span>Note (optional)</span>
        <textarea name="leftNote" rows="3" placeholder="A small memory or detail">${esc(draft.left_note)}</textarea>
      </label>
      <div class="detail-actions">
        <button class="secondary-button" type="button" data-cancel-removal="${id}">Keep garment</button>
        <button class="primary-button" type="submit">Move to history</button>
      </div>
    `;
  }

  return `
    <div class="detail-card__panel">
      <button class="detail-card__close ghost-button" type="button" data-close-detail aria-label="Close leaving flow">×</button>
      <p class="eyebrow text-uppercase">Leaving my closet · ${esc(item.name)}</p>
      <form class="removal-reason-form" data-leave-item-form="${id}" data-step="${step}">
        ${stepContent}
      </form>
    </div>
  `;
}

export function openItemDetail(item) {
  const detail = detailCard();
  detail.innerHTML = renderItemDetail(item);
  detail.hidden = false;
  detail.querySelector('[data-close-detail]').focus();
}

export function startRemoval(item) {
  state.leavingDraft = { itemId: item.id, left_reason: null, left_destination: null, left_note: '' };
  const detail = detailCard();
  detail.innerHTML = renderItemRemovalPrompt(item, 'reason', state.leavingDraft);
  detail.hidden = false;
  detail.querySelector('[name="leftReason"]').focus();
}

export function closeDetail() {
  state.leavingDraft = null;
  detailCard().hidden = true;
}

function showStep(item, step) {
  const detail = detailCard();
  detail.innerHTML = renderItemRemovalPrompt(item, step, state.leavingDraft);
  if (step === 'note') detail.querySelector('[name="leftNote"]').focus();
}

export function bindDetail() {
  const detail = detailCard();

  detail.addEventListener('click', event => {
    if (event.target === detail || event.target.closest('[data-close-detail]')) {
      closeDetail();
      return;
    }

    const removeButton = event.target.closest('[data-remove-item]');
    if (removeButton) {
      const item = findItem(removeButton.dataset.removeItem);
      if (item) startRemoval(item);
      return;
    }

    const cancelRemoval = event.target.closest('[data-cancel-removal]');
    if (cancelRemoval) {
      const item = findItem(cancelRemoval.dataset.cancelRemoval);
      state.leavingDraft = null;
      if (item) detail.innerHTML = renderItemDetail(item);
      return;
    }

    const leaveStep = event.target.closest('[data-leave-step]');
    if (leaveStep) {
      const form = leaveStep.closest('[data-leave-item-form]');
      const item = findItem(form?.dataset.leaveItemForm);
      const draft = state.leavingDraft;
      if (!item || !draft || draft.itemId !== item.id) return;
      const skip = Boolean(leaveStep.dataset.skipStep);
      if (form.dataset.step === 'reason') {
        draft.left_reason = skip ? null : form.elements.leftReason.value || null;
        showStep(item, 'destination');
      } else if (form.dataset.step === 'destination') {
        draft.left_destination = skip ? null : form.elements.leftDestination.value || null;
        showStep(item, 'note');
      }
      return;
    }

    const wornToday = event.target.closest('[data-worn-today]');
    const wornYesterday = event.target.closest('[data-worn-yesterday]');
    if (wornToday) logWornItems([wornToday.dataset.wornToday], getLocalDateString());
    if (wornYesterday) logWornItems([wornYesterday.dataset.wornYesterday], localDateDaysAgo(1));
  });

  detail.addEventListener('submit', event => {
    const form = event.target.closest('[data-leave-item-form]');
    if (!form) return;
    event.preventDefault();
    const item = findItem(form.dataset.leaveItemForm);
    const draft = state.leavingDraft;
    if (!item || !draft || draft.itemId !== item.id) return;
    if (form.dataset.step === 'reason') {
      draft.left_reason = form.elements.leftReason.value || null;
      showStep(item, 'destination');
      return;
    }
    if (form.dataset.step === 'destination') {
      draft.left_destination = form.elements.leftDestination.value || null;
      showStep(item, 'note');
      return;
    }
    item.left_reason = draft.left_reason;
    item.left_destination = draft.left_destination;
    item.left_note = form.elements.leftNote.value.trim();
    item.status = 'left_closet';
    item.left_on = getLocalDateString();
    saveItems();
    closeDetail();
    renderAll();
  });
}
