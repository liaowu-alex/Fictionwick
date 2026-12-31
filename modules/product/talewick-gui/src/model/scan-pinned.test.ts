import assert from 'node:assert/strict';
import test from 'node:test';
import type {ChapterScan} from './chapter-hit-scan.ts';
import type {ComparisonEntry} from './comparison-overview.ts';
import {planBatch} from './scan-batch.ts';
import {sameHiddenScope} from './scan-hidden-followup.ts';
import {historyGroup, recentIds, rememberBatch} from './scan-history.ts';
import {captureResults} from './scan-results.ts';
import {buildScanList, filterScanHistory, type ListItem} from './scan-list.ts';
import {pinnedState, pinSelection, planPinned} from './scan-pinned.ts';
import {applyScanResult, type ScanRecords} from './scan-queue.ts';

const failure: ChapterScan = {status: 'error', reason: '核对失败'};
const ids = (items: readonly ListItem[]) => items.map(item => item.id);

function entries(...names: string[]): ComparisonEntry[] {
  return names.map((id, index) => ({
    id, beforeIndex: index, afterIndex: index, moved: false, kinds: ['edited'],
    before: {id, title: '同名', get body(): string { throw new Error('read saved body'); }},
    after: {id, title: '同名', get body(): string { throw new Error('read current body'); }},
  }));
}

test('pin captures selected IDs on every filtered page before any batch, independent of later checklist changes', () => {
  const names = Array.from({length: 24}, (_, i) => String(i));
  const chapters = entries(...names);
  const selected = new Set(names.slice().reverse().filter(id => id !== '4'));
  const records: ScanRecords = new Map([['6', failure]]);
  const list = buildScanList(chapters, records, new Map(), 'pending');
  const filtered = filterScanHistory(list, 'never', id => id === '7' ? 'earlier' : 'never');
  const plan = planBatch(filtered.items, selected);
  const pinned = pinSelection(plan.items);
  const expected = names.filter(id => !['4', '6', '7'].includes(id));
  assert.deepEqual(pinned, expected);
  selected.clear();
  plan.items[0].id = 'replaced';
  plan.items.length = 0;
  const all = buildScanList(chapters.slice().reverse(), records, new Map(), 'all').items;
  const state = pinnedState(pinned, all, records);
  assert.deepEqual(ids(state.items), expected);
  assert.deepEqual(pinned, expected);
  assert.equal(state.total, 21);
  assert.equal(state.missing, 0);
  assert.equal(planPinned(state, 'all', new Set()).plan.pending, 21);
});

test('valid exact IDs are retained once without accessing bodies or private task fields', () => {
  const items = buildScanList(entries(' x ', 'x', '__proto__', 'constructor', '', ' \t'), new Map(), new Map(), 'all').items;
  const invalid = [{...items[0], id: 'wrong'}, {...items[1], attempts: -1}];
  Object.defineProperty(items[0], 'reason', {get() { throw new Error('read reason'); }});
  for (const item of items) Object.freeze(item);
  const input = Object.freeze([...invalid, ...items, items[1], items[0]]);
  const pinned = pinSelection(input);
  assert.deepEqual(pinned, [' x ', 'x', '__proto__', 'constructor']);
  assert.equal(Object.isFrozen(pinned), true);
  assert.deepEqual(pinSelection([]), []);
});

test('only matched and context count as complete; live tasks keep pin order and latest intent', () => {
  const records = new Map<string, ChapterScan>([
    ['a', {status: 'matched'}], ['b', {status: 'context'}],
    ['c', {status: 'ineligible', reason: '不适用'}], ['e', failure], ['other', failure],
  ]);
  const current = buildScanList(entries('other', 'd', 'c', 'e', 'b', 'a'), records, new Map([['e', 4]]), 'all').items;
  const state = pinnedState(Object.freeze(['e', 'a', 'c', 'd', 'b', 'e']), Object.freeze(current), records);
  assert.deepEqual([state.total, state.completed, state.ineligible, state.missing], [5, 2, 1, 0]);
  assert.deepEqual(state.items.map(i => [i.id, i.kind, i.attempts]), [['e', 'error', 4], ['d', 'pending', 0]]);
  const scope = planPinned(state, 'error', new Set());
  assert.deepEqual(ids(scope.available), ['e']);
  assert.equal(scope.skipped, 4);
  assert.equal(scope.plan.errors, 1);
});

test('a missing ID or failed record with no live row blocks the entire plan for every filter', () => {
  const records: ScanRecords = new Map([['retry', failure], ['gone', failure]]);
  const items = buildScanList(entries('retry', 'pending'), records, new Map(), 'all').items;
  const state = pinnedState(['pending', 'missing', 'retry', 'gone'], items, records);
  assert.deepEqual([state.total, state.completed, state.ineligible, state.missing], [4, 0, 0, 2]);
  assert.deepEqual(ids(state.items), ['pending', 'retry']);
  for (const kind of ['all', 'error', 'pending'] as const) {
    assert.deepEqual(planPinned(state, kind, new Set(['gone', 'missing'])), {
      available: [], skipped: 4, plan: {items: [], pending: 0, errors: 0, hidden: 0},
    });
  }
});

test('live failure, retry and completion update the pin without changing an earlier preview', () => {
  const chapters = entries('a', 'b', 'c');
  let records: ScanRecords = new Map();
  const attempts = new Map<string, number>();
  const live = () => buildScanList(chapters, records, attempts, 'all').items;
  const pinned = pinSelection(live());
  const scope = () => planPinned(pinnedState(pinned, live(), records), 'all', new Set(['a']));
  const preview = scope();
  records = applyScanResult(records, 'a', 'pending', failure);
  attempts.set('a', 1);
  const first = scope();
  assert.equal(sameHiddenScope(preview, first), false);
  assert.equal(preview.available[0].kind, 'pending');
  records = applyScanResult(records, 'a', 'error', {status: 'error', reason: '再次失败'});
  attempts.set('a', 2);
  const second = scope();
  assert.equal(sameHiddenScope(first, second), false);
  assert.equal(second.available[0].attempts, 2);
  assert.equal(second.available[0].reason, '再次失败');
  records = applyScanResult(records, 'a', 'error', {status: 'context'});
  records = applyScanResult(records, 'b', 'pending', {status: 'ineligible', reason: '不适用'});
  const next = scope();
  assert.deepEqual(ids(next.plan.items), ['c']);
  assert.equal(next.skipped, 2);
  assert.deepEqual(pinned, ['a', 'b', 'c']);
});

test('subfilters cover all pages and manual exclusions affect selection only', () => {
  const names = Array.from({length: 39}, (_, i) => String(i));
  const records = new Map<string, ChapterScan>();
  for (let i = 0; i < names.length; i += 2) records.set(names[i], failure);
  const current = buildScanList(entries(...names), records, new Map(), 'all').items;
  const state = pinnedState(names, current, records);
  const excluded = new Set(['0', '1', '16', '38', 'unrelated']);
  const errors = planPinned(state, 'error', excluded);
  assert.deepEqual(ids(errors.available), names.filter(id => records.has(id)));
  assert.deepEqual(ids(errors.plan.items), names.filter(id => records.has(id) && !excluded.has(id)));
  assert.deepEqual([errors.plan.errors, errors.plan.pending, errors.plan.hidden, errors.skipped], [17, 0, 0, 19]);
  const pending = planPinned(state, 'pending', excluded);
  assert.deepEqual([pending.plan.pending, pending.plan.errors, pending.skipped], [18, 0, 20]);
  const clear = planPinned(state, 'all', new Set(names));
  assert.equal(clear.available.length, 39);
  assert.equal(clear.plan.items.length, 0);
  assert.equal(clear.skipped, 0);
  assert.deepEqual(ids(planPinned(state, 'all', new Set()).plan.items), names);
  assert.deepEqual([...excluded], ['0', '1', '16', '38', 'unrelated']);
});

test('empty or exhausted pins cannot schedule unrelated tasks', () => {
  const records = new Map<string, ChapterScan>([['a', {status: 'matched'}], ['b', {status: 'ineligible', reason: '不适用'}]]);
  const current = buildScanList(entries('a', 'b', 'other'), records, new Map(), 'all').items;
  for (const pinned of [[], ['a', 'b']]) {
    const state = pinnedState(pinned, current, records);
    assert.equal(state.total, state.completed + state.ineligible);
    assert.equal(state.missing, 0);
    assert.deepEqual(planPinned(state, 'all', new Set()), {
      available: [], plan: {items: [], errors: 0, pending: 0, hidden: 0}, skipped: pinned.length,
    });
  }
});

test('three stopped batches can move chapters out of recent history without changing the fixed range', () => {
  const list = buildScanList(entries('a', 'b', 'c', 'd'), new Map(), new Map(), 'all');
  const pinned = pinSelection(planBatch(list.items, new Set(['c', 'a'])).items);
  const stop = (id: string) => captureResults(planBatch(list.items, new Set([id])), 0, new Map(), new Map());
  const first = stop('a');
  const second = stop('b');
  const third = stop('c');
  const seen = rememberBatch(new Set(), [...first.rows, ...second.rows, ...third.rows]);
  const recent = recentIds(second, third);
  const checklist = filterScanHistory(list, 'recent', id => historyGroup(id, seen, recent));
  assert.deepEqual(ids(checklist.items), ['b', 'c']);
  const state = pinnedState(pinned, list.items, new Map());
  assert.deepEqual(ids(planPinned(state, 'all', new Set()).plan.items), ['a', 'c']);
  assert.deepEqual(pinned, ['a', 'c']);
});
