import {planBatch, selectBatch} from './scan-batch.ts';
import type {FollowupPlan} from './scan-followup.ts';
import type {ListItem, ListKind} from './scan-list.ts';
import type {ScanRecords} from './scan-queue.ts';

export type PinState = {
  items: ListItem[];
  total: number;
  completed: number;
  ineligible: number;
  missing: number;
};

/** Capture only the IDs in the checklist plan, across all its filtered pages. */
export function pinSelection(items: readonly ListItem[]): readonly string[] {
  return Object.freeze([...selectBatch(new Set(), items, true)]);
}

/** Resolve the pin against the full live work list, independently of recent batches. */
export function pinnedState(ids: readonly string[], current: readonly ListItem[], records: ScanRecords): PinState {
  const pinned = new Set(ids);
  const live = new Map(planBatch(current, pinned).items.map(item => [item.id, item]));
  const state: PinState = {items: [], total: pinned.size, completed: 0, ineligible: 0, missing: 0};
  for (const id of pinned) {
    const status = records.get(id)?.status;
    if (status === 'matched' || status === 'context') state.completed++;
    else if (status === 'ineligible') state.ineligible++;
    else {
      const item = live.get(id);
      if (item && (status !== 'error' || item.kind === 'error')) state.items.push(item);
      else state.missing++;
    }
  }
  return state;
}

/** A missing chapter blocks the whole preview, including attempts to reselect all. */
export function planPinned(state: PinState, filter: ListKind, excluded: ReadonlySet<string>): FollowupPlan {
  const available = state.missing ? [] : state.items.filter(item => filter === 'all' || item.kind === filter);
  const selected = new Set(available.map(item => item.id).filter(id => !excluded.has(id)));
  return {available, plan: planBatch(available, selected), skipped: state.total - available.length};
}
