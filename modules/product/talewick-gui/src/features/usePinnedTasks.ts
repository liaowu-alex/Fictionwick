import {useMemo, useState} from 'react';
import {pinnedPageSize} from '@/features/PinnedTasks';
import type {ListItem, ListKind} from '@/model/scan-list';
import type {ScanRecords} from '@/model/scan-queue';
import {pinnedState} from '@/model/scan-pinned';

type Navigation = {
  ids?: readonly string[];
  filter: ListKind;
  page: number;
  anchor?: string;
  downloadError: boolean;
};

export function usePinnedTasks(ids: readonly string[] | undefined, current: readonly ListItem[], records: ScanRecords) {
  const fresh: Navigation = {ids, filter:'all', page:0, downloadError:false};
  const [nav, setNav] = useState(fresh);
  if (nav.ids !== ids) setNav(fresh);
  const {filter, anchor} = nav;
  const state = useMemo(() => ids && pinnedState(ids, current, records), [ids, current, records]);
  const rows = useMemo(() => state?.items.filter(item => filter === 'all' || item.kind === filter) ?? [],
    [state, filter]);
  const page = Math.min(nav.page, Math.max(0, Math.ceil(rows.length / pinnedPageSize) - 1));

  // A completed chapter can disappear from rows while its result still owns focus.
  const order = useMemo(() => new Map(ids?.map((id, i) => [id, i])), [ids]);
  const position = anchor ? order.get(anchor) : undefined;
  const index = position === undefined ? -1 : rows.findIndex(item => order.get(item.id)! >= position);
  const selected = rows[index]?.id === anchor ? rows[index] : undefined;
  const prev = rows[(index < 0 ? rows.length : index) - 1];
  const next = rows[selected ? index + 1 : index];

  return {
    state, rows, page, filter, anchor, selected, prev, next, downloadError:nav.downloadError,
    navigate(value: ListKind, target = 0) {
      setNav({...fresh, filter:value, page:target});
    },
    locate(id: string) {
      const i = rows.findIndex(item => item.id === id);
      if (i < 0) return false;
      setNav({...nav, page:Math.floor(i / pinnedPageSize), anchor:id, downloadError:false});
      return true;
    },
    setDownloadError(downloadError: boolean) {setNav({...nav, downloadError});},
  };
}
