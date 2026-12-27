import type {ChangeRow} from './scan-comparison.ts';
import {planFollowup, type FollowupPlan} from './scan-followup.ts';
import type {ListItem} from './scan-list.ts';
import type {ResultRow} from './scan-results.ts';

/** Use the full filtered comparison in its original order and the unfiltered live work list. */
export function planComparisonFollowup(
  rows: readonly ChangeRow[], current: readonly ListItem[], excluded: ReadonlySet<string>,
): FollowupPlan {
  const latest = new Map<string, ResultRow>();
  for (const row of rows) {
    // Only omitted chapters fall back to the prior batch. A newer result takes precedence.
    const result = row.current ?? row.previous;
    if (result && result.id === row.id && !latest.has(row.id)) latest.set(row.id, result);
  }
  const followup = planFollowup([...latest.values()], current, excluded);
  return {...followup, skipped: rows.length - followup.available.length};
}

/** An open comparison filter can hide previous-only work. Count across the full pair.
 * A stopped batch still records every planned ID, including its unprocessed tail. */
export function countLeavingComparison(
  allRows: readonly ChangeRow[], current: readonly ListItem[], selected: readonly ListItem[],
): number {
  const remaining = new Set(current.map(item => item.id));
  for (const item of selected) remaining.delete(item.id);
  return allRows.filter(row => !row.current && row.previous && remaining.has(row.id)).length;
}
