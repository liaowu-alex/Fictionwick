import assert from 'node:assert/strict';
import test from 'node:test';
import type {ChapterScan} from './chapter-hit-scan.ts';
import type {ComparisonEntry} from './comparison-overview.ts';
import {planBatch} from './scan-batch.ts';
import {hiddenRows} from './scan-hidden.ts';
import {historyGroup, recentIds} from './scan-history.ts';
import {buildScanList, filterScanHistory} from './scan-list.ts';
import {applyScanResult, type ScanRecords} from './scan-queue.ts';
import {captureResults, type ResultRow, type ResultStatus} from './scan-results.ts';

function entries(...ids: string[]): ComparisonEntry[] {
  return ids.map((id, i) => ({
    id, beforeIndex: ids.length - i - 1, afterIndex: i, moved: true, kinds: ['moved', 'edited'],
    before: {id, title: '同名', get body(): string { throw new Error('read saved text'); }},
    after: {id, title: '同名', get body(): string { throw new Error('read current text'); }},
  }));
}

function row(id: string, status: ResultStatus, order = 1): ResultRow {
  return {id, status, order, kind: 'pending', attempts: status === 'unprocessed' ? 0 : 1,
    reason: '当时记录', before: '第 2 章「同名」', after: '第 3 章「同名」'};
}

const failure: ChapterScan = {status: 'error', reason: '实时失败'};

test('all status and history combinations complement the full visible list across pages in batch order', () => {
  const ids = Array.from({length: 40}, (_, i) => String(i));
  const chapters = entries('outsideBatch', ...ids.slice().reverse());
  const records = new Map<string, ChapterScan>();
  for (let i = 0; i < ids.length; i += 2) records.set(ids[i], failure);
  const attempts = new Map([...records.keys()].map(id => [id, 1]));
  const current = buildScanList(chapters, records, attempts, 'all').items;
  const tasks = buildScanList(entries(...ids), new Map(), new Map(), 'all').items;
  const last = captureResults(planBatch(tasks, new Set(ids)), 0, new Map(), new Map());
  const recent = recentIds(undefined, last);
  const groupOf = (id: string) => historyGroup(id, recent, recent);
  for (const kind of ['all', 'pending', 'error'] as const) {
    const byStatus = buildScanList(chapters, records, attempts, kind);
    for (const history of ['all', 'recent', 'outside', 'earlier', 'never'] as const) {
      const list = filterScanHistory(byStatus, history, groupOf);
      const visible = new Set(list.items.map(item => item.id));
      const hidden = hiddenRows(last.rows, current, kind, history);
      assert.deepEqual(hidden.map(r => r.item.id), ids.filter(id => !visible.has(id)));
      for (const r of hidden) {
        assert.equal(r.snapshot.id, r.item.id);
        assert.equal(r.snapshot.order, Number(r.item.id) + 1);
        assert.equal(r.byStatus, !byStatus.items.some(item => item.id === r.item.id));
        assert.equal(r.byHistory, history !== 'all' && history !== 'recent');
      }
    }
  }
});

test('ordinary failure after immediate stop switches the live filter while preserving the batch snapshot', () => {
  const chapters = entries('a');
  let records: ScanRecords = new Map();
  const attempts = new Map<string, number>();
  const live = () => buildScanList(chapters, records, attempts, 'all').items;
  const batch = captureResults(planBatch(live(), new Set(['a'])), 0, records, attempts);
  const original = structuredClone(batch);
  const pending = hiddenRows(batch.rows, live(), 'error', 'recent');
  assert.equal(pending[0].item.kind, 'pending');
  assert.deepEqual(hiddenRows(batch.rows, live(), 'pending', 'all'), []);
  records = applyScanResult(records, 'a', 'pending', failure);
  attempts.set('a', 1);
  assert.deepEqual(hiddenRows(batch.rows, live(), 'error', 'recent'), []);
  const [failed] = hiddenRows(batch.rows, live(), 'pending', 'outside');
  assert.equal(failed.byHistory, true);
  assert.equal(failed.byStatus, true);
  assert.deepEqual([failed.snapshot.status, failed.snapshot.attempts], ['unprocessed', 0]);
  assert.deepEqual([failed.item.kind, failed.item.attempts, failed.item.reason], ['error', 1, '实时失败']);
  records = applyScanResult(records, 'a', 'error', {status: 'error', reason: '再次失败'});
  attempts.set('a', 2);
  const [retried] = hiddenRows(batch.rows, live(), 'pending', 'all');
  assert.deepEqual([retried.item.attempts, retried.item.reason], [2, '再次失败']);
  assert.equal(failed.item.attempts, 1);
  assert.deepEqual(retried.snapshot, original.rows[0]);
  records = applyScanResult(records, 'a', 'error', {status: 'matched'});
  attempts.set('a', 3);
  assert.deepEqual(hiddenRows(batch.rows, live(), 'all', 'outside'), []);
  assert.deepEqual(batch, original);
});

test('only latest failed or unprocessed tasks still outstanding are eligible', () => {
  const rows = [row('a', 'error'), row('b', 'unprocessed'), row('c', 'error'),
    row('d', 'matched'), row('e', 'context'), row('f', 'ineligible'), row('g', 'error')];
  const records = new Map<string, ChapterScan>([
    ['a', {status: 'context'}], ['b', {status: 'ineligible', reason: '已不适用'}],
    ['c', {status: 'matched'}], ['g', failure], ['outsideBatch', failure],
  ]);
  const current = buildScanList(entries('outsideBatch', 'a', 'b', 'c', 'd', 'e', 'f', 'g'), records,
    new Map([['g', 4]]), 'all').items;
  const hidden = hiddenRows(rows, current, 'all', 'never');
  assert.deepEqual(hidden.map(r => r.item.id), ['g']);
  assert.deepEqual([hidden[0].snapshot.reason, hidden[0].snapshot.attempts], ['当时记录', 1]);
  assert.deepEqual([hidden[0].item.reason, hidden[0].item.attempts], ['实时失败', 4]);
  assert.deepEqual(hiddenRows([], current, 'all', 'outside'), []);
  assert.deepEqual(hiddenRows(rows, [], 'error', 'earlier'), []);
});

test('deduplication keeps the first snapshot and first valid live task by exact ID', () => {
  const rows = [row(' x ', 'error', 1), row('__proto__', 'unprocessed', 2), row('x', 'unprocessed', 3),
    row(' x ', 'unprocessed', 4), row('done', 'matched', 5), row('done', 'error', 6)];
  const tasks = buildScanList(entries('done', 'x', ' x ', '__proto__'), new Map(), new Map(), 'all').items;
  const current = [{...tasks[1], attempts: -1}, ...tasks, {...tasks[1], attempts: 10}];
  const hidden = hiddenRows(rows, current, 'all', 'outside');
  assert.deepEqual(hidden.map(r => [r.item.id, r.snapshot.order, r.item.attempts]),
    [[' x ', 1, 0], ['__proto__', 2, 0], ['x', 3, 0]]);
});

test('frozen data stays intact and unrelated private fields and bodies are never inspected', () => {
  const snapshot = row('a', 'error');
  Object.defineProperty(snapshot, 'query', {enumerable: true, get() { throw new Error('read query'); }});
  const rows = Object.freeze([Object.freeze(snapshot)]);
  const task = buildScanList(entries('a'), new Map([['a', failure]]), new Map([['a', 3]]), 'all').items[0];
  Object.freeze(task.entry.before);
  Object.freeze(task.entry.after);
  Object.freeze(task.entry);
  const current = Object.freeze([Object.freeze(task)]);
  const [hidden] = hiddenRows(rows, current, 'pending', 'recent');
  hidden.snapshot.reason = '显示副本';
  hidden.item.attempts = 99;
  assert.equal(snapshot.reason, '当时记录');
  assert.equal(task.attempts, 3);
  assert.equal('query' in hidden.snapshot, false);
});
