import assert from 'node:assert/strict';
import test from 'node:test';
import type {ChapterScan} from './chapter-hit-scan.ts';
import type {ComparisonEntry} from './comparison-overview.ts';
import {buildScanList} from './scan-list.ts';
import {buildPinReview, planPinReview, type ReviewFilter, type ReviewRow} from './scan-pin-review.ts';
import {liveLabels, reviewNavigation, reviewPageSize, type LiveFilter} from './scan-review-navigation.ts';

function row(order: number, status: ReviewRow['snapshot']['status'] = 'error',
  now: ReviewRow['now'] = 'error', attempts = 1, id = String(order)): ReviewRow {
  return {
    snapshot: {id, order, status, attempts: 1, kind: 'pending', before: '同名', after: '同名', reason: '当时'},
    now, attempts, reason: '现在',
  };
}

test('each snapshot filter intersects independently with each live filter, retaining original numbers', () => {
  const rows = [
    row(1), row(2, 'error', 'error', 2), row(3, 'error', 'matched', 2),
    row(4, 'unprocessed', 'pending'), row(5, 'unprocessed', 'ineligible', 3),
    row(6, 'omitted', 'context', 2), row(7, 'omitted', 'error', 2),
    row(8, 'matched', 'matched'), row(9, 'context', 'context'), row(10, 'ineligible', 'ineligible'),
    row(11, 'omitted', 'missing'), row(12, 'error', 'error', 0),
  ];
  const all = rows.map(r => r.snapshot.order);
  const historical: Record<ReviewFilter, number[]> = {
    all, error: [1, 2, 3, 12], unprocessed: [4, 5], omitted: [6, 7, 11], completed: [8, 9], ineligible: [10],
  };
  const current: Record<LiveFilter, number[]> = {
    all, remaining: [1, 2, 4, 7, 12], completed: [3, 6, 8, 9], ineligible: [5, 10], changed: [2, 3, 5, 6, 7],
  };
  assert.deepEqual(liveLabels, {
    all: '全部当前状态', remaining: '当前待处理', completed: '当前已核对', ineligible: '当前不适用', changed: '此后已再核对',
  });
  assert.equal(reviewPageSize, 8);
  for (const filter of Object.keys(historical) as ReviewFilter[]) {
    for (const live of Object.keys(current) as LiveFilter[]) {
      const nav = reviewNavigation(rows, filter, live);
      assert.deepEqual(nav.rows.map(r => r.snapshot.order), historical[filter].filter(i => current[live].includes(i)));
      assert.equal(nav.target, undefined);
      assert.equal(nav.page, 0);
    }
  }
});

test('previous and next move across page boundaries without wrapping, using the intersection index', () => {
  const rows = Array.from({length: 80}, (_, i) =>
    row(i + 1, i % 2 === 0 ? 'error' : 'omitted', 'error', i % 4 < 2 ? 2 : 1));
  const nav = (id: string) => reviewNavigation(rows, 'error', 'changed', id);
  const eighth = nav('29');
  assert.equal(eighth.rows.length, 20);
  assert.equal(eighth.page, 0);
  assert.equal(eighth.selected, eighth.anchor);
  assert.equal(eighth.target, rows[28]);
  assert.equal(eighth.prev, rows[24]);
  assert.equal(eighth.next, rows[32]);
  const ninth = nav('33');
  assert.equal(ninth.page, 1);
  assert.equal(ninth.prev, rows[28]);
  assert.equal(ninth.next, rows[36]);
  assert.equal(nav('1').prev, undefined);
  assert.equal(nav('77').next, undefined);
  assert.equal(nav('77').page, 2);
});

test('a live update removes the selection but leaves the anchor, preferring next, then previous, then status', () => {
  const rows = Array.from({length: 11}, (_, i) => row(i + 1));
  const before = reviewNavigation(rows, 'error', 'remaining', '9');
  assert.equal(before.target, rows[8]);
  const updated = rows.map(r => ({...r, snapshot: {...r.snapshot}}));
  updated[8].now = 'context';
  updated[9].now = 'ineligible';
  const nav = () => reviewNavigation(updated, 'error', 'remaining', '9');
  const next = nav();
  assert.equal(next.anchor, updated[8]);
  assert.equal(next.selected, undefined);
  assert.equal(next.next, updated[10]);
  assert.equal(next.prev, updated[7]);
  assert.equal(next.target, updated[10]);
  assert.equal(next.page, 1);
  updated[10].now = 'matched';
  assert.equal(nav().next, undefined);
  assert.equal(nav().target, updated[7]);
  assert.equal(nav().page, 0);
  for (const r of updated) r.now = 'context';
  const empty = nav();
  assert.equal(empty.anchor, updated[8]);
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.target, undefined);
  assert.equal(empty.page, 0);
  assert.equal(before.selected?.now, 'error');
});

test('unavailable rows still take page slots but cannot be located or used as fallback destinations', () => {
  const rows = Array.from({length: 10}, (_, i) => row(i + 1));
  for (const i of [5, 7, 8]) rows[i].now = 'missing';
  const nav = reviewNavigation(rows, 'all', 'all', '7');
  assert.equal(nav.rows.length, 10);
  assert.equal(nav.prev, rows[4]);
  assert.equal(nav.next, rows[9]);
  assert.equal(reviewNavigation(rows, 'all', 'all', '10').page, 1);
  const missing = reviewNavigation(rows, 'all', 'all', '8');
  assert.equal(missing.anchor, undefined);
  assert.equal(missing.selected, undefined);
  assert.equal(missing.target, undefined);
  rows[6].now = 'context';
  const fallback = reviewNavigation(rows, 'all', 'remaining', '7');
  assert.equal(fallback.target, rows[9]);
  assert.equal(fallback.page, 0);
});

test('anchors use exact IDs, not titles or display numbers, and cannot escape the historical filter', () => {
  const rows = [row(1, 'error', 'error', 1, ' x '), row(2, 'omitted', 'pending', 1, 'x'),
    row(3, 'error', 'error', 1, '__proto__')];
  for (const r of rows) {
    Object.defineProperty(r, 'item', {get() { throw new Error('unexpected manuscript access'); }});
    Object.freeze(r.snapshot);
    Object.freeze(r);
  }
  Object.freeze(rows);
  const nav = reviewNavigation(rows, 'error', 'all', ' x ');
  assert.equal(nav.anchor, rows[0]);
  assert.equal(nav.next, rows[2]);
  for (const id of [undefined, 'x', '1', 'unknown']) {
    const outside = reviewNavigation(rows, 'error', 'all', id);
    assert.equal(outside.anchor, undefined);
    assert.equal(outside.selected, undefined);
    assert.equal(outside.prev, undefined);
    assert.equal(outside.next, undefined);
    assert.equal(outside.target, undefined);
    assert.equal(outside.page, 0);
  }
  assert.deepEqual(reviewNavigation([], 'all', 'all', 'x').rows, []);
});

test('a retry that still fails appears in changed and remaining; preview respects the intersection across all pages', () => {
  const snapshot = Array.from({length: 36}, (_, i) => row(i + 1, i % 2 ? 'omitted' : 'error').snapshot);
  const entries: ComparisonEntry[] = snapshot.map(({id}, index) => ({
    id, beforeIndex: index, afterIndex: index, moved: false, kinds: ['edited'],
    before: {id, title: '同名', body: '甲'}, after: {id, title: '同名', body: '乙'},
  }));
  const records = new Map<string, ChapterScan>();
  const attempts = new Map<string, number>();
  for (const {id} of snapshot) {
    records.set(id, id === '5' ? {status: 'context'} : {status: 'error', reason: '仍失败'});
    attempts.set(id, id === '1' ? 1 : 2);
  }
  const current = buildScanList(entries, records, attempts, 'all').items;
  const review = buildPinReview(snapshot, false, current, records, attempts);
  const nav = reviewNavigation(review.rows, 'error', 'changed', '3');
  assert.equal(nav.rows.length, 17);
  assert.equal(nav.selected?.now, 'error');
  assert.equal(nav.next?.now, 'context');
  assert.equal(reviewNavigation(review.rows, 'error', 'remaining', '3').selected?.now, 'error');
  const scope = planPinReview({...review, rows: nav.rows}, 'all', new Set(['35']));
  assert.equal(scope.skipped, 1);
  assert.equal(scope.available.length, 16);
  assert.deepEqual(scope.plan.items.map(item => item.id), nav.rows.filter(r => !['5', '35'].includes(r.snapshot.id))
    .map(r => r.snapshot.id));
});
