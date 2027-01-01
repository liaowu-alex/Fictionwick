import {planBatch} from './scan-batch.ts';
import type {FollowupPlan} from './scan-followup.ts';
import type {ListItem} from './scan-list.ts';
import {pinnedState} from './scan-pinned.ts';
import type {ScanRecords} from './scan-queue.ts';
import type {BatchResults, ResultRow, ResultStatus} from './scan-results.ts';

export type ReviewFilter = 'all' | 'error' | 'unprocessed' | 'omitted' | 'completed' | 'ineligible';
export const reviewLabels: Record<ReviewFilter, string> = {
  all: '全部上次记录', error: '上次失败', unprocessed: '上次未执行',
  omitted: '上次未纳入', completed: '上次已核对', ineligible: '上次不适用',
};

export type ReviewRow = {
  snapshot: Omit<ResultRow, 'status'> & {status: ResultStatus | 'omitted'};
  now: ResultStatus | 'pending' | 'missing';
  attempts: number;
  reason: string;
  item?: ListItem;
};
export type PinReview = {rows: ReviewRow[]; stopped: boolean; missing: number};

/** The complete outstanding pin at confirmation determines membership and order.
 * Only an actual batch row can report an unprocessed task after a stop. */
export function capturePinReview(initial: readonly ResultRow[], batch: BatchResults): ReviewRow['snapshot'][] {
  const outcomes = new Map<string, ResultRow>();
  for (const row of batch.rows) {
    if (!outcomes.has(row.id)) outcomes.set(row.id, row);
  }
  const rows: ReviewRow['snapshot'][] = [];
  const seen = new Set<string>();
  for (const task of initial) {
    const {id} = task;
    if (seen.has(id)) continue;
    seen.add(id);
    const outcome = outcomes.get(id);
    const {kind, attempts, before, after} = outcome ?? task;
    rows.push({
      id, order: rows.length + 1, kind, attempts, before, after,
      status: outcome?.status ?? 'omitted',
      reason: outcome?.reason ?? '上次固定核对未纳入本章。',
    });
  }
  return rows;
}

export type ReviewSnapshot = ReturnType<typeof capturePinReview>;

/** Recompute only the live side. Use the full outstanding list, before any filters. */
export function buildPinReview(
  snapshot: ReviewSnapshot, stopped: boolean, current: readonly ListItem[],
  records: ScanRecords, attempts: ReadonlyMap<string, number>,
): PinReview {
  const state = pinnedState(snapshot.map(row => row.id), current, records);
  const live = new Map(state.items.map(item => [item.id, item]));
  const rows: ReviewRow[] = [];
  for (const saved of snapshot) {
    const record = records.get(saved.id);
    const item = live.get(saved.id);
    const count = attempts.get(saved.id) ?? item?.attempts ?? saved.attempts;
    const base = {snapshot: {...saved}, attempts: count};
    if (item) {
      const reason = record?.status === 'error' ? record.reason : item.reason;
      rows.push({...base, now: item.kind, reason, item: {...item, attempts: count, reason}});
    } else if (record && record.status !== 'error') {
      rows.push({...base, now: record.status, reason: record.status === 'ineligible' ? record.reason : ''});
    } else {
      rows.push({...base, now: 'missing', reason: '当前无法找到本章的核对信息。'});
    }
  }
  return {rows, stopped, missing: state.missing};
}

export function filterPinReview(rows: readonly ReviewRow[], filter: ReviewFilter): ReviewRow[] {
  return rows.filter(({snapshot: {status}}) => filter === 'all' || filter === status ||
    (filter === 'completed' && (status === 'matched' || status === 'context')));
}

export function planPinReview(
  review: PinReview, filter: ReviewFilter, excluded: ReadonlySet<string>,
): FollowupPlan {
  const rows = filterPinReview(review.rows, filter);
  const eligible: ListItem[] = [];
  if (!review.missing) {
    for (const {snapshot, now, item} of rows) {
      if (item && item.id === snapshot.id && item.kind === now) eligible.push(item);
    }
  }
  const available = planBatch(eligible, new Set(eligible.map(item => item.id))).items;
  const selected = new Set(available.map(item => item.id).filter(id => !excluded.has(id)));
  return {available, plan: planBatch(available, selected), skipped: rows.length - available.length};
}
