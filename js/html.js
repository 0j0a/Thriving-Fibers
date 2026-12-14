// Helpers for building HTML strings safely. Every value that comes from the
// user (names, notes, brands) or from storage must pass through esc() before
// it is placed in markup, and colours through safeColor() before they reach
// a style attribute.

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const COLOR_PATTERN = /^#[0-9a-f]{3,8}$/i;

export function esc(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, char => ESCAPES[char]);
}

export function safeColor(value, fallback = '#d8f04f') {
  return typeof value === 'string' && COLOR_PATTERN.test(value) ? value : fallback;
}

export function humanize(value) {
  return value ? String(value).replaceAll('_', ' ') : '';
}
