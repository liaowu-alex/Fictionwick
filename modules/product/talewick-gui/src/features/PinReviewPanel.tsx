import {useId, type ReactNode, type Ref} from 'react';
import {Button} from '@/components/base/buttons/button';
import {reviewLabels, type PinReview, type ReviewFilter, type ReviewRow} from '@/model/scan-pin-review';
import {resultLabels} from '@/model/scan-results';
import {liveLabels, reviewPageSize, type LiveFilter} from '@/model/scan-review-navigation';

type PinReviewPanelProps = {
  review: PinReview;
  summary: PinReview;
  live: LiveFilter;
  onLive: (v: LiveFilter) => void;
  page: number;
  onPage: (v: number) => void;
  expanded: boolean;
  onExpand: (v: boolean) => void;
  selectedId?: string;
  selectedRef: Ref<HTMLLIElement>;
  statusRef: Ref<HTMLParagraphElement>;
  onLocate: (id: string) => void;
  filter: ReviewFilter;
  onFilter: (v: ReviewFilter) => void;
  onDownload: () => void;
  downloadError: boolean;
  onPreview: () => void;
  previewButton: Ref<HTMLButtonElement>;
  children: ReactNode;
};

const liveFilters: LiveFilter[] = ['all', 'remaining', 'completed', 'ineligible', 'changed'];
const filters: ReviewFilter[] = ['all', 'error', 'unprocessed', 'omitted', 'completed', 'ineligible'];
function nowLabel(status: ReviewRow['now']) {
  return status === 'pending' ? '未核对' : status === 'missing' ? '不可用' : resultLabels[status];
}

export function PinReviewPanel({review, summary, filter, onFilter, onDownload, downloadError, onPreview, previewButton, children,
  live, onLive, page, onPage, expanded, onExpand, selectedId, selectedRef, statusRef, onLocate}: PinReviewPanelProps) {
  const contentId = useId();
  // Parent supplies the full intersection and owns page clamping, expansion and focus.
  const rows = review.rows;
  const pages = Math.max(1, Math.ceil(rows.length / reviewPageSize));
  const currentPage = page;
  const start = currentPage * reviewPageSize;
  const visible = rows.slice(start, start + reviewPageSize);
  const available = rows.filter(row => row.item && row.item.id === row.snapshot.id && (row.now === 'pending' || row.now === 'error')).length;
  const blocked = summary.missing > 0;
  const processed = summary.rows.filter(row => row.snapshot.status !== 'omitted' && row.snapshot.status !== 'unprocessed').length;
  const omitted = summary.rows.filter(row => row.snapshot.status === 'omitted').length;
  const unprocessed = summary.rows.filter(row => row.snapshot.status === 'unprocessed').length;
  function turnPage(next: number) {
    if (next < 0 || next >= pages || next === currentPage) return;
    onPage(next);
  }

  return <section aria-label="上次固定核对" className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-button-default p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h5 className="text-body-2-medium">上次固定核对</h5>
      <Button type="button" size="small" variant="secondary" aria-expanded={expanded} aria-controls={contentId}
        onClick={() => onExpand(!expanded)}>
        {expanded ? '收起上次固定核对' : '展开上次固定核对'}
      </Button>
    </div>
    <p className="text-caption-1-regular text-text-secondary">上次{summary.stopped ? '已停止' : '已结束'} · 当时固定待处理 {summary.rows.length} 章 · 已执行 {processed} 章 · 未执行 {unprocessed} 章 · 未纳入 {omitted} 章</p>
    <p className="text-caption-1-regular text-text-secondary">未执行指已纳入但停止前没运行，未纳入指被当时筛选或手动排除。保留当时记录，普通核对只更新现在状态。核对完成不代表稿件通过评阅。</p>
    {blocked && <p role="alert" className="text-body-2-regular text-text-error-primary">有 {summary.missing} 章当前不可用，已暂停下载和剩余核对预览。请解除固定后重新选择。</p>}
    <div id={contentId} hidden={!expanded} className="min-w-0">
      <div className="flex min-w-0 flex-col gap-3">
        <div role="group" aria-label="上次结果筛选" className="flex flex-wrap gap-2">
          {filters.map(value => <Button key={value} type="button" size="small" variant={filter === value ? 'primary' : 'secondary'}
            aria-pressed={filter === value} onClick={() => {
              if (value !== filter) onFilter(value);
            }}>{reviewLabels[value]}</Button>)}
        </div>
        <div role="group" aria-label="当前状态筛选" className="flex flex-wrap gap-2">
          {liveFilters.map(value => <Button key={value} type="button" size="small" variant={live === value ? 'primary' : 'secondary'}
            aria-pressed={live === value} onClick={() => {if (value !== live) onLive(value);}}>{liveLabels[value]}</Button>)}
        </div>
        <p ref={statusRef} role="status" tabIndex={-1} className="text-caption-1-regular text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">{reviewLabels[filter]} · 显示 {visible.length ? start + 1 : 0}–{visible.length ? start + visible.length : 0} / {rows.length} 项 · 第 {currentPage + 1} / {pages} 页 · 当前筛选仍可处理 {available} 章 · {liveLabels[live]}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="small" variant="secondary" disabled={currentPage === 0} onClick={() => turnPage(currentPage - 1)}>上一页记录</Button>
          <Button type="button" size="small" variant="secondary" disabled={currentPage + 1 >= pages} onClick={() => turnPage(currentPage + 1)}>下一页记录</Button>
          <Button type="button" size="small" variant="secondary" disabled={blocked || !rows.length}
            onClick={() => {if (!blocked && rows.length) onDownload();}}>下载核对记录</Button>
          <Button type="button" size="small" variant="secondary" ref={previewButton} disabled={blocked || !available || Boolean(children)}
            onClick={() => {if (!blocked && available && !children) onPreview();}}>预览剩余核对</Button>
        </div>
        <p className="text-caption-1-regular text-text-secondary">下载当前回顾筛选的全部页，包括已解决的章节，含章名、状态、原因和次数，不含正文、查找条件或内部标识。剩余核对须另行预览确认。</p>
        {downloadError && <p role="alert" className="text-body-2-regular text-text-error-primary">未能下载核对记录，请重试。</p>}
        {!blocked && children}
        {visible.length ? <ol className="flex min-w-0 flex-col gap-2">
          {visible.map(row => <li key={row.snapshot.id} value={row.snapshot.order} tabIndex={-1} ref={selectedId === row.snapshot.id ? selectedRef : undefined} aria-label={`上次固定第 ${row.snapshot.order} 项记录`}
            className="flex min-w-0 flex-col gap-2 rounded-xl border border-border-button-default p-3 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <p className="text-body-2-medium">{row.snapshot.order}. 上次：{row.snapshot.status === 'omitted' ? '未纳入' : resultLabels[row.snapshot.status]} · 当时累计尝试 {row.snapshot.attempts} 次</p>
            <div className="flex min-w-0 flex-col gap-1 text-caption-1-regular text-text-secondary">
              <p className="whitespace-pre-wrap wrap-anywhere">来源：{row.snapshot.before}</p>
              <p className="whitespace-pre-wrap wrap-anywhere">目标：{row.snapshot.after}</p>
              {row.snapshot.reason && <p className="whitespace-pre-wrap wrap-anywhere">当时原因：{row.snapshot.reason}</p>}
              <p>现在：{nowLabel(row.now)} · 累计尝试 {row.attempts} 次</p>
              {row.reason && <p className="whitespace-pre-wrap wrap-anywhere">现在说明：{row.reason}</p>}
              {row.attempts > row.snapshot.attempts && <p>此后已再核对，上次记录保持不变。</p>}
            </div>
            <Button type="button" size="small" variant="secondary" className="self-start" disabled={row.now === 'missing'}
              onClick={() => {if (row.now !== 'missing') onLocate(row.snapshot.id);}}>定位记录章节</Button>
          </li>)}
        </ol> : <p className="text-body-2-regular">{filter === 'all' ? '上次固定核对没有可显示的记录。' : `当前没有“${reviewLabels[filter]}”记录，可切换“全部上次记录”查看。`}{' '}当前状态为“{liveLabels[live]}”，也可切换“全部当前状态”。</p>}
      </div>
    </div>
  </section>;
}
