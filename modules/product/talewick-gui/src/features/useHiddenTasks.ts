import {useMemo, useState} from 'react';
import {downloadText} from '@/features/shared';
import {hiddenPageSize as resultsPageSize} from '@/features/HiddenTasks';
import type {HistoryKind} from '@/model/scan-history';
import type {ListItem, ListKind} from '@/model/scan-list';
import type {BatchResults, ResultRow} from '@/model/scan-results';
import {hiddenRows} from '@/model/scan-hidden';
import {hiddenText} from '@/model/scan-hidden-text';

type Navigation = {
  batch?: BatchResults;
  kind: ListKind;
  history: HistoryKind;
  filter: ListKind;
  page: number;
  anchor?: ResultRow;
  downloadError: boolean;
};

export function useHiddenTasks(
  batch: BatchResults | undefined, current: readonly ListItem[], kind: ListKind, history: HistoryKind,
) {
  const fresh: Navigation = {batch, kind, history, filter:'all', page:0, downloadError:false};
  const [nav, setNav] = useState(fresh);
  if (nav.batch !== batch || nav.kind !== kind || nav.history !== history) setNav(fresh);
  const {filter, anchor} = nav;
  const all = useMemo(() => batch ? hiddenRows(batch.rows, current, kind, history) : [],
    [batch, current, kind, history]);
  const rows = useMemo(() => filter === 'all' ? all : all.filter(row => row.item.kind === filter), [all, filter]);
  const page = Math.min(nav.page, Math.max(0, Math.ceil(rows.length / resultsPageSize) - 1));

  // Keep the original order as a cursor when a retry resolves the selected chapter.
  const order = anchor?.order ?? 0;
  const cursor = rows.findIndex(row => row.snapshot.order >= order);
  const index = cursor < 0 ? rows.length : cursor;
  const selected = rows[index]?.snapshot.id === anchor?.id ? rows[index] : undefined;
  const prev = rows[index - 1];
  const next = rows[selected ? index + 1 : index];
  function locate(id: string, fromSummary = false) {
    const index = (fromSummary ? all : rows).findIndex(row => row.item.id === id);
    if (index < 0) return false;
    setNav({...nav, filter:fromSummary ? 'all' : filter, page:Math.floor(index / resultsPageSize),
      anchor:(fromSummary ? all : rows)[index].snapshot, downloadError:false});
    return true;
  }
  return {
    all, rows, page, filter, anchor, prev, next, selected, locate, downloadError:nav.downloadError,
    navigate(value: ListKind, target = 0) {
      setNav({...fresh, filter:value, page:target});
    },
    download() {
      try {
        const text = hiddenText(rows, filter, kind, history);
        if (text) downloadText('最近批次筛选外待处理.txt', text);
        setNav({...nav, downloadError:!text});
      } catch {
        setNav({...nav, downloadError:true});
      }
    },
  };
}
