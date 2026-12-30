import type {ChangeRow} from './scan-comparison.ts';
import type {ListItem} from './scan-list.ts';

/** Count outstanding tasks by what happened at confirmation, even after a later single retry. */
export function remainingByOutcome(rows: readonly ChangeRow[], live: readonly ListItem[]) {
  const outstanding = new Set(live.map(item => item.id));
  const counts = {omitted:0, unprocessed:0, error:0};
  for (const {id, previous, current} of rows) {
    const snapshot = current ?? previous;
    if (!snapshot || snapshot.id !== id || !outstanding.delete(id)) continue;
    if (snapshot.status !== 'error' && snapshot.status !== 'unprocessed') continue;
    counts[current ? snapshot.status : 'omitted']++;
  }
  return counts;
}
