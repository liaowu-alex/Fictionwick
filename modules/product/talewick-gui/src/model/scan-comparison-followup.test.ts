import assert from 'node:assert/strict';
import test from 'node:test';
import {sameBatch} from './scan-batch.ts';
import {compareBatches, filterChanges, type ChangeRow} from './scan-comparison.ts';
import {countLeavingComparison, planComparisonFollowup} from './scan-comparison-followup.ts';
import {buildScanList, type ListItem} from './scan-list.ts';
import {captureResults, type BatchResults, type ResultRow, type ResultStatus} from './scan-results.ts';

function batch(...entries: [string, ResultStatus][]): BatchResults {
  const counts = {matched: 0, context: 0, ineligible: 0, error: 0, unprocessed: 0};
  const rows = entries.map(([id, status], index): ResultRow => {
    counts[status]++;
    return {id, status, order: index + 1, kind: 'pending', attempts: status === 'unprocessed' ? 0 : 1,
      reason: '旧结果', before: '同名', after: '同名'};
  });
  return {rows, counts, stopped: counts.unprocessed > 0, hidden: 0};
}

function item(id: string, attempts = 0): ListItem {
  return {
    id, attempts, kind: attempts ? 'error' : 'pending', reason: attempts ? '最新失败' : '尚未核对',
    entry: {
      id, beforeIndex: 2, afterIndex: 0, moved: true, kinds: ['moved', 'edited'],
      before: {id, title: '同名', get body(): string { throw new Error('read saved text'); }},
      after: {id, title: '同名', get body(): string { throw new Error('read current text'); }},
    },
  };
}

const ids = (items: readonly ListItem[]) => items.map(task => task.id);

test('omitted rows recover earlier failures and unprocessed tasks only while still outstanding', () => {
  const previous = batch(['a', 'error'], ['b', 'matched'], ['c', 'context'], ['d', 'ineligible'],
    ['e', 'error'], ['f', 'unprocessed'], ['g', 'unprocessed']);
  const rows = filterChanges(compareBatches(previous, batch(['g', 'error'])), 'omitted');
  const current = [item('g', 1), item('f'), item('d'), item('c'), item('b'), item('a', 4), item('unrelated')];
  const {available, plan, skipped} = planComparisonFollowup(rows, current, new Set());
  assert.deepEqual(ids(available), ['a', 'f']);
  assert.deepEqual(ids(plan.items), ['a', 'f']);
  assert.deepEqual([plan.pending, plan.errors, plan.hidden, skipped], [1, 1, 0, 4]);
});

test('current success or ineligibility overrides old failures even if a live task exists', () => {
  const previous = batch(['a', 'error'], ['b', 'error'], ['c', 'error'], ['d', 'unprocessed']);
  const latest = batch(['b', 'context'], ['a', 'matched'], ['c', 'ineligible'], ['d', 'context']);
  const rows = compareBatches(previous, latest).rows;
  const result = planComparisonFollowup(rows, rows.map(row => item(row.id, 2)), new Set());
  assert.deepEqual(result, {available: [], plan: {items: [], pending: 0, errors: 0, hidden: 0}, skipped: 4});
});

test('comparison order survives different batch and live orders; action and attempts come from live records', () => {
  const previous = batch(['a', 'error'], ['b', 'error'], ['c', 'unprocessed'], ['d', 'unprocessed']);
  const latest = batch(['new', 'error'], ['b', 'error'], ['d', 'unprocessed'], ['a', 'unprocessed']);
  const rows = compareBatches(previous, latest).rows;
  const current = [item('c', 2), item('new', 1), item('a', 3), item('b', 5), item('d')];
  for (const row of rows) Object.freeze(row);
  Object.freeze(rows);
  Object.freeze(current);
  const {available, plan, skipped} = planComparisonFollowup(rows, current, new Set());
  assert.deepEqual(ids(available), ['a', 'b', 'c', 'd', 'new']);
  assert.deepEqual(plan.items.map(task => [task.id, task.kind, task.attempts]), [
    ['a', 'error', 3], ['b', 'error', 5], ['c', 'error', 2], ['d', 'pending', 0], ['new', 'error', 1],
  ]);
  assert.equal(plan.items[0].reason, '最新失败');
  assert.deepEqual([plan.pending, plan.errors, plan.hidden, skipped], [1, 4, 0, 0]);
  current[2].attempts++;
  assert.equal(plan.items[0].attempts, 3);
  assert.equal(available[0].attempts, 3);
  assert.equal(sameBatch(plan, planComparisonFollowup(rows, current, new Set()).plan), false);
});

test('filter spans all pages; exclusions do not change eligibility, skipped count or other selections', () => {
  const entries = Array.from({length: 40}, (_, i): [string, ResultStatus] => [String(i), i % 2 ? 'context' : 'error']);
  const comparison = compareBatches(batch(), batch(...entries));
  const rows = filterChanges(comparison, 'failed');
  const current = entries.map(([id]) => item(id, 1)).reverse();
  const excluded = new Set(['0', '16', '34', '39', 'other']);
  const {available, plan, skipped} = planComparisonFollowup(rows, current, excluded);
  assert.equal(available.length, 20);
  assert.deepEqual(ids(available), rows.map(row => row.id));
  assert.deepEqual(ids(plan.items), rows.filter(row => !excluded.has(row.id)).map(row => row.id));
  assert.deepEqual([plan.errors, plan.hidden, skipped], [17, 0, 0]);
  assert.deepEqual([...excluded], ['0', '16', '34', '39', 'other']);
  const cleared = planComparisonFollowup(rows, current, new Set(ids(available)));
  assert.deepEqual(cleared.plan, {items: [], pending: 0, errors: 0, hidden: 0});
  assert.equal(cleared.available.length, 20);
  assert.equal(cleared.skipped, 0);
  assert.equal(planComparisonFollowup(rows, current, new Set()).plan.items.length, 20);
});

test('duplicate and invalid rows never redirect a task to another ID or revive a completed result', () => {
  const original = compareBatches(batch(), batch([' x ', 'error'], ['x', 'matched'], ['__proto__', 'error'])).rows;
  const rows: ChangeRow[] = [
    ...original, original[0], ...compareBatches(batch(), batch(['x', 'error'])).rows,
    {id: 'none', kind: 'omitted'}, {id: 'wrong', kind: 'failed', current: batch(['other', 'error']).rows[0]},
  ];
  const current = [item('x', 1), item('other'), item('wrong'), item('none'), item('__proto__', 2),
    item(' x ', -1), item(' x ', 3), item(' x ', 4)];
  const result = planComparisonFollowup(rows, current, new Set());
  assert.deepEqual(result.plan.items.map(task => [task.id, task.attempts]), [[' x ', 3], ['__proto__', 2]]);
  assert.equal(result.skipped, 5);
  assert.equal(result.plan.hidden, 0);
});

test('rolling warning includes unselected work outside the filter but never completed or carried chapters', () => {
  const previous = batch(['done', 'error'], ['retry', 'error'], ['later', 'unprocessed'], ['both', 'error']);
  const pair = compareBatches(previous, batch(['both', 'error'], ['new', 'unprocessed']));
  const live = [item('later'), item('retry', 1), item('both', 2), item('new'), item('outside')];
  const selected = planComparisonFollowup(filterChanges(pair, 'persistent'), live, new Set()).plan;
  assert.equal(countLeavingComparison(pair.rows, live, selected.items), 2);
  const recovered = planComparisonFollowup(filterChanges(pair, 'omitted'), live, new Set(['later'])).plan;
  assert.equal(countLeavingComparison(pair.rows, live, recovered.items), 1);
  assert.equal(countLeavingComparison(pair.rows, live, live), 0);
});

test('no filtered rows or no outstanding work never defaults to another task', () => {
  const rows = compareBatches(batch(['a', 'error']), batch()).rows;
  const empty = {available: [], plan: {items: [], pending: 0, errors: 0, hidden: 0}, skipped: 0};
  assert.deepEqual(planComparisonFollowup([], [item('a')], new Set()), empty);
  assert.deepEqual(planComparisonFollowup(rows, [], new Set()), {...empty, skipped: 1});
});

test('after stopping, a new pair can offer both unprocessed and omitted tasks without rerunning successes', () => {
  const last = batch(['a', 'error'], ['b', 'error'], ['c', 'unprocessed']);
  const rows = compareBatches(batch(), last).rows;
  const current = [item('c'), item('b', 2), item('a', 2)];
  const {plan} = planComparisonFollowup(rows, current, new Set(['b']));
  assert.deepEqual(ids(plan.items), ['a', 'c']);
  const records = new Map([['a', {status: 'matched'}], ['b', {status: 'error', reason: '仍失败'}]] as const);
  const attempts = new Map([['a', 3], ['b', 2]]);
  const stopped = captureResults(plan, 1, records, attempts);
  const next = compareBatches(last, stopped);
  assert.deepEqual(next.rows.map(row => row.kind), ['resolved', 'omitted', 'unprocessed']);
  const live = buildScanList(current.map(task => task.entry), records, attempts, 'all').items;
  const followup = planComparisonFollowup(next.rows, live, new Set());
  assert.deepEqual(ids(followup.plan.items), ['b', 'c']);
  assert.deepEqual([followup.plan.pending, followup.plan.errors, followup.skipped], [1, 1, 1]);
});
