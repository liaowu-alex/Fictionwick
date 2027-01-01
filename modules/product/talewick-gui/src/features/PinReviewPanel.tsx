import {useEffect, useId, useRef, useState, type ReactNode, type Ref} from 'react';
import {Button} from '@/components/base/buttons/button';
import {filterPinReview, reviewLabels, type PinReview, type ReviewFilter, type ReviewRow} from '@/model/scan-pin-review';
import {resultLabels} from '@/model/scan-results';

type PinReviewPanelProps = {
  review: PinReview;
  filter: ReviewFilter;
  onFilter: (v: ReviewFilter) => void;
  onDownload: () => void;
  downloadError: boolean;
  onPreview: () => void;
  previewButton: Ref<HTMLButtonElement>;
  children: ReactNode;
};

const PAGE_SIZE = 8;
const filters: ReviewFilter[] = ['all', 'error', 'unprocessed', 'omitted', 'completed', 'ineligible'];
function nowLabel(status: ReviewRow['now']) {
  return status === 'pending' ? '未核对' : status === 'missing' ? '不可用' : resultLabels[status];
}

export function PinReviewPanel({review, filter, onFilter, onDownload, downloadError, onPreview, previewButton, children}: PinReviewPanelProps) {
  const [expanded, setExpanded] = useState(true);
  const [page, setPage] = useState(0);
  const [focusRequest, setFocusRequest] = useState(0);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const contentId = useId();
  const rows = filterPinReview(review.rows, filter);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);
  if (page !== currentPage) setPage(currentPage);
  useEffect(() => {
    if (!expanded || !focusRequest) return;
    const frame = requestAnimationFrame(() => {
      statusRef.current?.focus({preventScroll: true});
      statusRef.current?.scrollIntoView({block: 'nearest', behavior: 'instant'});
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest, expanded]);
  const start = currentPage * PAGE_SIZE;
  const visible = rows.slice(start, start + PAGE_SIZE);
  const available = rows.filter(row => row.item && row.item.id === row.snapshot.id && (row.now === 'pending' || row.now === 'error')).length;
  const blocked = review.missing > 0;
  const processed = review.rows.filter(row => row.snapshot.status !== 'omitted' && row.snapshot.status !== 'unprocessed').length;
  const omitted = review.rows.filter(row => row.snapshot.status === 'omitted').length;
  const unprocessed = review.rows.filter(row => row.snapshot.status === 'unprocessed').length;
  function turnPage(next: number) {
    if (next < 0 || next >= pages || next === currentPage) return;
    setPage(next); setFocusRequest(value => value + 1);
  }

  return <section aria-label="上次固定核对" className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-button-default p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h5 className="text-body-2-medium">上次固定核对</h5>
      <Button type="button" size="small" variant="secondary" aria-expanded={expanded} aria-controls={contentId}
        onClick={() => {setExpanded(!expanded); if (!expanded) setFocusRequest(value => value + 1);}}>
        {expanded ? '收起上次固定核对' : '展开上次固定核对'}
      </Button>
    </div>
    <p className="text-caption-1-regular text-text-secondary">上次{review.stopped ? '已停止' : '已结束'} · 当时固定待处理 {review.rows.length} 章 · 已执行 {processed} 章 · 未执行 {unprocessed} 章 · 未纳入 {omitted} 章</p>
    <p className="text-caption-1-regular text-text-secondary">未执行指已纳入但停止前没运行，未纳入指被当时筛选或手动排除。保留当时记录，普通核对只更新现在状态。核对完成不代表稿件通过评阅。</p>
    {blocked && <p role="alert" className="text-body-2-regular text-text-error-primary">有 {review.missing} 章当前不可用，已暂停下载和剩余核对预览。请解除固定后重新选择。</p>}
    <div id={contentId} hidden={!expanded} className="min-w-0">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {filters.map(value => <Button key={value} type="button" size="small" variant={filter === value ? 'primary' : 'secondary'}
            aria-pressed={filter === value} onClick={() => {
              if (value !== filter) {setPage(0); setFocusRequest(current => current + 1); onFilter(value);}
            }}>{reviewLabels[value]}</Button>)}
        </div>
        <p ref={statusRef} role="status" tabIndex={-1} className="text-caption-1-regular text-text-secondary outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">{reviewLabels[filter]} · 显示 {visible.length ? start + 1 : 0}–{visible.length ? start + visible.length : 0} / {rows.length} 项 · 第 {currentPage + 1} / {pages} 页 · 当前筛选仍可处理 {available} 章</p>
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
          {visible.map(row => <li key={row.snapshot.id} value={row.snapshot.order} aria-label={`上次固定第 ${row.snapshot.order} 项记录`}
            className="flex min-w-0 flex-col gap-2 rounded-xl border border-border-button-default p-3">
            <p className="text-body-2-medium">{row.snapshot.order}. 上次：{row.snapshot.status === 'omitted' ? '未纳入' : resultLabels[row.snapshot.status]} · 当时累计尝试 {row.snapshot.attempts} 次</p>
            <div className="flex min-w-0 flex-col gap-1 text-caption-1-regular text-text-secondary">
              <p className="whitespace-pre-wrap wrap-anywhere">来源：{row.snapshot.before}</p>
              <p className="whitespace-pre-wrap wrap-anywhere">目标：{row.snapshot.after}</p>
              {row.snapshot.reason && <p className="whitespace-pre-wrap wrap-anywhere">当时原因：{row.snapshot.reason}</p>}
              <p>现在：{nowLabel(row.now)} · 累计尝试 {row.attempts} 次</p>
              {row.reason && <p className="whitespace-pre-wrap wrap-anywhere">现在说明：{row.reason}</p>}
              {row.attempts > row.snapshot.attempts && <p>此后已再核对，上次记录保持不变。</p>}
            </div>
          </li>)}
        </ol> : <p className="text-body-2-regular">{filter === 'all' ? '上次固定核对没有可显示的记录。' : `当前没有“${reviewLabels[filter]}”记录，可切换“全部上次记录”查看。`}</p>}
      </div>
    </div>
  </section>;
}
