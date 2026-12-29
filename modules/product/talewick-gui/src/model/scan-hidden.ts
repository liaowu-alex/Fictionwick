import {planFollowup} from './scan-followup.ts';
import {matchesHistory, type HistoryKind} from './scan-history.ts';
import type {ListItem, ListKind} from './scan-list.ts';
import type {ResultRow} from './scan-results.ts';

export type HiddenRow = {snapshot: ResultRow; item: ListItem; byStatus: boolean; byHistory: boolean};

/** Pass the complete latest batch and all live outstanding tasks, before filtering or paging. */
export function hiddenRows(
  rows: readonly ResultRow[], current: readonly ListItem[], kind: ListKind, history: HistoryKind,
): HiddenRow[] {
  const byHistory = !matchesHistory('recent', history);
  if (!byHistory && kind === 'all') return [];

  const snapshots = new Map<string, ResultRow>();
  for (const row of rows) {
    if (!snapshots.has(row.id)) snapshots.set(row.id, row);
  }
  const {available} = planFollowup([...snapshots.values()], current, new Set());
  const hidden: HiddenRow[] = [];
  for (const item of available) {
    // A previously unprocessed chapter may have failed a later, ordinary check.
    const byStatus = kind !== 'all' && item.kind !== kind;
    if (!byStatus && !byHistory) continue;
    const {id, order, kind: intent, status, attempts, reason, before, after} = snapshots.get(item.id)!;
    const snapshot = {id, order, kind: intent, status, attempts, reason, before, after};
    hidden.push({snapshot, item, byStatus, byHistory});
  }
  return hidden;
}
