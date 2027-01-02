import {useEffect, useMemo, useState} from 'react';
import {scanChapterHits, type ChapterScan} from '@/model/chapter-hit-scan';
import {applyScanResult, scanEntries, scanQueue, type ScanRecords, type ScanView} from '@/model/scan-queue';
import type {ComparisonEntry} from '@/model/comparison-overview';
import type {ComparisonQuery} from '@/model/comparison-find';
import {historyCounts, historyGroup, recentIds, rememberBatch, type HistoryKind} from '@/model/scan-history';
import {buildScanList, filterScanHistory, type ListItem, type ListKind} from '@/model/scan-list';
import {planBatch, sameBatch, selectBatch, type BatchPlan} from '@/model/scan-batch';
import {reviewNavigation, reviewPageSize, type LiveFilter} from '@/model/scan-review-navigation';
import {buildPinReview, capturePinReview, planPinReview, type ReviewFilter, type ReviewSnapshot} from '@/model/scan-pin-review';
import {captureResults, type BatchResults, type ResultFilter, type ResultRow} from '@/model/scan-results';
import {planFollowup, type FollowupPlan} from '@/model/scan-followup';
import {countLeavingComparison, planComparisonFollowup} from '@/model/scan-comparison-followup';
import type {ChangeFilter} from '@/model/scan-comparison';
import {hiddenRows} from '@/model/scan-hidden';
import {planHiddenFollowup, sameHiddenScope} from '@/model/scan-hidden-followup';
import {remainingByOutcome} from '@/model/scan-remaining';
import {usePinnedTasks} from '@/features/usePinnedTasks';
import {pinSelection, pinnedState, planPinned} from '@/model/scan-pinned';
import {useHiddenTasks} from '@/features/useHiddenTasks';
import {useBatchComparison, useBatchResults} from '@/features/useBatchResults';

type Job = {
  kind: 'pending' | 'error' | 'selected';
  tasks: Pick<ListItem, 'id' | 'kind'>[];
  plan?: BatchPlan;
  pinBaseline?: ResultRow[];
  fromResults?: boolean;
  failed: number;
  ineligible: number;
  cursor: number;
  target?: string;
  preserveOnFailure?: boolean;
};
type Followup = {scope: FollowupPlan; excluded: ReadonlySet<string>} & (
  {source: 'results'; filter: ResultFilter} | {source: 'comparison'; filter: ChangeFilter} |
  {source: 'review'; filter: ReviewFilter; live: LiveFilter; snapshot: ReviewSnapshot} |
  {source: 'pinned'; filter: ListKind; ids: readonly string[]} |
  {source: 'hidden'; filter: ListKind; kind: ListKind; history: HistoryKind}
);

type Progress = {
  started: boolean;
  view: ScanView;
  records: ScanRecords;
  attempts: ReadonlyMap<string, number>;
  job?: Job;
  selected: ReadonlySet<string>;
  pinnedIds?: readonly string[];
  pinRun?: {
    snapshot: ReviewSnapshot;
    stopped: boolean;
    filter: ReviewFilter;
    live: LiveFilter;
    page: number;
    expanded: boolean;
    anchor?: string;
  };
  preview?: BatchPlan;
  followup?: Followup;
  seen: ReadonlySet<string>;
  previousBatch?: BatchResults;
  lastBatch?: BatchResults;
  fromHidden?: boolean;
  notice: string;
  completedId?: string;
};
const empty: Progress = {started:false, seen:new Set(), view:'all', selected:new Set(), records:new Map(), attempts:new Map(), notice:''};

// Both stopping before the first slice and completing the last one publish exactly once.
// Ordinary batches advance history without replacing the last dedicated pin run.
function publishBatch(job: Job, records: ScanRecords, attempts: ReadonlyMap<string, number>): Partial<Progress> {
  if (!job.plan) return {};
  const lastBatch = captureResults(job.plan, job.cursor, records, attempts);
  if (!job.pinBaseline) return {lastBatch};
  return {
    lastBatch,
    pinRun:{snapshot:capturePinReview(job.pinBaseline, lastBatch), stopped:lastBatch.stopped,
      filter:'all', live:'all', page:0, expanded:true},
  };
}

function batchSummary(job: Job, stopped = false) {
  const remaining = job.tasks.length - job.cursor;
  const phase = stopped ? '已停止' : remaining ? '进行中' : '结束';
  const success = job.cursor - job.failed - job.ineligible;
  const rest = !stopped || !remaining ? '' : job.fromResults
    ? ` 剩余 ${remaining} 章未执行，可从最近批次明细重新预览。清单保留原有勾选。`
    : ` 剩余 ${remaining} 章仍勾选，可重新预览后继续。`;
  return `已选核对${phase} · 已处理 ${job.cursor} / ${job.tasks.length} 章，核对成功 ${success} 章，失败 ${job.failed} 章，不适用 ${job.ineligible} 章。${rest}`;
}

function retrySummary(job: Job, stopped: boolean) {
  return `重试${stopped ? '已停止' : '结束'} · 已处理 ${job.cursor} / ${job.tasks.length} 章，核对成功 ${job.cursor - job.failed} 章，仍失败 ${job.failed} 章。`;
}

/** The comparison remounts on source changes and clears on every filter edit.
 * Jobs capture IDs once. Failures stay visible but are never enqueued automatically. */
export function useChapterScan(entries: ComparisonEntry[], query: ComparisonQuery, enabled: boolean, listKind: ListKind, historyKind: HistoryKind) {
  const [progress, setProgress] = useState(empty);
  if (!enabled && progress !== empty) setProgress(empty);
  const {started, view, records, attempts, job, notice, completedId, selected, preview, lastBatch} = enabled ? progress : empty;
  const chapters = useMemo(() => new Map(entries.map(entry => [entry.id, entry])), [entries]);
  const results = useMemo(() => Array.from(records.values()), [records]);
  const visible = useMemo(() => scanEntries(entries, records, view), [entries, records, view]);

  const {previousBatch, seen, pinnedIds, pinRun} = enabled ? progress : empty;
  const groupOf = useMemo(() => {
    const recent = recentIds(previousBatch, lastBatch);
    return (id: string) => historyGroup(id, seen, recent);
  }, [previousBatch, lastBatch, seen]);
  // Count each range under the active status, before narrowing to a batch range.
  const byStatus = useMemo(() => started && !job
    ? buildScanList(entries, records, attempts, listKind) : undefined,
  [started, job, entries, records, attempts, listKind]);
  const counts = useMemo(() => historyCounts(byStatus?.items ?? [], groupOf), [byStatus, groupOf]);
  const list = useMemo(() => byStatus && filterScanHistory(byStatus, historyKind, groupOf),
    [byStatus, historyKind, groupOf]);
  const plan = useMemo(() => planBatch(list?.items ?? [], selected), [list, selected]);

  const detail = useBatchResults(lastBatch);
  const comparison = useBatchComparison(previousBatch, lastBatch);
  const rows = detail?.rows;
  // The results filter spans every page and is independent of checklist visibility.
  const current = useMemo(() => (lastBatch || pinnedIds) && byStatus
    ? listKind === 'all' ? byStatus.items : buildScanList(entries, records, attempts, 'all').items
    : [], [lastBatch, pinnedIds, byStatus, listKind, entries, records, attempts]);
  const pinned = usePinnedTasks(pinnedIds, current, records);
  const snapshot = pinRun?.snapshot;
  const stopped = pinRun?.stopped ?? false;
  const review = useMemo(() => snapshot && byStatus
    ? buildPinReview(snapshot, stopped, current, records, attempts) : undefined,
    [snapshot, stopped, byStatus, current, records, attempts]);
  const reviewNav = useMemo(() => pinRun && review
    ? reviewNavigation(review.rows, pinRun.filter, pinRun.live, pinRun.anchor) : undefined,
    [review, pinRun]);
  const reviewPage = pinRun && reviewNav
    ? Math.min(pinRun.page, Math.max(0, Math.ceil(reviewNav.rows.length / reviewPageSize) - 1)) : 0;
  const hidden = useHiddenTasks(lastBatch, current, listKind, historyKind);
  // The comparison shortcut opens all statuses, independent of the checklist filters.
  const earlierCount = useMemo(() => comparison
    ? current.reduce((n, item) => n + Number(groupOf(item.id) === 'earlier'), 0) : 0,
  [Boolean(comparison), current, groupOf]);
  const scope = useMemo(() => rows && !job ? planFollowup(rows, current, new Set()) : undefined,
    [rows, current, job]);
  const changes = comparison?.expanded ? comparison.rows : undefined;
  const comparisonScope = useMemo(() => changes && !job
    ? planComparisonFollowup(changes, current, new Set()) : undefined, [changes, current, job]);
  const followup = enabled ? progress.followup : undefined;
  const recovery = useMemo(() => progress.fromHidden && comparison && !job
    ? remainingByOutcome(comparison.batch.rows, current) : undefined,
  [progress.fromHidden, comparison?.batch, job, current]);

  useEffect(() => {
    if (!job || !enabled) return;
    const timer = window.setTimeout(() => {
      let updated = records;
      const counts = new Map(attempts);
      const remaining = new Set(selected);
      let {cursor, failed, ineligible} = job;
      const deadline = performance.now() + 8;
      while (cursor < job.tasks.length && cursor - job.cursor < 8) {
        const {id, kind} = job.tasks[cursor++];
        const entry = chapters.get(id);
        remaining.delete(id);
        if (!entry) {failed++; continue;}
        let result: ChapterScan;
        try {result = scanChapterHits(entry, query);}
        catch {result = {status:'error', reason:'本章计算失败，请单独重试。'};}
        updated = applyScanResult(updated, id, kind, result);
        counts.set(id, (counts.get(id) ?? 0) + 1);
        if (result.status === 'error') {
          failed++;
          // A single check outside the checklist must not consume a still-actionable selection.
          if (job.preserveOnFailure && selected.has(id)) remaining.add(id);
        }
        if (result.status === 'ineligible') ineligible++;
        if (performance.now() >= deadline) break;
      }
      const next = {...job, cursor, failed, ineligible};
      const finished = cursor === job.tasks.length;
      let message = '';
      if (job.kind === 'selected') {
        message = batchSummary(next);
      } else if (job.target) {
        const failed = updated.get(job.target)?.status === 'error';
        message = job.kind === 'error' ? (failed ? '本章重试后仍失败。' : '本章重试成功。')
          : (failed ? '优先核对失败。' : '本章已优先核对。');
      } else if (job.kind === 'error') {
        message = finished ? retrySummary(next, false) : `已重试 ${cursor} / ${job.tasks.length} 章`;
      }
      // Clearing, pausing or replacing a job invalidates an already queued callback.
      setProgress(prev => prev === progress ? {
        ...prev, selected:remaining, records:updated, attempts:counts, job:finished ? undefined : next,
        // Store the result alongside the final slice, before any later retries.
        ...(finished ? publishBatch(next, updated, counts) : {}),
        view:job.target ? 'all' : view, notice:message, completedId:job.target,
      } : prev);
    }, 16);
    return () => window.clearTimeout(timer);
  }, [enabled, job, chapters, query, progress, attempts, records, view, selected]);

  function begin(kind: ListItem['kind'], target?: string) {
    if (!enabled || job || (!target && view !== 'all') || (!started && (target || kind === 'error'))) return;
    const ids = scanQueue(entries, records, kind, target);
    if (!ids.length) return;
    setProgress(prev => prev === progress ? {
      ...prev, started:true, preview:undefined, followup:undefined, completedId:undefined, notice:'',
      job:{kind, tasks:ids.map(id => ({id, kind})), target, cursor:0, failed:0, ineligible:0,
        preserveOnFailure:Boolean(target && (pinnedIds?.includes(target) || hidden.all.some(row => row.item.id === target)))},
    } : prev);
  }

  function runBatch(confirmed: BatchPlan, source: Followup['source'] | 'checklist') {
    // Freeze both ID and intent. A newly failed first attempt never becomes a retry in this run.
    const fixed = source === 'pinned' || source === 'review';
    if (fixed && (!pinned.state || pinned.state.missing)) return;
    // Snapshot all outstanding members before filtering or exclusions. Keep metadata only.
    const pinBaseline = fixed && pinned.state
      ? captureResults(planPinned(pinned.state, 'all', new Set()).plan, 0, records, attempts).rows
      : undefined;
    const batch: Job = {
      pinBaseline,
      kind:'selected', plan:confirmed, tasks:confirmed.items, cursor:0, failed:0, ineligible:0,
      fromResults:source !== 'checklist', preserveOnFailure:source === 'hidden' || fixed,
    };
    setProgress(prev => prev === progress ? {
      // Only confirmed batches advance the pair. Finishing or stopping publishes the second side.
      ...prev, fromHidden:source === 'hidden', seen:rememberBatch(prev.seen, confirmed.items),
      view:'all', job:batch, previousBatch:prev.lastBatch, lastBatch:undefined,
      preview:undefined, followup:undefined, completedId:undefined, notice:batchSummary(batch),
    } : prev);
  }

  function openFollowup(draft: Followup) {
    if (!draft.scope.available.length || job) return;
    setProgress(prev => prev === progress ? {...prev, preview:undefined, followup:draft} : prev);
  }

  return {
    review, reviewNav, reviewPage, reviewFilter:pinRun?.filter ?? 'all' as const,
    reviewLive:pinRun?.live ?? 'all' as const, reviewExpanded:pinRun?.expanded ?? false,
    filterReview(filter: ReviewFilter, live: LiveFilter) {
      if (!pinRun || job || (pinRun.filter === filter && pinRun.live === live)) return;
      setProgress(prev => prev === progress ? {
        ...prev, pinRun:{...pinRun, filter, live, page:0, anchor:undefined},
        followup:prev.followup?.source === 'review' ? undefined : prev.followup,
      } : prev);
    },
    pageReview(page: number) {
      if (!pinRun || !reviewNav || !Number.isInteger(page) || page < 0 || page * reviewPageSize >= reviewNav.rows.length) return;
      setProgress(prev => prev === progress ? {...prev, pinRun:{...pinRun, page, anchor:undefined}} : prev);
    },
    expandReview(expanded: boolean) {
      if (pinRun && !job) setProgress(prev => prev === progress ? {...prev, pinRun:{...pinRun, expanded}} : prev);
    },
    locateReview(id: string) {
      if (!pinRun || !reviewNav || !chapters.has(id)) return false;
      const index = reviewNav.rows.findIndex(row => row.snapshot.id === id && row.now !== 'missing');
      if (index < 0) return false;
      // Reveal the chapter without discarding any preview or changing its selection.
      setProgress(prev => prev === progress ? {
        ...prev, view:'all', completedId:undefined,
        pinRun:{...pinRun, page:Math.floor(index / reviewPageSize), anchor:id},
      } : prev);
      return true;
    },
    returnToReview() {
      if (!pinRun || !reviewNav) return;
      setProgress(prev => prev === progress ? {
        ...prev, pinRun:{...pinRun, expanded:true, page:reviewNav.page, anchor:reviewNav.target?.snapshot.id},
      } : prev);
    },
    previewReview() {
      if (!pinRun || !review || !reviewNav || !pinned.state || pinned.state.missing) return;
      const excluded = new Set<string>();
      openFollowup({
        source:'review', filter:pinRun.filter, live:pinRun.live, snapshot:pinRun.snapshot, excluded,
        scope:planPinReview({...review, rows:reviewNav.rows}, 'all', excluded),
      });
    },
    list, pinned, hidden, recovery, counts, groupOf, selected, plan, preview, detail, comparison, followup, available:scope?.available.length ?? 0,
    earlierCount, comparisonAvailable:comparisonScope?.available.length ?? 0,
    leaving:comparison && followup && followup.source !== 'results'
      ? countLeavingComparison(comparison.batch.rows, current, followup.scope.plan.items) : 0,
    confirmBatch() {
      if (list && preview && plan.items.length && sameBatch(preview, plan)) runBatch(plan, 'checklist');
    },
    previewFollowup() {
      if (detail && scope) openFollowup({source:'results', filter:detail.filter, scope, excluded:new Set()});
    },
    pin() {
      if (pinnedIds || !list || !plan.items.length || job) return;
      const ids = pinSelection(plan.items);
      if (ids.length) setProgress(prev => prev === progress
        ? {...prev, pinnedIds:ids, preview:undefined, followup:undefined} : prev);
    },
    releasePin() {
      setProgress(prev => prev.pinnedIds === pinnedIds && !prev.job
        ? {...prev, pinnedIds:undefined, pinRun:undefined,
          followup:prev.followup?.source === 'pinned' || prev.followup?.source === 'review' ? undefined : prev.followup}
        : prev);
    },
    previewPinned() {
      if (!list || !pinnedIds || !pinned.state) return;
      openFollowup({
        source:'pinned', ids:pinnedIds, filter:pinned.filter, excluded:new Set(),
        scope:planPinned(pinned.state, pinned.filter, new Set()),
      });
    },
    previewHidden() {
      if (!lastBatch || !list || !hidden.rows.length) return;
      openFollowup({
        source:'hidden', filter:hidden.filter, kind:listKind, history:historyKind, excluded:new Set(),
        scope:planHiddenFollowup(hidden.all, hidden.filter, new Set()),
      });
    },
    previewComparison() {
      if (comparison && comparisonScope) openFollowup({
        source:'comparison', filter:comparison.filter, scope:comparisonScope, excluded:new Set(),
      });
    },
    include(ids: string[], checked: boolean, replace = false) {
      if (!list || !followup) return;
      setProgress(prev => {
        if (!prev.followup || prev.lastBatch !== lastBatch || prev.pinnedIds !== pinnedIds ||
            prev.followup.source !== followup.source ||
            prev.followup.filter !== followup.filter) return prev;
        const excluded = replace ? new Set(prev.followup.scope.available.map(item => item.id))
          : new Set(prev.followup.excluded);
        for (const id of ids) {
          if (checked) excluded.delete(id);
          else excluded.add(id);
        }
        // A checkbox changes the selection, never the set of chapters offered by this preview.
        const {available, skipped} = prev.followup.scope;
        const included = new Set(available.map(item => item.id).filter(id => !excluded.has(id)));
        const plan = planBatch(available, included);
        return {...prev, followup:{...prev.followup, excluded, scope:{available, skipped, plan}}};
      });
    },
    cancelFollowup(source: Followup['source']) {
      setProgress(prev => prev.followup?.source === source ? {...prev, followup:undefined} : prev);
    },
    confirmFollowup() {
      if (!list || !followup || job || !followup.scope.plan.items.length) return;
      const live = buildScanList(entries, records, attempts, 'all').items;
      let fresh: FollowupPlan | undefined;
      if (followup.source === 'review') {
        if (pinRun && pinnedIds && pinRun.snapshot === followup.snapshot && pinRun.filter === followup.filter &&
            pinRun.live === followup.live &&
            !pinnedState(pinnedIds, live, records).missing) {
          const latest = buildPinReview(pinRun.snapshot, pinRun.stopped, live, records, attempts);
          const {rows} = reviewNavigation(latest.rows, pinRun.filter, pinRun.live);
          const updated = planPinReview({...latest, rows}, 'all', followup.excluded);
          if (sameHiddenScope(followup.scope, updated)) fresh = updated;
        }
      } else if (followup.source === 'pinned') {
        if (pinnedIds === followup.ids && pinned.filter === followup.filter) {
          const updated = planPinned(pinnedState(pinnedIds, live, records), pinned.filter, followup.excluded);
          if (sameHiddenScope(followup.scope, updated)) fresh = updated;
        }
      } else if (followup.source === 'hidden') {
        if (lastBatch && followup.kind === listKind && followup.history === historyKind &&
            followup.filter === hidden.filter) {
          const candidates = hiddenRows(lastBatch.rows, live, listKind, historyKind);
          const updated = planHiddenFollowup(candidates, hidden.filter, followup.excluded);
          if (sameHiddenScope(followup.scope, updated)) fresh = updated;
        }
      } else if (followup.source === 'comparison') {
        if (comparison?.expanded && comparison.filter === followup.filter) {
          fresh = planComparisonFollowup(comparison.rows, live, followup.excluded);
        }
      } else if (detail && detail.filter === followup.filter) {
        fresh = planFollowup(detail.rows, live, followup.excluded);
      }
      if (!fresh || !sameBatch(followup.scope.plan, fresh.plan) || fresh.skipped !== followup.scope.skipped) {
        setProgress(prev => prev === progress
          ? {...prev, followup:undefined, notice:'章节状态已变化，请重新预览核对范围。'} : prev);
        return;
      }
      runBatch(fresh.plan, followup.source);
    },
    batching:job?.kind === 'selected',
    select(items: readonly ListItem[], checked: boolean) {
      setProgress(prev => prev.started && !prev.job ? {
        ...prev, selected:selectBatch(prev.selected, items, checked), preview:undefined,
      } : prev);
    },
    clearSelection() {
      setProgress(prev => prev.started && !prev.job ? {...prev, selected:new Set(), preview:undefined} : prev);
    },
    previewBatch() {
      if (plan.items.length) setProgress(prev => prev === progress ? {...prev, preview:plan, followup:undefined} : prev);
    },
    cancelPreview() {
      setProgress(prev => prev.preview ? {...prev, preview:undefined} : prev);
    },
    results, started, view, visible, byId:records, attempts, notice, completedId,
    running:Boolean(job), targeting:Boolean(job?.target), retrying:job?.kind === 'error' && !job.target,
    start: () => begin('pending'),
    retry: () => begin('error'),
    target: (id: string) => begin(records.has(id) ? 'error' : 'pending', id),
    pause() {
      setProgress(prev => prev.job ? {
        ...prev, job:undefined,
        ...publishBatch(prev.job, prev.records, prev.attempts),
        notice:prev.job.kind === 'selected' ? batchSummary(prev.job, true)
          : prev.job.kind === 'error' ? retrySummary(prev.job, true) : '',
      } : prev);
    },
    clear() {setProgress(empty);},
    revealChapter() {
      if (started && !job && view !== 'all') setProgress({...progress, view:'all', completedId:undefined});
    },
    show(next: ScanView) {
      if (started && !job && scanEntries(entries, records, next).length) {
        setProgress({...progress, preview:undefined, followup:undefined, view:next, completedId:undefined, notice:completedId ? '' : notice});
      }
    },
  };
}
