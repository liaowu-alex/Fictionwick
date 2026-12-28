import type {BatchResults} from './scan-results.ts';

export type HistoryKind = 'all' | 'recent' | 'outside' | 'earlier' | 'never';
export type HistoryGroup = 'recent' | 'earlier' | 'never';
export type HistoryCounts = Record<HistoryKind, number>;

export const historyLabels: Record<HistoryKind, string> = {
  all: '全部批次范围',
  recent: '最近两批内',
  outside: '最近两批外',
  earlier: '已移出最近两批',
  never: '从未纳入批次',
};

/** Record all confirmed tasks, even if the batch stops before processing its first chapter. */
export function rememberBatch(seen: ReadonlySet<string>, items: readonly {id: string}[]): ReadonlySet<string> {
  const next = new Set(seen);
  for (const {id} of items) next.add(id);
  return next;
}

export function recentIds(previous?: BatchResults, last?: BatchResults): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const batch of [previous, last]) {
    for (const {id} of batch?.rows ?? []) ids.add(id);
  }
  return ids;
}

export function historyGroup(id: string, seen: ReadonlySet<string>, recent: ReadonlySet<string>): HistoryGroup {
  if (recent.has(id)) return 'recent';
  return seen.has(id) ? 'earlier' : 'never';
}

export function matchesHistory(group: HistoryGroup, kind: HistoryKind): boolean {
  return kind === 'all' || kind === group || (kind === 'outside' && group !== 'recent');
}

/** Count the full status-filtered list before applying the history filter or pagination. */
export function historyCounts(items: readonly {id: string}[], groupOf: (id: string) => HistoryGroup): HistoryCounts {
  const counts: HistoryCounts = {all: 0, recent: 0, outside: 0, earlier: 0, never: 0};
  const counted = new Set<string>();
  for (const {id} of items) {
    if (counted.has(id)) continue;
    counted.add(id);
    counts[groupOf(id)]++;
  }
  counts.all = counted.size;
  counts.outside = counts.earlier + counts.never;
  return counts;
}
