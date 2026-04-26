import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyFilter, normalizeLevel } from '../sidepanel/filter.js';

const f = (id, important) => ({ id, important, time: '', type: 0, content: '', title: '', sourceLink: '' });

test('applyFilter: all returns same array semantics', () => {
  const arr = [f('1', 0), f('2', 1), f('3', 2)];
  assert.deepEqual(applyFilter(arr, 'all'), arr);
});

test('applyFilter: level 1 keeps important >= 1', () => {
  const arr = [f('1', 0), f('2', 1), f('3', 2)];
  const out = applyFilter(arr, '1');
  assert.deepEqual(out.map((x) => x.id), ['2', '3']);
});

test('applyFilter: level 2 keeps important >= 2', () => {
  const arr = [f('1', 0), f('2', 1), f('3', 2), f('4', 3)];
  const out = applyFilter(arr, '2');
  assert.deepEqual(out.map((x) => x.id), ['3', '4']);
});

test('applyFilter: empty array', () => {
  assert.deepEqual(applyFilter([], '2'), []);
});

test('applyFilter: non-array safe default', () => {
  assert.deepEqual(applyFilter(null, '1'), []);
  assert.deepEqual(applyFilter(undefined, 'all'), []);
});

test('applyFilter: tolerates string important', () => {
  const arr = [{ ...f('x'), important: '2' }];
  assert.equal(applyFilter(arr, '2').length, 1);
});

test('applyFilter: returns new array (immutability)', () => {
  const arr = [f('1', 0)];
  const out = applyFilter(arr, '1');
  assert.notEqual(out, arr);
});

test('applyFilter: all also returns new array', () => {
  const arr = [f('1', 0)];
  const out = applyFilter(arr, 'all');
  assert.notEqual(out, arr);
  assert.deepEqual(out, arr);
});

test('normalizeLevel: maps unknown to all', () => {
  assert.equal(normalizeLevel('all'), 'all');
  assert.equal(normalizeLevel('1'), '1');
  assert.equal(normalizeLevel('2'), '2');
  assert.equal(normalizeLevel(''), 'all');
  assert.equal(normalizeLevel(undefined), 'all');
  assert.equal(normalizeLevel(3), 'all');
});
