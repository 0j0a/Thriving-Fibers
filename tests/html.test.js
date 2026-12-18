import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, safeColor, humanize } from '../js/html.js';

test('esc neutralises markup in user text', () => {
  assert.equal(esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(esc("Tom's & Co"), 'Tom&#39;s &amp; Co');
  assert.equal(esc(null), '');
  assert.equal(esc(2024), '2024');
});

test('safeColor only lets hex colours through', () => {
  assert.equal(safeColor('#a1b2c3'), '#a1b2c3');
  assert.equal(safeColor('red;background:url(x)'), '#d8f04f');
  assert.equal(safeColor(undefined, '#000'), '#000');
});

test('humanize replaces every underscore', () => {
  assert.equal(humanize('not_really_me'), 'not really me');
  assert.equal(humanize(null), '');
});
