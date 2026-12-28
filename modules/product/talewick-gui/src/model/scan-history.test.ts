import assert from 'node:assert/strict';
import test from 'node:test';
import type {ChapterScan} from './chapter-hit-scan.ts';
import type {ComparisonEntry} from './comparison-overview.ts';
import {planBatch} from './scan-batch.ts';
import {
  historyCounts, historyGroup, historyLabels, matchesHistory, recentIds, rememberBatch,
  type HistoryGroup, type HistoryKind,
} from './scan-history.ts';
import {buildScanList} from './scan-list.ts';
import {captureResults} from './scan-results.ts';

function entries(...ids: string[]): ComparisonEntry[] {
  return ids.map((id, index) => ({
    id, beforeIndex: index, afterIndex: index, moved: false, kinds: ['edited'],
    before: {id, title: '同名', get body(): string { throw new Error('read saved text'); }},
    after: {id, title: '同名', get body(): string { throw new Error('read current text'); }},
  }));
}

function stopped(...ids: string[]) {
  const list = buildScanList(entries(...ids), new Map(), new Map(), 'all');
  return captureResults(planBatch(list.items, new Set(ids)), 0, new Map(), new Map());
}

test('confirmed scope counts even on immediate stop, excluding hidden selections and ordinary failures', () => {
  const records = new Map<string, ChapterScan>([['old', {status: 'error', reason: '失败'}]]);
  const list = buildScanList(entries('old', 'a', 'b', 'other'), records, new Map(), 'pending');
  const plan = planBatch(list.items, new Set(['a', 'b', 'old']));
  const before = new Set<string>();
  assert.equal(plan.hidden, 1);
  const seen = rememberBatch(before, plan.items);
  const last = captureResults(plan, 0, records, new Map());
  assert.equal(last.stopped, true);
  assert.equal(last.counts.unprocessed, 2);
  const recent = recentIds(undefined, last);
  assert.deepEqual([...seen], ['a', 'b']);
  assert.deepEqual([...recent], ['a', 'b']);
  assert.equal(historyGroup('old', seen, recent), 'never');
  assert.equal(historyGroup('other', seen, recent), 'never');
  assert.equal(historyGroup('a', seen, recent), 'recent');
  assert.equal(before.size, 0);
});

test('rolling windows preserve older membership, deduplicate shared chapters and permit re-entry', () => {
  const first = stopped('a', 'b');
  const second = stopped('b', 'c');
  const third = stopped('c', 'd');
  const original = rememberBatch(new Set(), first.rows);
  const pair = rememberBatch(original, second.rows);
  const seen = rememberBatch(pair, third.rows);
  assert.deepEqual([...original], ['a', 'b']);
  assert.deepEqual([...pair], ['a', 'b', 'c']);
  assert.deepEqual([...seen], ['a', 'b', 'c', 'd']);
  assert.deepEqual([...recentIds(first)], ['a', 'b']);
  const recent = recentIds(second, third);
  assert.deepEqual([...recent], ['b', 'c', 'd']);
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map(id => historyGroup(id, seen, recent)),
    ['earlier', 'recent', 'recent', 'recent', 'never']);
  const next = recentIds(third, stopped('a'));
  assert.equal(historyGroup('a', seen, next), 'recent');
  assert.equal(historyGroup('b', seen, next), 'earlier');
  assert.equal(historyGroup('a', seen, recent), 'earlier');
});

test('every recorded status belongs to the batch, independently of execution and later scan results', () => {
  const tasks = entries('a', 'b', 'c', 'd', 'e');
  const list = buildScanList(tasks, new Map(), new Map(), 'all');
  const plan = planBatch(list.items, new Set(tasks.map(e => e.id)));
  const records = new Map<string, ChapterScan>([
    ['a', {status: 'matched'}], ['b', {status: 'context'}], ['c', {status: 'error', reason: '失败'}],
    ['d', {status: 'ineligible', reason: '不适用'}],
  ]);
  const batch = captureResults(plan, 4, records, new Map());
  const recent = recentIds(undefined, batch);
  assert.deepEqual([...recent], ['a', 'b', 'c', 'd', 'e']);
  records.set('e', {status: 'context'});
  batch.rows[0].id = 'changed';
  assert.equal(historyGroup('a', new Set(), recent), 'recent');
  assert.equal(recent.has('changed'), false);
  assert.equal(recent.has('e'), true);
});

test('status intersection counts only outstanding chapters on all pages and preserves hidden checks', () => {
  const tasks = entries(...Array.from({length: 36}, (_, index) => String(index)));
  const seen = rememberBatch(new Set(), tasks.slice(0, 24));
  const recent = recentIds(stopped('12', '13', '14', '15'), stopped(...tasks.slice(16, 24).map(e => e.id)));
  const groupOf = (id: string) => historyGroup(id, seen, recent);
  const records = new Map<string, ChapterScan>();
  for (let i = 0; i < tasks.length; i += 2) records.set(String(i), {status: 'error', reason: '失败'});
  records.set('0', {status: 'matched'});
  records.set('13', {status: 'context'});
  records.set('25', {status: 'ineligible', reason: '不适用'});
  const errors = buildScanList(tasks, records, new Map(), 'error').items;
  const pending = buildScanList(tasks, records, new Map(), 'pending').items;
  assert.deepEqual(historyCounts(errors, groupOf), {all: 17, recent: 6, outside: 11, earlier: 5, never: 6});
  assert.deepEqual(historyCounts(pending, groupOf), {all: 16, recent: 5, outside: 11, earlier: 6, never: 5});
  const outside = errors.filter(item => matchesHistory(groupOf(item.id), 'outside'));
  const checked = new Set(['2', '14', '24', '34', '35']);
  const plan = planBatch(outside, checked);
  assert.deepEqual(plan.items.map(item => item.id), ['2', '24', '34']);
  assert.equal(plan.hidden, 2);
  assert.deepEqual([...checked], ['2', '14', '24', '34', '35']);
});

test('all five labels and predicates distinguish the three groups without overlap', () => {
  assert.deepEqual(historyLabels, {
    all: '全部批次范围', recent: '最近两批内', outside: '最近两批外', earlier: '已移出最近两批', never: '从未纳入批次',
  });
  const groups: HistoryGroup[] = ['recent', 'earlier', 'never'];
  const expected: Record<HistoryKind, HistoryGroup[]> = {
    all: groups, recent: ['recent'], outside: ['earlier', 'never'], earlier: ['earlier'], never: ['never'],
  };
  for (const kind of Object.keys(expected) as HistoryKind[]) {
    assert.deepEqual(groups.filter(group => matchesHistory(group, kind)), expected[kind]);
  }
});

test('identity is exact, duplicate ids count once and no other task fields are accessed', () => {
  const items = Object.freeze(['__proto__', ' x ', 'x', 'constructor', 'x'].map(id =>
    Object.freeze({id, get reason(): string { throw new Error('read reason'); }})));
  const original = new Set(['prior']);
  const seen = rememberBatch(original, items);
  assert.deepEqual([...original], ['prior']);
  assert.deepEqual([...seen], ['prior', '__proto__', ' x ', 'x', 'constructor']);
  const recent = new Set(['x', 'constructor']);
  const visited: string[] = [];
  const counts = historyCounts(items, id => {
    visited.push(id);
    return historyGroup(id, seen, recent);
  });
  assert.deepEqual(visited, ['__proto__', ' x ', 'x', 'constructor']);
  assert.deepEqual(counts, {all: 4, recent: 2, outside: 2, earlier: 2, never: 0});
});

test('an empty session has no inherited history and empty lists have zero counts', () => {
  const old = rememberBatch(new Set(), [{id: 'a'}]);
  const recent = recentIds();
  const seen = new Set<string>();
  assert.equal(historyGroup('a', old, recent), 'earlier');
  assert.equal(historyGroup('a', seen, recent), 'never');
  assert.equal(recent.size, 0);
  assert.deepEqual(historyCounts([], () => 'recent'), {all: 0, recent: 0, outside: 0, earlier: 0, never: 0});
  assert.deepEqual(historyCounts(entries('a', 'b'), id => historyGroup(id, seen, recent)),
    {all: 2, recent: 0, outside: 2, earlier: 0, never: 2});
});
