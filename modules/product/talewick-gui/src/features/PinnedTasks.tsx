import type {ReactNode, Ref} from 'react';
import {Button} from '@/components/base/buttons/button';
import type {PinState} from '@/model/scan-pinned';
import type {ListItem, ListKind} from '@/model/scan-list';

type PinnedTasksProps = {
  state: PinState;
  rows: ListItem[];
  filter: ListKind;
  page: number;
  onFilter: (value: ListKind) => void;
  onPage: (page: number) => void;
  onLocate: (id: string) => void;
  onDownload: () => void;
  downloadError: boolean;
  headingRef: Ref<HTMLHeadingElement>;
  selectedId?: string;
  selectedRef: Ref<HTMLLIElement>;
  previewButton: Ref<HTMLButtonElement>;
  onPreview: () => void;
  onRelease: () => void;
  children: ReactNode;
};

export const pinnedPageSize = 8;
const labels: Record<ListKind, string> = {all: '全部固定待处理', error: '固定失败', pending: '固定未核对'};
const filters: ListKind[] = ['all', 'error', 'pending'];

export function PinnedTasks({state, rows, filter, page, onFilter, onPage, onLocate, onDownload,
  downloadError, headingRef, selectedId, selectedRef, previewButton, onPreview, onRelease, children}: PinnedTasksProps) {
  const blocked = !rows.length || state.missing > 0;
  const errors = state.items.filter(item => item.kind === 'error').length;
  const pending = state.items.length - errors;
  const pages = Math.max(1, Math.ceil(rows.length / pinnedPageSize));
  const start = page * pinnedPageSize;
  const visible = rows.slice(start, start + pinnedPageSize);

  return <section aria-label="固定核对范围" className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-button-default p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h5 ref={headingRef} tabIndex={-1} className="text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">固定核对范围</h5>
      <Button type="button" size="small" variant="ghost" onClick={onRelease}>解除固定</Button>
    </div>
    <p className="text-caption-1-regular text-text-secondary">保留固定时的章节顺序。主清单筛选、勾选及后续批次变化不会改变固定范围。解除后可重选。清除核对或更换比较条件后失效。</p>
    <p className="wrap-anywhere text-caption-1-regular text-text-secondary">固定总数 {state.total} 章 · 已核对 {state.completed} 章 · 不适用 {state.ineligible} 章 · 当前失败 {errors} 章 · 未核对 {pending} 章 · 缺失 {state.missing} 章</p>
    <p className="text-caption-1-regular text-text-secondary">下方仅列仍需处理的章节。已核对仅指核对完成，不代表评阅通过。不适用和缺失也不代表核对成功。</p>
    {state.ineligible > 0 && <p className="text-caption-1-regular text-text-secondary">不适用的章节已退出待处理范围。</p>}
    {state.missing > 0 && <p className="text-caption-1-regular text-text-secondary">有 {state.missing} 章当前不可用，已暂停固定范围的预览与下载。请解除固定后重新选择。</p>}
    <div className="flex flex-wrap gap-2">
      {filters.map(value => <Button key={value} type="button" size="small"
        variant={filter === value ? 'primary' : 'secondary'} aria-pressed={filter === value}
        onClick={() => {if (value !== filter) onFilter(value);}}>{labels[value]}</Button>)}
    </div>
    <p role="status" className="text-caption-1-regular text-text-secondary">{labels[filter]} · 显示 {visible.length ? start + 1 : 0}–{visible.length ? start + visible.length : 0} / {rows.length} 项 · 第 {page + 1} / {pages} 页</p>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="small" variant="secondary" disabled={page <= 0}
        onClick={() => {if (page > 0) onPage(page - 1);}}>上一页固定</Button>
      <Button type="button" size="small" variant="secondary" disabled={page + 1 >= pages}
        onClick={() => {if (page + 1 < pages) onPage(page + 1);}}>下一页固定</Button>
      <Button type="button" size="small" variant="secondary" disabled={blocked}
        onClick={() => {if (!blocked) onDownload();}}>下载固定清单</Button>
      <Button type="button" size="small" variant="secondary" ref={previewButton} disabled={blocked || Boolean(children)}
        onClick={() => {if (!blocked && !children) onPreview();}}>预览固定核对</Button>
    </div>
    <p className="text-caption-1-regular text-text-secondary">下载当前固定子筛选的全部页，含章名、状态、次数和原因，不含正文、查找条件或内部标识。预览可排除章节，只有确认后才执行。</p>
    {downloadError && <p role="alert" className="text-body-2-regular text-text-error-primary">未能下载固定清单，请重试。</p>}
    {children}
    {visible.length ? <ol start={start + 1} className="flex min-w-0 flex-col gap-2">
      {visible.map((item, index) => {
        const {before, after, beforeIndex, afterIndex} = item.entry;
        return <li key={item.id} ref={selectedId === item.id ? selectedRef : undefined} tabIndex={-1}
          aria-label={`第 ${start + index + 1} 项固定章节`}
          className="flex min-w-0 flex-col gap-2 rounded-xl border border-border-button-default p-3 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <p className="text-body-2-medium">{start + index + 1}. {item.kind === 'error' ? '当前失败' : '未核对'} · 累计尝试 {item.attempts} 次</p>
          <div className="flex min-w-0 flex-col gap-1 text-caption-1-regular text-text-secondary">
            <p className="whitespace-pre-wrap wrap-anywhere">来源：{before ? `第 ${beforeIndex + 1} 章「${before.title.trim() ? before.title : '未命名章节'}」` : '无此章'}</p>
            <p className="whitespace-pre-wrap wrap-anywhere">目标：{after ? `第 ${afterIndex + 1} 章「${after.title.trim() ? after.title : '未命名章节'}」` : '无此章'}</p>
            <p className="whitespace-pre-wrap wrap-anywhere">当前说明：{item.reason || (item.kind === 'error' ? '未记录失败原因' : '本章尚未核对。')}</p>
          </div>
          <Button type="button" size="small" variant="secondary" className="self-start" onClick={() => onLocate(item.id)}>定位固定章节</Button>
        </li>;
      })}
    </ol> : <p className="text-body-2-regular">{state.items.length
      ? `当前没有“${labels[filter]}”章节，可切换“全部固定待处理”查看。`
      : '固定范围当前没有可处理的章节。可查看上方统计，或解除固定后重选。'}</p>}
  </section>;
}
