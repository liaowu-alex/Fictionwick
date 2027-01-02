import {useEffect, useMemo, useRef, useState, type Ref} from 'react';
import {Button} from '@/components/base/buttons/button';
import {Checkbox} from '@/components/base/checkbox/checkbox';
import {liveLabels, type LiveFilter} from '@/model/scan-review-navigation';
import {reviewLabels, type ReviewFilter, type ReviewRow} from '@/model/scan-pin-review';
import type {HiddenRow} from '@/model/scan-hidden';
import type {ListKind} from '@/model/scan-list';
import type {FollowupPlan} from '@/model/scan-followup';
import {resultLabels, type ResultFilter} from '@/model/scan-results';
import {changeLabels, type ChangeFilter, type ChangeRow} from '@/model/scan-comparison';

type FollowupPreviewProps = {
  scope: FollowupPlan;
  excluded: ReadonlySet<string>;
  onInclude: (ids: string[], checked: boolean, replace?: boolean) => void;
  onConfirm: () => void;
  onCancel: () => void;
  headingRef: Ref<HTMLHeadingElement>;
} & ({source?: 'results'; filter: ResultFilter} | {source: 'comparison'; filter: ChangeFilter; rows: readonly ChangeRow[]; leaving: number} | {source: 'hidden'; filter: ListKind; rows: readonly HiddenRow[]; leaving: number} |
  {source: 'pinned'; filter: ListKind; leaving: number} |
  {source: 'review'; filter: ReviewFilter; live: LiveFilter; rows: readonly ReviewRow[]; leaving: number});

const PAGE_SIZE = 8;
const pinnedLabels: Record<ListKind, string> = {all: '全部固定待处理', error: '固定失败', pending: '固定未核对'};
const hiddenLabels: Record<ListKind, string> = {all: '全部筛选外', error: '筛选外失败', pending: '筛选外未核对'};

export function FollowupPreview(props: FollowupPreviewProps) {
  const {scope, excluded, onInclude, onConfirm, onCancel, headingRef} = props;
  const comparing = props.source === 'comparison';
  const hidden = props.source === 'hidden';
  const pinned = props.source === 'pinned';
  const reviewing = props.source === 'review';
  const action = reviewing ? '剩余核对' : pinned ? '固定核对' : hidden ? '筛选外核对' : comparing ? '对比核对' : '继续核对';
  const title = `${action}预览`;
  const reviewSource = props.source === 'review' ? props.rows : undefined;
  const reviewRows = useMemo(() => new Map(reviewSource?.map(row => [row.snapshot.id, row.snapshot])), [reviewSource]);
  const filterLabel = props.source === 'review' ? `${reviewLabels[props.filter]} · ${liveLabels[props.live]}`
    : props.source === 'pinned' ? pinnedLabels[props.filter] : props.source === 'hidden' ? hiddenLabels[props.filter] : props.source === 'comparison' ? changeLabels[props.filter] : resultLabels[props.filter];
  const rows = props.source === 'comparison' ? props.rows : undefined;
  const comparisonRows = useMemo(() => new Map(rows?.map(row => [row.id, row])), [rows]);
  const hiddenSourceRows = props.source === 'hidden' ? props.rows : undefined;
  const hiddenRows = useMemo(() => new Map(hiddenSourceRows?.map(row => [row.item.id, row])), [hiddenSourceRows]);
  const mixed = (comparing || hidden || pinned || reviewing) && scope.available.some(item => item.kind === 'pending') &&
    scope.available.some(item => item.kind === 'error');
  function chooseOnly(kind: 'pending' | 'error') {
    onInclude(scope.available.filter(item => item.kind === kind).map(item => item.id), true, true);
  }
  const [page, setPage] = useState(0);
  const pageRef = useRef<HTMLParagraphElement>(null);
  const pageFocus = useRef(false);
  const pages = Math.max(1, Math.ceil(scope.available.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  if (page !== currentPage) setPage(currentPage);
  useEffect(() => {
    if (!pageFocus.current) return;
    pageFocus.current = false;
    // Wait for the pressed button to release focus, including when the last page hides it.
    const frame = requestAnimationFrame(() => {
      pageRef.current?.focus({preventScroll:true});
      pageRef.current?.scrollIntoView({block:'center', behavior:'instant'});
    });
    return () => cancelAnimationFrame(frame);
  }, [currentPage]);
  const start = currentPage * PAGE_SIZE;
  const visible = scope.available.slice(start, start + PAGE_SIZE);
  const included = scope.plan.items.length;
  const excludedCount = scope.available.length - included;
  function turnPage(next: number) {
    if (next < 0 || next >= pages || next === currentPage) return;
    pageFocus.current = true;
    setPage(next);
  }

  return <section aria-label={title} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-button-default p-3">
    <h5 ref={headingRef} tabIndex={-1} className="text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">{title}</h5>
    <p className="text-caption-1-regular text-text-secondary">{reviewing
      ? `按「${filterLabel}」全部页的原顺序列出仍需处理的章节。已核对和不适用的章会跳过。按当前状态决定首次核对或重试。`
      : pinned
      ? `按「${filterLabel}」全部页的固定顺序处理，依实时状态决定首次核对或重试。独立于原清单筛选和勾选。取消不会执行或解除固定。跳过数包含已核对、不适用和当前筛选外的章节。`
      : hidden
      ? `按「${filterLabel}」全部页的原批次顺序处理，依当前状态决定首次核对或重试。主清单勾选不影响本次范围。取消会保留原页和勾选。`
      : comparing
      ? `按「${filterLabel}」全部页的对比顺序处理，独立于清单勾选。`
      : `按「${filterLabel}」全部页的原顺序处理，独立于待处理清单。`}</p>
    <p role="status" className="text-body-2-regular">可处理 {scope.available.length} 章 · 本次选择 {scope.plan.items.length} 章（首次核对 {scope.plan.pending}、重试 {scope.plan.errors}）· 本次排除 {excludedCount} 章 · 已跳过 {scope.skipped} 章</p>
    {scope.available.length > 1 && <div className="flex flex-wrap gap-2">
      {mixed && <>
        <Button type="button" size="small" variant="secondary" onClick={() => chooseOnly('pending')}>只选首次核对</Button>
        <Button type="button" size="small" variant="secondary" onClick={() => chooseOnly('error')}>只选重试</Button>
      </>}
      <Button type="button" size="small" variant="secondary" disabled={!scope.available.length || included === scope.available.length}
        onClick={() => onInclude(scope.available.map(item => item.id), true)}>全选可处理章</Button>
      <Button type="button" size="small" variant="secondary" disabled={included === 0}
        onClick={() => onInclude(scope.available.map(item => item.id), false)}>清空本次选择</Button>
    </div>}
    {pages > 1 && <>
      <p ref={pageRef} tabIndex={-1} className="text-caption-1-regular text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">显示 {visible.length ? start + 1 : 0}–{visible.length ? start + visible.length : 0} / {scope.available.length} 项 · 第 {currentPage + 1} / {pages} 页</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="small" variant="secondary" disabled={currentPage === 0} onClick={() => turnPage(currentPage - 1)}>上一页预览</Button>
        <Button type="button" size="small" variant="secondary" disabled={currentPage + 1 >= pages} onClick={() => turnPage(currentPage + 1)}>下一页预览</Button>
      </div>
    </>}
    <div role="group" aria-label={`本次${action}章节`} className="flex min-w-0 flex-col gap-2">
      {visible.map((item, index) => {
        const number = start + index + 1;
        const {before, after, beforeIndex, afterIndex} = item.entry;
        const previous = reviewRows.get(item.id);
        const hiddenRow = hiddenRows.get(item.id);
        const comparisonRow = comparisonRows.get(item.id);
        const relevant = comparisonRow?.current ?? comparisonRow?.previous;
        return <div key={item.id} role="group" aria-label={`${action}第 ${number} 项详情`}
          className="flex min-w-0 shrink-0 flex-col gap-2 rounded-xl border border-border-button-default p-3">
          <Checkbox aria-label={`${action}第 ${number} 项`} isSelected={!excluded.has(item.id)}
            onChange={checked => onInclude([item.id], checked)} className="min-w-0">
            <span className="wrap-anywhere">第 {number} 项 · {item.kind === 'pending' ? '首次核对' : '重试'} · 已尝试 {item.attempts} 次</span>
          </Checkbox>
          {previous && <p className="wrap-anywhere text-caption-1-regular text-text-secondary">
            上次固定核对第 {previous.order} 项 · {previous.status === 'omitted' ? '未纳入' : resultLabels[previous.status]} · 当时累计尝试 {previous.attempts} 次
          </p>}
          {hidden && hiddenRow && <div className="flex min-w-0 flex-col gap-1 text-caption-1-regular text-text-secondary">
            <p>最近批次第 {hiddenRow.snapshot.order} 项 · 当时：{resultLabels[hiddenRow.snapshot.status]} · 累计尝试 {hiddenRow.snapshot.attempts} 次</p>
            {hiddenRow.snapshot.reason && <p className="whitespace-pre-wrap wrap-anywhere">当时原因：{hiddenRow.snapshot.reason}</p>}
            <p>现在：{item.kind === 'pending' ? '未核对' : '失败'} · 当前动作：{item.kind === 'pending' ? '首次核对' : '重试'} · 累计尝试 {item.attempts} 次</p>
            <p>隐藏原因：{hiddenRow.byStatus && hiddenRow.byHistory ? '状态筛选和批次范围筛选' : hiddenRow.byStatus ? '状态筛选' : hiddenRow.byHistory ? '批次范围筛选' : '未记录'}</p>
          </div>}
          {comparing && <div className="flex min-w-0 flex-col gap-1 text-caption-1-regular text-text-secondary">
            {comparisonRow && relevant && <p>{changeLabels[comparisonRow.kind]} · {comparisonRow.current ? '本次' : '上次'}批次第 {relevant.order} 项为{resultLabels[relevant.status]}</p>}
          </div>}
          <div className="flex min-w-0 flex-col gap-1 text-caption-1-regular text-text-secondary">
            <p className="whitespace-pre-wrap wrap-anywhere">来源：{before ? `第 ${beforeIndex + 1} 章「${before.title.trim() ? before.title : '未命名章节'}」` : '无此章'}</p>
            <p className="whitespace-pre-wrap wrap-anywhere">目标：{after ? `第 ${afterIndex + 1} 章「${after.title.trim() ? after.title : '未命名章节'}」` : '无此章'}</p>
            {item.kind === 'error' && <p className="whitespace-pre-wrap wrap-anywhere">失败原因：{item.reason || '未记录失败原因'}</p>}
          </div>
        </div>;
      })}
    </div>
    {!scope.available.length && <p className="text-body-2-regular">{pinned ? '当前固定范围已无可处理章节，可取消预览返回固定范围。' : hidden ? '当前筛选外范围已无可处理章节，可取消预览返回。' : comparing ? '当前对比范围已无可处理章节，可取消预览返回对比。' : '当前结果范围已无可继续核对的章节，可取消预览返回明细。'}</p>}
    {scope.available.length > 0 && !scope.plan.items.length && <p className="text-body-2-regular">尚未选择本次要核对的章节，请勾选后确认。</p>}
    {'leaving' in props && included > 0 && props.leaving > 0 &&
      <p aria-live="polite" className="text-body-2-medium">确认后，有 {props.leaving} 章待处理内容将移出两轮对比，仍可在待处理清单查找。此数包含筛选外的章节。</p>}
    <p className="text-caption-1-regular text-text-secondary">{pinned || reviewing
      ? '确认后每章只试一次。停止或结束时会替换上次固定核对记录，并更新最近批次。需要留档请先下载。排除、未执行和仍失败章保留原清单勾选。已完成或不适用章退出固定待处理。固定范围不因主清单筛选或勾选变化而改变。'
      : hidden
      ? '确认后每章只试一次。停止或结束后，已解决章取消勾选，其余保留原勾选。未执行的章可从最近批次明细继续，未纳入的章可在两次批次对比中找回。原清单筛选保留，筛选外页码和子筛选重置。'
      : comparing
      ? '确认后每章只试一次，仅取消已执行章的清单勾选。停止或完成时更新最近两轮，需留档请先下载。'
      : '确认后将替换上次明细，需要留档请先下载。每章只试一次，仅取消已执行章的清单勾选。'}</p>
    <div className="flex flex-wrap gap-2">
      {currentPage + 1 < pages && <Button type="button" size="small" variant="ghost"
        onClick={() => turnPage(currentPage + 1)}>查看下页待选章</Button>}
      <Button type="button" size="small" variant="secondary" onClick={onCancel}>{`取消${action}`}</Button>
      <Button type="button" size="small" variant="primary" disabled={!scope.plan.items.length}
        onClick={() => {if (scope.plan.items.length) onConfirm();}}>{`确认${action}`}</Button>
      {pages > 1 && <span className="self-center text-caption-1-regular text-text-secondary">将执行全部页已选的 {included} 章</span>}
    </div>
  </section>;
}
