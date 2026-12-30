import type {ReactNode, Ref} from 'react';
import {Button} from '@/components/base/buttons/button';
import type {HiddenRow} from '@/model/scan-hidden';
import type {ListKind} from '@/model/scan-list';
import {resultLabels} from '@/model/scan-results';

type HiddenTasksProps = {
  previewButton: Ref<HTMLButtonElement>;
  onPreview: () => void;
  children: ReactNode;
  all: HiddenRow[];
  rows: HiddenRow[];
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
};

export const hiddenPageSize = 8;
const filterLabels: Record<ListKind, string> = {
  all: '全部筛选外', error: '筛选外失败', pending: '筛选外未核对',
};
const filters: ListKind[] = ['all', 'error', 'pending'];

export function HiddenTasks({all, rows, filter, page, onFilter, onPage, onLocate, onDownload,
  downloadError, headingRef, selectedId, selectedRef, previewButton, onPreview, children}: HiddenTasksProps) {
  if (!all.length) return null;
  const errors = all.filter(row => row.item.kind === 'error').length;
  const pending = all.length - errors;
  const pages = Math.max(1, Math.ceil(rows.length / hiddenPageSize));
  const start = page * hiddenPageSize;
  const visible = rows.slice(start, start + hiddenPageSize);

  return <section aria-label="最近批次筛选外待处理" className="flex min-w-0 flex-col gap-3 rounded-xl border border-border-button-default p-3">
    <h5 ref={headingRef} tabIndex={-1} className="text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">最近批次筛选外待处理</h5>
    <p className="text-caption-1-regular text-text-secondary">这里按最近批次的原顺序列出被清单筛选隐藏的章节。查看和定位会保留清单筛选与勾选。</p>
    <p className="text-caption-1-regular text-text-secondary">共 {all.length} 章 · 当前失败 {errors} 章 · 当前未核对 {pending} 章</p>
    <div className="flex flex-wrap gap-2">
      {filters.map(value => <Button key={value} type="button" size="small"
        variant={filter === value ? 'primary' : 'secondary'} aria-pressed={filter === value}
        onClick={() => {if (value !== filter) onFilter(value);}}>{filterLabels[value]}</Button>)}
    </div>
    <p role="status" className="text-caption-1-regular text-text-secondary">{filterLabels[filter]} · 显示 {visible.length ? start + 1 : 0}–{visible.length ? start + visible.length : 0} / {rows.length} 项 · 第 {page + 1} / {pages} 页</p>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="small" variant="secondary" disabled={page <= 0}
        onClick={() => {if (page > 0) onPage(page - 1);}}>上一页筛选外</Button>
      <Button type="button" size="small" variant="secondary" disabled={page + 1 >= pages}
        onClick={() => {if (page + 1 < pages) onPage(page + 1);}}>下一页筛选外</Button>
      <Button type="button" size="small" variant="secondary" disabled={!rows.length}
        onClick={() => {if (rows.length) onDownload();}}>下载筛选外清单</Button>
    </div>
    <p className="text-caption-1-regular text-text-secondary">下载当前筛选的全部页，含章名、当时和现在的状态、次数与原因，不含正文、查找条件或内部标识。</p>
    {downloadError && <p role="alert" className="text-body-2-regular text-text-error-primary">未能下载筛选外清单，请重试。</p>}
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="small" variant="secondary" ref={previewButton} disabled={!rows.length || Boolean(children)}
        onClick={() => {if (rows.length && !children) onPreview();}}>预览筛选外核对</Button>
      <p className="text-caption-1-regular text-text-secondary">预览当前子筛选全部页，可排除章节。仅确认后执行，不改原清单筛选。</p>
    </div>
    {children}
    {visible.length ? <ol start={start + 1} className="flex min-w-0 flex-col gap-2">
      {visible.map(({snapshot, item, byStatus, byHistory}, index) => {
        const {before, after, beforeIndex, afterIndex} = item.entry;
        const hiddenReason = byStatus && byHistory ? '状态筛选和批次范围筛选' : byStatus ? '状态筛选' : byHistory ? '批次范围筛选' : '未记录';
        return <li key={item.id} ref={selectedId === item.id ? selectedRef : undefined} tabIndex={-1}
          aria-label={`第 ${start + index + 1} 项筛选外章节`}
          className="flex min-w-0 flex-col gap-2 rounded-xl border border-border-button-default p-3 outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
          <p className="text-body-2-medium">最近批次第 {snapshot.order} 项 · 当前{item.kind === 'error' ? '失败' : '未核对'}</p>
          <div className="flex min-w-0 flex-col gap-1 text-caption-1-regular text-text-secondary">
            <p className="whitespace-pre-wrap wrap-anywhere">来源：{before ? `第 ${beforeIndex + 1} 章「${before.title.trim() ? before.title : '未命名章节'}」` : '无此章'}</p>
            <p className="whitespace-pre-wrap wrap-anywhere">目标：{after ? `第 ${afterIndex + 1} 章「${after.title.trim() ? after.title : '未命名章节'}」` : '无此章'}</p>
            <p>隐藏原因：{hiddenReason} · 批次归属：最近两批内</p>
            <p>批次当时：{resultLabels[snapshot.status]} · 累计尝试 {snapshot.attempts} 次</p>
            {snapshot.reason ? <p className="whitespace-pre-wrap wrap-anywhere">当时原因：{snapshot.reason}</p>
              : snapshot.status === 'error' && <p>当时原因：未记录失败原因</p>}
            <p>现在：{item.kind === 'error' ? '失败' : '未核对'} · 累计尝试 {item.attempts} 次</p>
            <p className="whitespace-pre-wrap wrap-anywhere">当前说明：{item.reason || (item.kind === 'error' ? '未记录失败原因' : '本章尚未核对。')}</p>
          </div>
          <Button type="button" size="small" variant="secondary" className="self-start" onClick={() => onLocate(item.id)}>定位筛选外章节</Button>
        </li>;
      })}
    </ol> : <p className="text-body-2-regular">当前没有“{filterLabels[filter]}”章节，可切换“全部筛选外”查看。</p>}
  </section>;
}
