import {filterPinReview, type ReviewFilter, type ReviewRow} from './scan-pin-review.ts';

export type LiveFilter = 'all' | 'remaining' | 'completed' | 'ineligible' | 'changed';
export const liveLabels: Record<LiveFilter, string> = {
  all: '全部当前状态', remaining: '当前待处理', completed: '当前已核对',
  ineligible: '当前不适用', changed: '此后已再核对',
};
export const reviewPageSize = 8;

function matchesLive(row: ReviewRow, live: LiveFilter): boolean {
  switch (live) {
    case 'all': return true;
    case 'remaining': return row.now === 'pending' || row.now === 'error';
    case 'completed': return row.now === 'matched' || row.now === 'context';
    case 'ineligible': return row.now === 'ineligible';
    case 'changed': return row.attempts > row.snapshot.attempts;
  }
}

/** Keep the anchor in snapshot order even if a live update removes it from the intersection. */
export function reviewNavigation(
  rows: readonly ReviewRow[], filter: ReviewFilter, live: LiveFilter, anchor?: string,
) {
  const history = filterPinReview(rows, filter);
  const origin = history.find(row => row.snapshot.id === anchor && row.now !== 'missing');
  const visible: ReviewRow[] = [];
  let selected: ReviewRow | undefined;
  let prev: ReviewRow | undefined;
  let next: ReviewRow | undefined;
  let passed = false;
  for (const row of history) {
    if (row === origin) passed = true;
    if (!matchesLive(row, live)) continue;
    visible.push(row);
    // Unavailable rows occupy a slot in the panel, but are never navigation targets.
    if (!origin || row.now === 'missing') continue;
    if (row === origin) selected = row;
    else if (!passed) prev = row;
    else next ??= row;
  }
  const target = selected ?? next ?? prev;
  const page = target ? Math.floor(visible.indexOf(target) / reviewPageSize) : 0;
  return {rows: visible, anchor: origin, selected, prev, next, target, page};
}
