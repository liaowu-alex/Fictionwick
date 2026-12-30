import assert from 'node:assert/strict';
import test from 'node:test';
import type {ChapterScan} from './chapter-hit-scan.ts';
import type {ComparisonEntry} from './comparison-overview.ts';
import {planBatch, sameBatch} from './scan-batch.ts';
import {compareBatches, filterChanges} from './scan-comparison.ts';
import {hiddenRows, type HiddenRow} from './scan-hidden.ts';
import {planHiddenFollowup, sameHiddenScope} from './scan-hidden-followup.ts';
import {buildScanList, type ListItem} from './scan-list.ts';
import {captureResults} from './scan-results.ts';

const ids = (items: readonly ListItem[]) => items.map(item => item.id);

function fixture(names: string[], errors: string[]) {
  const chapters: ComparisonEntry[] = names.map((id, i) => ({
    id, beforeIndex: i, afterIndex: i, moved: false, kinds: ['edited'],
    before: {id, title: '同名', get body(): string { throw new Error('read saved body'); }},
    after: {id, title: '同名', get body(): string { throw new Error('read current body'); }},
  }));
  const pending = buildScanList(chapters, new Map(), new Map(), 'all').items;
  const last = captureResults(planBatch(pending, new Set(names)), 0, new Map(), new Map());
  const records = new Map<string, ChapterScan>();
  const attempts = new Map<string, number>();
  for (const [i, id] of errors.entries()) {
    records.set(id, {status: 'error', reason: '普通核对失败'});
    attempts.set(id, i + 1);
  }
  const current = buildScanList(chapters.slice().reverse(), records, attempts, 'all').items;
  return {last, rows: hiddenRows(last.rows, current, 'all', 'outside')};
}

test('all pages use live intent and attempts in original batch order, even after an immediate stop', () => {
  const names = Array.from({length: 39}, (_, i) => String(i));
  const errors = names.filter((_, i) => i % 2 === 0);
  const {rows} = fixture(names, errors);
  const excluded = new Set(['0', '18', '38', '7', 'outside']);
  const retry = planHiddenFollowup(rows, 'error', excluded);
  assert.equal(rows.every(row => row.snapshot.status === 'unprocessed'), true);
  assert.deepEqual(ids(retry.available), errors);
  assert.deepEqual(ids(retry.plan.items), errors.filter(id => !excluded.has(id)));
  assert.deepEqual([retry.skipped, retry.plan.pending, retry.plan.errors, retry.plan.hidden], [19, 0, 17, 0]);
  assert.equal(retry.available[19].attempts, 20);
  assert.equal(retry.available[19].reason, '普通核对失败');
  const first = planHiddenFollowup(rows, 'pending', excluded);
  assert.deepEqual(ids(first.available), names.filter(id => !errors.includes(id)));
  assert.deepEqual([first.skipped, first.plan.pending, first.plan.errors, first.plan.hidden], [20, 18, 0, 0]);
  const all = planHiddenFollowup(rows, 'all', new Set());
  assert.deepEqual(ids(all.plan.items), names);
  assert.deepEqual([all.skipped, all.plan.pending, all.plan.errors], [0, 19, 20]);
  assert.deepEqual([...excluded], ['0', '18', '38', '7', 'outside']);
});

test('empty scopes and clearing all checks never expand the plan or mark manual exclusions as skipped', () => {
  const {rows} = fixture(['a', 'b'], ['a', 'b']);
  const empty = {items: [], pending: 0, errors: 0, hidden: 0};
  assert.deepEqual(planHiddenFollowup([], 'all', new Set()), {available: [], plan: empty, skipped: 0});
  assert.deepEqual(planHiddenFollowup(rows, 'pending', new Set()), {available: [], plan: empty, skipped: 2});
  const cleared = planHiddenFollowup(rows, 'error', new Set(['a', 'b']));
  assert.deepEqual(ids(cleared.available), ['a', 'b']);
  assert.deepEqual(cleared.plan, empty);
  assert.equal(cleared.skipped, 0);
  assert.deepEqual(ids(planHiddenFollowup(rows, 'error', new Set()).plan.items), ['a', 'b']);
});

test('excluded changes invalidate the preview even with an identical selected plan', () => {
  const {rows} = fixture(['a', 'b', 'c', 'd'], ['b', 'c']);
  const excluded = new Set(['b', 'c', 'new']);
  const original = planHiddenFollowup(rows, 'all', excluded);
  const [a, b, c, d] = rows;
  const replacement = fixture(['new'], ['new']).rows[0];
  for (const changed of [
    [a, c, b, d],
    [a, b, d],
    [a, b, replacement, d],
    [a, {...b, item: {...b.item, kind: 'pending' as const}}, c, d],
    [a, b, {...c, item: {...c.item, attempts: c.item.attempts + 1}}, d],
  ]) {
    const fresh = planHiddenFollowup(changed, 'all', excluded);
    assert.ok(sameBatch(original.plan, fresh.plan));
    assert.equal(sameHiddenScope(original, fresh), false);
    assert.equal(sameHiddenScope(fresh, original), false);
  }
  assert.equal(sameHiddenScope(original, {...original, skipped: 1}), false);
});

test('confirmation checks selected IDs, intent, order, attempts and counts independently of available rows', () => {
  const {rows} = fixture(['a', 'b', 'c'], ['b']);
  const preview = planHiddenFollowup(rows, 'all', new Set(['c']));
  const {plan} = preview;
  assert.ok(sameHiddenScope(preview, planHiddenFollowup(rows, 'all', new Set(['c', 'outside']))));
  assert.equal(sameHiddenScope(preview, planHiddenFollowup(rows, 'all', new Set(['a']))), false);
  const [a, b] = plan.items;
  for (const changed of [
    {...plan, items: [b, a]}, {...plan, items: [a]}, {...plan, items: [a, {...b, attempts: 9}]},
    {...plan, items: [{...a, kind: 'error' as const}, b]},
    {...plan, pending: 0}, {...plan, errors: 0}, {...plan, hidden: 1},
  ]) {
    assert.equal(sameHiddenScope(preview, {...preview, plan: changed}), false);
  }
});

test('preview data is stable across input mutation and a live retry requires a fresh preview', () => {
  const {rows} = fixture(['a', 'b'], ['a']);
  const original = planHiddenFollowup(rows, 'all', new Set());
  rows[0].item.attempts++;
  const fresh = planHiddenFollowup(rows, 'all', new Set());
  assert.equal(original.available[0].attempts, 1);
  assert.equal(original.plan.items[0].attempts, 1);
  assert.equal(sameHiddenScope(original, fresh), false);
  rows[0].item.reason = '新的提示';
  assert.ok(sameHiddenScope(fresh, planHiddenFollowup(rows, 'all', new Set())));
});

test('frozen rows deduplicate exact IDs, ignore mismatched identities and leave source snapshots intact', () => {
  const {rows} = fixture([' x ', 'x', '__proto__'], [' x ']);
  const malformed: HiddenRow = {...rows[1], snapshot: rows[0].snapshot};
  const input = Object.freeze([rows[0], rows[0], malformed, rows[2]]);
  for (const row of input) {
    Object.freeze(row.snapshot);
    Object.freeze(row.item);
    Object.freeze(row);
  }
  const scope = planHiddenFollowup(input, 'all', new Set(['x']));
  assert.deepEqual(ids(scope.available), [' x ', '__proto__']);
  assert.deepEqual(ids(scope.plan.items), [' x ', '__proto__']);
  assert.equal(scope.skipped, 2);
  scope.plan.items[0].attempts = 99;
  assert.equal(scope.available[0].attempts, 1);
  assert.equal(rows[0].item.attempts, 1);
  assert.equal(rows[0].snapshot.attempts, 0);
});

test('a stopped run separates unfinished selections from all omissions, including another live status', () => {
  const {last, rows} = fixture(['a', 'b', 'c', 'd'], ['a', 'c', 'd']);
  const {plan} = planHiddenFollowup(rows, 'error', new Set(['c']));
  const stopped = captureResults(plan, 1, new Map([['a', {status: 'matched'}]]), new Map([['a', 2], ['d', 3]]));
  assert.deepEqual(stopped.rows.map(row => [row.id, row.status]), [['a', 'matched'], ['d', 'unprocessed']]);
  const omitted = filterChanges(compareBatches(last, stopped), 'omitted');
  assert.deepEqual(omitted.map(row => row.id), ['b', 'c']);
  const remaining = hiddenRows(stopped.rows, rows.map(row => row.item).filter(item => item.id !== 'a'), 'all', 'outside');
  const resumed = planHiddenFollowup(remaining, 'error', new Set());
  assert.deepEqual(ids(resumed.plan.items), ['d']);
  assert.equal(resumed.plan.items[0].attempts, 3);
});
