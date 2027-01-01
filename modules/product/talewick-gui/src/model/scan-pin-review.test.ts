import assert from 'node:assert/strict';
import test from 'node:test';
import type {ChapterScan} from './chapter-hit-scan.ts';
import type {ComparisonEntry} from './comparison-overview.ts';
import {planBatch} from './scan-batch.ts';
import {sameHiddenScope} from './scan-hidden-followup.ts';
import {buildScanList, type ListItem} from './scan-list.ts';
import {
  buildPinReview, capturePinReview, filterPinReview, planPinReview, reviewLabels, type ReviewFilter,
} from './scan-pin-review.ts';
import {pinnedState, planPinned} from './scan-pinned.ts';
import {captureResults} from './scan-results.ts';

const failed: ChapterScan = {status: 'error', reason: '核对失败'};
const ids = (items: readonly ListItem[]) => items.map(item => item.id);
const emptyPlan = {items: [], pending: 0, errors: 0, hidden: 0};

function chapters(names: string[]): ComparisonEntry[] {
  return names.map((id, index) => ({
    id, beforeIndex: names.length - index - 1, afterIndex: index, moved: true, kinds: ['moved', 'edited'],
    before: {id, title: '旧名', get body(): string { throw new Error('read saved body'); }},
    after: {id, title: '同名', get body(): string { throw new Error('read current body'); }},
  }));
}

function fixture(names: string[], errors: string[] = []) {
  const entries = chapters(names);
  const records = new Map<string, ChapterScan>(errors.map(id => [id, failed]));
  const attempts = new Map(errors.map(id => [id, 2]));
  const live = () => buildScanList(entries, records, attempts, 'all').items;
  const all = planBatch(live(), new Set(names));
  const initial = captureResults(all, 0, records, attempts).rows;
  return {entries, records, attempts, live, all, initial};
}

test('empty pin has no rows or available work even with unrelated results', () => {
  const {all, live, attempts, records} = fixture(['outside']);
  const batch = captureResults(all, 0, records, attempts);
  const review = buildPinReview(capturePinReview([], batch), false, live(), records, attempts);
  assert.deepEqual(review, {rows: [], stopped: false, missing: 0});
  assert.deepEqual(planPinReview(review, 'all', new Set()), {available: [], plan: emptyPlan, skipped: 0});
});

test('immediate stop separates unprocessed tasks, manual exclusions and items outside the subfilter', () => {
  const names = ['resolvedBefore', 'a', 'b', 'c', 'd'];
  const {live, records, attempts} = fixture(names, ['b', 'd']);
  records.set('resolvedBefore', {status: 'context'});
  const state = pinnedState(names, live(), records);
  const initial = captureResults(planPinned(state, 'all', new Set()).plan, 0, records, attempts).rows;
  const selected = planPinned(state, 'error', new Set(['b'])).plan;
  const batch = captureResults(selected, 0, records, attempts);
  const snapshot = capturePinReview(initial, batch);
  assert.deepEqual(snapshot.map(r => [r.order, r.id, r.status, r.kind, r.attempts]), [
    [1, 'a', 'omitted', 'pending', 0], [2, 'b', 'omitted', 'error', 2],
    [3, 'c', 'omitted', 'pending', 0], [4, 'd', 'unprocessed', 'error', 2],
  ]);
  assert.match(snapshot[1].reason, /未纳入/);
  assert.equal(snapshot[3].reason, batch.rows[0].reason);
  const review = buildPinReview(snapshot, batch.stopped, live(), records, attempts);
  assert.equal(review.stopped, true);
  assert.deepEqual(ids(planPinReview(review, 'omitted', new Set()).plan.items), ['a', 'b', 'c']);
  assert.deepEqual(ids(planPinReview(review, 'unprocessed', new Set()).plan.items), ['d']);
});

test('merge by stable ID follows initial order even when a stopped batch and live list are reordered', () => {
  const names = ['a', 'b', 'c', 'd'];
  const {initial, all, records, attempts, live} = fixture(names);
  const chosen = planBatch([...all.items].reverse(), new Set(['a', 'c', 'd']));
  records.set('d', {status: 'matched'});
  records.set('c', failed);
  attempts.set('c', 1);
  attempts.set('d', 1);
  const batch = captureResults(chosen, 2, records, attempts);
  const snapshot = capturePinReview(initial, batch);
  assert.deepEqual(snapshot.map(r => [r.order, r.id, r.status]), [
    [1, 'a', 'unprocessed'], [2, 'b', 'omitted'], [3, 'c', 'error'], [4, 'd', 'matched'],
  ]);
  assert.deepEqual([snapshot[2].before, snapshot[2].after, snapshot[2].attempts], ['第 2 章「旧名」', '第 3 章「同名」', 1]);
  const review = buildPinReview(snapshot, true, live().reverse(), records, attempts);
  const scope = planPinReview(review, 'all', new Set(['b']));
  assert.deepEqual(ids(scope.available), ['a', 'b', 'c']);
  assert.deepEqual(ids(scope.plan.items), ['a', 'c']);
  assert.deepEqual([scope.plan.pending, scope.plan.errors, scope.plan.hidden, scope.skipped], [1, 1, 0, 1]);
});

test('subsequent checks update only live status, attempts and reasons; filters follow the stored outcome', () => {
  const {initial, all, live, records, attempts} = fixture(['a', 'b', 'c', 'd']);
  records.set('a', failed);
  attempts.set('a', 1);
  const batch = captureResults(planBatch(all.items, new Set(['a', 'b'])), 1, records, attempts);
  const snapshot = capturePinReview(initial, batch);
  const original = structuredClone(snapshot);
  const before = buildPinReview(snapshot, true, live(), records, attempts);
  const oldPlan = planPinReview(before, 'omitted', new Set(['c']));
  records.set('a', {status: 'context'});
  records.set('b', {status: 'ineligible', reason: '不适用'});
  records.set('c', {status: 'error', reason: '新失败'});
  attempts.set('a', 2);
  attempts.set('b', 1);
  attempts.set('c', 3);
  const after = buildPinReview(snapshot, true, live(), records, attempts);
  assert.deepEqual(after.rows.map(r => [r.snapshot.status, r.now, r.attempts]), [
    ['error', 'context', 2], ['unprocessed', 'ineligible', 1], ['omitted', 'error', 3], ['omitted', 'pending', 0],
  ]);
  assert.equal(after.rows[0].snapshot.reason, '核对失败');
  assert.equal(after.rows[0].reason, '');
  assert.equal(after.rows[1].reason, '不适用');
  assert.equal(after.rows[2].reason, '新失败');
  assert.equal(after.rows[2].item?.attempts, 3);
  assert.equal(after.rows[0].item, undefined);
  assert.deepEqual(planPinReview(after, 'error', new Set()), {available: [], plan: emptyPlan, skipped: 1});
  assert.deepEqual(planPinReview(after, 'unprocessed', new Set()), {available: [], plan: emptyPlan, skipped: 1});
  const fresh = planPinReview(after, 'omitted', new Set(['c']));
  assert.equal(sameHiddenScope(oldPlan, fresh), false);
  assert.deepEqual(ids(fresh.plan.items), ['d']);
  assert.equal(fresh.skipped, 0);
  assert.deepEqual(planPinReview(after, 'omitted', new Set()).plan.items.map(i => i.kind), ['error', 'pending']);
  assert.equal(before.rows[0].now, 'error');
  assert.deepEqual(snapshot, original);
});

test('missing live rows block all plans even when the missing chapter is outside the filter', () => {
  const {initial, live, attempts, records, all} = fixture(['gone', 'valid', 'retry'], ['retry']);
  const batch = captureResults(planBatch(all.items, new Set(['valid'])), 0, records, attempts);
  const snapshot = capturePinReview(initial, batch);
  const review = buildPinReview(snapshot, true, live().filter(item => item.id === 'valid'), records, attempts);
  assert.equal(review.missing, 2);
  assert.deepEqual(review.rows.map(r => r.now), ['missing', 'pending', 'missing']);
  assert.ok(review.rows[0].reason);
  assert.deepEqual(planPinReview(review, 'unprocessed', new Set()), {available: [], plan: emptyPlan, skipped: 1});
  assert.deepEqual(planPinReview(review, 'all', new Set(['gone', 'retry'])), {available: [], plan: emptyPlan, skipped: 3});
  const valid = buildPinReview(snapshot, true, live(), records, attempts);
  assert.equal(valid.missing, 0);
  assert.deepEqual(ids(planPinReview(valid, 'unprocessed', new Set()).plan.items), ['valid']);
});

test('finished filters retain original numbers across pages and exclude completed and ineligible rows from work', () => {
  const names = Array.from({length: 48}, (_, i) => String(i));
  const {initial, all, attempts, records, live} = fixture(names);
  const outcomes: ChapterScan[] = [{status: 'matched'}, {status: 'context'}, {status: 'ineligible', reason: '无此章'}, failed];
  for (const [index, id] of names.entries()) {
    records.set(id, outcomes[index % outcomes.length]);
    attempts.set(id, 1);
  }
  const batch = captureResults(all, names.length, records, attempts);
  const review = buildPinReview(capturePinReview(initial, batch), batch.stopped, live(), records, attempts);
  assert.equal(review.stopped, false);
  assert.deepEqual(reviewLabels, {all: '全部上次记录', error: '上次失败', unprocessed: '上次未执行',
    omitted: '上次未纳入', completed: '上次已核对', ineligible: '上次不适用'});
  const sizes = {all: 48, completed: 24, ineligible: 12, error: 12, unprocessed: 0, omitted: 0};
  for (const filter of Object.keys(sizes) as ReviewFilter[]) {
    assert.equal(filterPinReview(review.rows, filter).length, sizes[filter]);
  }
  assert.deepEqual(filterPinReview(review.rows, 'completed').map(r => r.snapshot.order),
    names.map(Number).filter(i => i % 4 < 2).map(i => i + 1));
  const scope = planPinReview(review, 'error', new Set(['3', '35', '47', 'outside']));
  assert.deepEqual(ids(scope.plan.items), ['7', '11', '15', '19', '23', '27', '31', '39', '43']);
  assert.equal(scope.available.length, 12);
  assert.equal(scope.skipped, 0);
  assert.equal(planPinReview(review, 'all', new Set()).skipped, 36);
  assert.equal(planPinReview(review, 'completed', new Set()).plan.items.length, 0);
  assert.equal(planPinReview(review, 'ineligible', new Set()).plan.items.length, 0);
});

test('duplicates and unrelated IDs cannot create work; frozen inputs and private fields are untouched', () => {
  const {initial, all, attempts, records, live} = fixture([' x ', 'x', '__proto__', 'other']);
  const batch = captureResults(all, 0, records, attempts);
  batch.rows.push({...batch.rows[0], status: 'matched'});
  const source = [initial[0], initial[1], initial[0], initial[2]];
  Object.defineProperty(batch.rows[0], 'query', {enumerable: true, get() { throw new Error('read private query'); }});
  for (const row of [...source, ...batch.rows]) Object.freeze(row);
  Object.freeze(batch.rows);
  const snapshot = capturePinReview(Object.freeze(source), batch);
  assert.deepEqual(snapshot.map(r => r.id), [' x ', 'x', '__proto__']);
  assert.equal(snapshot[0].status, 'unprocessed');
  assert.equal('query' in snapshot[0], false);
  const current = live();
  const review = buildPinReview(snapshot, true, Object.freeze([...current, ...current]), records, attempts);
  const plan = planPinReview(review, 'all', new Set());
  assert.deepEqual(ids(plan.plan.items), [' x ', 'x', '__proto__']);
  assert.equal(planPinReview(review, 'all', new Set(ids(plan.available))).plan.items.length, 0);
  review.rows[0].snapshot.reason = '新文案';
  assert.equal(snapshot[0].reason, batch.rows[0].reason);
  assert.notEqual(snapshot[0], batch.rows[0]);
});

test('an intervening ordinary batch changes live work only; the next review starts from all remaining pinned tasks', () => {
  const names = ['a', 'b', 'c', 'd'];
  const {initial, all, live, records, attempts} = fixture(names);
  const firstPlan = planBatch(all.items, new Set(['a', 'b']));
  records.set('a', failed);
  attempts.set('a', 1);
  const firstBatch = captureResults(firstPlan, 1, records, attempts);
  const first = capturePinReview(initial, firstBatch);
  const original = structuredClone(first);

  const ordinary = planBatch(live(), new Set(['a', 'c']));
  records.set('a', {status: 'matched'});
  records.set('c', failed);
  attempts.set('a', 2);
  attempts.set('c', 1);
  const other = captureResults(ordinary, 2, records, attempts);
  assert.equal(other.stopped, false);
  const review = buildPinReview(first, firstBatch.stopped, live(), records, attempts);
  assert.equal(review.stopped, true);
  assert.deepEqual(review.rows.map(r => [r.snapshot.status, r.now]), [
    ['error', 'matched'], ['unprocessed', 'pending'], ['omitted', 'error'], ['omitted', 'pending'],
  ]);

  const nextPlan = planPinReview(review, 'omitted', new Set(['d'])).plan;
  assert.deepEqual(nextPlan.items.map(i => [i.id, i.kind]), [['c', 'error']]);
  const outstanding = planPinned(pinnedState(names, live(), records), 'all', new Set()).plan;
  const nextInitial = captureResults(outstanding, 0, records, attempts).rows;
  records.set('c', {status: 'context'});
  attempts.set('c', 2);
  const second = capturePinReview(nextInitial, captureResults(nextPlan, 1, records, attempts));
  assert.deepEqual(second.map(r => [r.order, r.id, r.status]), [
    [1, 'b', 'omitted'], [2, 'c', 'context'], [3, 'd', 'omitted'],
  ]);
  assert.deepEqual(first, original);
});
