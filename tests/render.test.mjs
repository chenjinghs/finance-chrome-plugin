import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortTime, shouldAutoScroll } from '../sidepanel/render.js';

test('shortTime: parses HH:MM from full timestamp', () => {
  assert.equal(shortTime('2026-04-25 20:19:31'), '20:19');
});

test('shortTime: handles missing input', () => {
  assert.equal(shortTime(''), '--:--');
  assert.equal(shortTime(undefined), '--:--');
});

test('shortTime: handles malformed input', () => {
  assert.equal(shortTime('not a time'), '--:--');
});

test('shouldAutoScroll: at top', () => {
  assert.equal(shouldAutoScroll(0), true);
  assert.equal(shouldAutoScroll(8), true);
});

test('shouldAutoScroll: scrolled away', () => {
  assert.equal(shouldAutoScroll(9), false);
  assert.equal(shouldAutoScroll(500), false);
});
