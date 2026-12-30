import {sameBatch} from './scan-batch.ts';
import {planFollowup, type FollowupPlan} from './scan-followup.ts';
import type {HiddenRow} from './scan-hidden.ts';
import type {ListKind} from './scan-list.ts';

/** Pass the complete hidden list, before its live-status filter and pagination. */
export function planHiddenFollowup(
  rows: readonly HiddenRow[], filter: ListKind, excluded: ReadonlySet<string>,
): FollowupPlan {
  const scope = rows.filter(({snapshot, item}) =>
    snapshot.id === item.id && (filter === 'all' || item.kind === filter));
  const {available, plan} = planFollowup(
    scope.map(row => row.snapshot), scope.map(row => row.item), excluded,
  );
  return {available, plan, skipped: rows.length - available.length};
}

/** Excluded tasks are still part of the preview and must be rechecked at confirmation. */
export function sameHiddenScope(a: FollowupPlan, b: FollowupPlan): boolean {
  if (a.skipped !== b.skipped || a.available.length !== b.available.length || !sameBatch(a.plan, b.plan)) {
    return false;
  }
  return a.available.every((item, index) => {
    const other = b.available[index];
    return item.id === other.id && item.kind === other.kind && item.attempts === other.attempts;
  });
}
