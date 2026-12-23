// Closet view: health overview, quiet check-in card, filters and the grid.

import { state, findItem } from '../state.js';
import { saveItems } from '../store.js';
import { SEGMENTS, CATEGORIES, FABRICS, SEASONS, ACTIVITIES, DEFAULT_COLOR } from '../constants.js';
import { esc, safeColor, humanize } from '../html.js';
import { getLocalDateString } from '../dates.js';
import { getActiveItems, getSegmentForItem, averageYears, filterCatalog, getDueCheckInItem } from '../domain.js';
import { showToast } from '../toast.js';
import { logWornItems } from '../actions.js';
import { openItemDetail } from './detail.js';
import { renderAll } from '../render.js';

const SEGMENT_ORDER = ['in_rotation', 'needs_care', 'rarely_worn', 'ready_to_pass_on', 'not_reviewed'];

// Pixel heart for the Closet HP bar, 7 x 6 pixels, drawn in the text colour.
const HEART_SVG = '<svg viewBox="0 0 7 6" fill="currentColor" shape-rendering="crispEdges"><path d="M1 0h2v1h1V0h2v1h1v2H6v1H5v1H4v1H3V5H2V4H1V3H0V1h1z"/></svg>';

export function renderOverview() {
  const active = getActiveItems(state.items);
  const average = averageYears(active);
  document.getElementById('overviewSentence').textContent = `Your pieces have been with you ${average.toFixed(1)} years on average.`;
  document.getElementById('overviewCard').hidden = !state.showOverview;

  // Only sections that hold pieces are drawn. Each grows with its count but
  // never gets narrower than its number, so small sections stay readable.
  const segments = SEGMENT_ORDER
    .map(key => ({
      key,
      count: active.filter(item => getSegmentForItem(item) === key).length,
      label: SEGMENTS.find(segment => segment.key === key)?.label || key
    }))
    .filter(segment => segment.count > 0);
  const strip = document.getElementById('segmentStrip');
  if (!segments.length) {
    strip.innerHTML = '<p class="health-empty">Add your first piece to see how your closet is doing.</p>';
  } else {
    const barMarkup = segments.map(({ key, count, label }) => {
      const activeClass = state.segment === key ? ' is-active' : '';
      return `
        <button class="health-segment health-segment--${key}${activeClass}" data-segment="${key}" type="button" style="flex-grow:${count}" title="${esc(label)}: ${count}" aria-label="${esc(label)}: ${count}" aria-pressed="${state.segment === key}">
          <span>${count}</span>
        </button>
      `;
    }).join('');
    const inRotation = segments.find(segment => segment.key === 'in_rotation')?.count || 0;
    const keyMarkup = segments.map(({ key, label }) =>
      `<li><span class="hp-swatch health-segment--${key}" aria-hidden="true"></span>${esc(label)}</li>`
    ).join('');
    strip.innerHTML = `
      <div class="hp-head">
        <span>Closet HP</span>
        <span title="Pieces in rotation out of all pieces">${inRotation}/${active.length}</span>
      </div>
      <div class="hp-row">
        <span class="hp-heart" aria-hidden="true">${HEART_SVG}</span>
        <div class="health-bar" role="group" aria-label="Closet health overview">${barMarkup}</div>
      </div>
      <ul class="hp-key" aria-hidden="true">${keyMarkup}</ul>
    `;
  }

  document.getElementById('showOverviewToggle').checked = state.showOverview;
  document.getElementById('frequencySetting').value = state.frequency;
}

export function renderCheckInCard() {
  const card = document.getElementById('checkInCard');
  const item = getDueCheckInItem(state.items, state.frequency);
  if (!item) {
    card.hidden = true;
    return;
  }
  const id = esc(item.id);
  card.hidden = false;
  card.innerHTML = `
    <div class="checkin-card__body">
      <p class="eyebrow text-uppercase">Quiet check-in</p>
      <h3>${esc(item.name)}</h3>
      <p>Still wear this?</p>
      <div class="checkin-actions">
        <button type="button" data-checkin="often" data-item-id="${id}">Often</button>
        <button type="button" data-checkin="sometimes" data-item-id="${id}">Sometimes</button>
        <button type="button" data-checkin="rarely" data-item-id="${id}">Rarely</button>
        <button type="button" data-checkin="not_anymore" data-item-id="${id}">Not anymore</button>
        <button type="button" data-checkin="not_now" data-item-id="${id}">Not now</button>
      </div>
    </div>
  `;
}

function renderColourGrid(grid, active) {
  const palette = {};
  active.forEach(item => {
    const color = safeColor(item.colors?.[0], DEFAULT_COLOR);
    palette[color] = (palette[color] || 0) + 1;
  });
  if (!Object.keys(palette).length) {
    grid.innerHTML = '<div class="empty-state">No colours to show yet.</div>';
    return;
  }
  grid.innerHTML = Object.entries(palette).map(([color, count]) => `
    <article class="colour-card" style="background:${color}">
      <span>${count} piece${count > 1 ? 's' : ''}</span>
      <strong>${color}</strong>
    </article>
  `).join('');
}

export function renderCatalog() {
  const grid = document.getElementById('catalogGrid');
  const active = filterCatalog(state.items, state);

  if (state.colourView) {
    renderColourGrid(grid, active);
    return;
  }

  if (!active.length) {
    grid.innerHTML = `
      <div class="empty-state">
        <h3>No pieces here yet</h3>
        <p>Add a piece and your closet will start to feel familiar.</p>
        <button class="primary-button" type="button" data-view="add">Add pieces</button>
      </div>
    `;
    return;
  }

  const currentYear = new Date().getFullYear();
  grid.innerHTML = active.map(item => {
    const color = safeColor(item.colors?.[0], DEFAULT_COLOR);
    const years = Math.max(0, currentYear - Number(item.year_acquired || currentYear));
    const statusLabel = item.usage_level ? humanize(item.usage_level) : 'not reviewed yet';
    const id = esc(item.id);
    return `
      <article class="piece-card">
        <div class="piece-photo" style="background:${color}">
          <span>${esc(item.category)}</span>
        </div>
        <div class="piece-card__body">
          <div class="piece-head">
            <h3>${esc(item.name)}</h3>
            <span class="swatch" style="background:${color}"></span>
          </div>
          <p class="meta-line">${esc(item.fabric)} · ${esc(item.brand || 'No brand yet')}</p>
          <div class="piece-foot">
            <span>${years} years</span>
            <span>${esc(statusLabel)}</span>
          </div>
          <div class="piece-actions">
            <button type="button" data-detail-id="${id}">Details</button>
            <button type="button" class="primary-button" data-worn-today="${id}">Worn today</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function renderSelect(select, values, allLabel, current) {
  select.innerHTML = ['all', ...values].map(value => `<option value="${value}">${value === 'all' ? allLabel : value}</option>`).join('');
  select.value = current;
}

export function renderFilters() {
  renderSelect(document.getElementById('categoryFilter'), CATEGORIES, 'All categories', state.category);
  renderSelect(document.getElementById('seasonFilter'), SEASONS, 'All seasons', state.season);
  renderSelect(document.getElementById('activityFilter'), ACTIVITIES, 'All activities', state.activity);
  renderSelect(document.getElementById('fabricFilter'), FABRICS, 'All fabrics', state.fabric);
}

export function bindCatalog() {
  document.getElementById('rediscoverBtn').addEventListener('click', () => {
    const active = getActiveItems(state.items);
    const chosen = active[Math.floor(Math.random() * active.length)];
    if (chosen) showToast(`${chosen.name} is ready to rediscover.`);
  });

  document.getElementById('colourModeBtn').addEventListener('click', () => {
    state.colourView = !state.colourView;
    renderCatalog();
  });

  document.getElementById('filterToggleBtn').addEventListener('click', () => {
    const panel = document.getElementById('catalogFilters');
    panel.hidden = !panel.hidden;
  });

  document.getElementById('segmentStrip').addEventListener('click', event => {
    const button = event.target.closest('[data-segment]');
    if (!button) return;
    state.segment = button.dataset.segment;
    renderCatalog();
    renderOverview();
  });

  document.getElementById('queryInput').addEventListener('input', event => {
    state.search = event.target.value.trim().toLowerCase();
    renderCatalog();
  });

  [['categoryFilter', 'category'], ['seasonFilter', 'season'], ['activityFilter', 'activity'], ['fabricFilter', 'fabric']]
    .forEach(([id, key]) => {
      document.getElementById(id).addEventListener('change', event => {
        state[key] = event.target.value;
        renderCatalog();
      });
    });

  document.getElementById('catalogGrid').addEventListener('click', event => {
    const detailButton = event.target.closest('[data-detail-id]');
    if (detailButton) {
      const item = findItem(detailButton.dataset.detailId);
      if (item) openItemDetail(item);
      return;
    }
    const wornButton = event.target.closest('[data-worn-today]');
    if (wornButton) logWornItems([wornButton.dataset.wornToday], getLocalDateString());
  });

  document.getElementById('checkInCard').addEventListener('click', event => {
    const button = event.target.closest('[data-checkin]');
    if (!button) return;
    const item = findItem(button.dataset.itemId);
    if (!item) return;
    const answer = button.dataset.checkin;
    item.last_asked_at = getLocalDateString();
    if (answer === 'not_now') {
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 7);
      item.snoozed_until = nextWeek.toISOString();
    } else {
      item.usage_level = answer;
      item.snoozed_until = null;
    }
    saveItems();
    renderAll();
  });
}
