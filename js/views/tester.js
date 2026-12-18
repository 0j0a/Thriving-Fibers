// Test-version extras: the welcome screen shown on first sign-in and the
// feedback form. Feedback is stored in the Supabase "feedback" table.

import { state } from '../state.js';
import { saveSettings, sendFeedback } from '../store.js';
import { esc } from '../html.js';

const APP_VERSION = 'test-2026-12';
const VIEW_NAMES = {
  closet: 'Closet',
  wornToday: 'Worn today',
  deservesLove: 'Deserves love',
  add: 'Add pieces',
  settings: 'Settings'
};
const FEEDBACK_KINDS = [
  ['bug', 'Something is broken'],
  ['confusing', 'Something is confusing'],
  ['idea', 'An idea or wish'],
  ['other', 'Something else']
];
const MAX_MESSAGE = 2000;

let feedbackDraft = { kind: 'bug', message: '' };
let lastFocus = null;

function dialog() {
  return document.getElementById('testerDialog');
}

function open(html, focusSelector) {
  const element = dialog();
  lastFocus = document.activeElement;
  element.innerHTML = `<div class="detail-card__panel tester-dialog">${html}</div>`;
  element.hidden = false;
  // Keep the panel scrolled to the top so long text is read from the start.
  element.querySelector(focusSelector)?.focus({ preventScroll: true });
  element.querySelector('.detail-card__panel').scrollTop = 0;
}

export function closeTesterDialog() {
  const element = dialog();
  if (element.hidden) return false;
  if (element.querySelector('[data-welcome]')) markWelcomeSeen();
  element.hidden = true;
  element.innerHTML = '';
  lastFocus?.focus?.();
  return true;
}

function markWelcomeSeen() {
  if (state.welcomeSeen) return;
  state.welcomeSeen = true;
  saveSettings();
}

// ---- Welcome -------------------------------------------------------------

export function openWelcome() {
  open(`
    <button class="detail-card__close ghost-button" type="button" data-close-tester aria-label="Close">×</button>
    <div data-welcome>
      <p class="eyebrow text-uppercase">Test version</p>
      <h2 id="testerDialogTitle">Welcome to the Thri-Fi test</h2>
      <p>Thri-Fi is a quiet place to keep track of the clothes you own, notice what you actually wear, and care for pieces before you pass them on. Not to own less for the sake of it, but to be happy with what you have.</p>

      <h3>What to try</h3>
      <ul>
        <li>Add a few of your own pieces under <strong>Add pieces</strong>, with a photo of the garment and its label.</li>
        <li>Note what you wear with <strong>Worn today</strong>, or save a whole outfit as a fit.</li>
        <li>Look at <strong>Pieces that deserve love</strong> for things that need a repair or have not been worn in a while.</li>
        <li>Remove a piece and note where it went. You will find it under Settings.</li>
      </ul>

      <h3>Good to know</h3>
      <ul>
        <li>This is a test version. Things can break or change, and in rare cases data can be lost.</li>
        <li>Your closet starts with a few example pieces. Remove them whenever you like.</li>
        <li>Your closet is private. Only you can see your pieces and photos.</li>
      </ul>

      <h3>Tell us what you think</h3>
      <p>Tap <strong>Feedback</strong> at the top of any screen: when something breaks, confuses you, or when you wish it did something else. Small things count too.</p>

      <div class="detail-actions">
        <button class="secondary-button" type="button" data-open-feedback>Give feedback</button>
        <button class="primary-button" type="button" data-close-tester>Start exploring</button>
      </div>
    </div>
  `, '[data-close-tester].primary-button');
}

export function maybeShowWelcome() {
  if (!state.welcomeSeen) openWelcome();
}

// ---- Feedback ------------------------------------------------------------

function feedbackContext(fromView) {
  return {
    view: VIEW_NAMES[fromView] || fromView || null,
    user_agent: navigator.userAgent.slice(0, 500),
    screen_size: `${window.innerWidth}x${window.innerHeight}`,
    app_version: APP_VERSION
  };
}

export function openFeedback() {
  if (!dialog().hidden && dialog().querySelector('[data-welcome]')) markWelcomeSeen();
  const fromView = state.view;
  open(`
    <button class="detail-card__close ghost-button" type="button" data-close-tester aria-label="Close feedback">×</button>
    <p class="eyebrow text-uppercase">Test version</p>
    <h2 id="testerDialogTitle">Share feedback</h2>
    <p>What happened, what did you expect, or what would you like? Every bit helps.</p>
    <form class="feedback-form" data-feedback-form data-from-view="${esc(fromView)}">
      <fieldset class="feedback-kinds">
        <legend>What is it about?</legend>
        ${FEEDBACK_KINDS.map(([value, label]) => `
          <label class="feedback-kind"><input type="radio" name="kind" value="${value}" ${feedbackDraft.kind === value ? 'checked' : ''}> ${label}</label>
        `).join('')}
      </fieldset>
      <label class="field-inline full-width">
        <span>Your feedback</span>
        <textarea name="message" rows="5" maxlength="${MAX_MESSAGE}" required placeholder="For example: I tapped Worn today but nothing changed.">${esc(feedbackDraft.message)}</textarea>
      </label>
      <p class="feedback-note">We also send the screen you were on (${esc(VIEW_NAMES[fromView] || fromView)}), your device and browser, so we can find the problem. Feedback is linked to your account.</p>
      <p class="feedback-error" role="alert" hidden></p>
      <div class="detail-actions">
        <button class="secondary-button" type="button" data-close-tester>Cancel</button>
        <button class="primary-button" type="submit">Send feedback</button>
      </div>
    </form>
  `, 'textarea[name="message"]');
}

function showThanks() {
  open(`
    <button class="detail-card__close ghost-button" type="button" data-close-tester aria-label="Close">×</button>
    <p class="eyebrow text-uppercase">Test version</p>
    <h2 id="testerDialogTitle">Thank you!</h2>
    <p>Your feedback has been sent. It really helps to make Thri-Fi better.</p>
    <div class="detail-actions">
      <button class="secondary-button" type="button" data-open-feedback>Send more</button>
      <button class="primary-button" type="button" data-close-tester>Close</button>
    </div>
  `, '.primary-button');
}

async function onSubmit(form) {
  const message = form.elements.message.value.trim();
  const kind = form.elements.kind.value || 'other';
  const error = form.querySelector('.feedback-error');
  const submit = form.querySelector('[type="submit"]');
  if (!message) {
    error.textContent = 'Write a few words first.';
    error.hidden = false;
    form.elements.message.focus();
    return;
  }
  submit.disabled = true;
  submit.textContent = 'Sending…';
  error.hidden = true;
  try {
    await sendFeedback({ kind, message, context: feedbackContext(form.dataset.fromView) });
    feedbackDraft = { kind: 'bug', message: '' };
    showThanks();
  } catch (sendError) {
    console.warn('Could not send feedback', sendError);
    error.textContent = navigator.onLine
      ? 'Could not send your feedback right now. Your text is kept; please try again in a moment.'
      : 'You seem to be offline. Your text is kept; send it again when you are back online.';
    error.hidden = false;
    submit.disabled = false;
    submit.textContent = 'Send feedback';
  }
}

export function bindTester() {
  document.addEventListener('click', event => {
    if (event.target.closest('[data-open-feedback]')) {
      openFeedback();
      return;
    }
    if (event.target.closest('[data-open-welcome]')) openWelcome();
  });

  const element = dialog();
  element.addEventListener('click', event => {
    if (event.target === element || event.target.closest('[data-close-tester]')) closeTesterDialog();
  });

  element.addEventListener('input', event => {
    const form = event.target.closest('[data-feedback-form]');
    if (!form) return;
    feedbackDraft = { kind: form.elements.kind.value || 'other', message: form.elements.message.value };
  });

  element.addEventListener('submit', event => {
    const form = event.target.closest('[data-feedback-form]');
    if (!form) return;
    event.preventDefault();
    onSubmit(form);
  });
}
