import {historyLabels, matchesHistory, type HistoryKind, type HistoryGroup} from './scan-history.ts';
import type {PinState} from './scan-pinned.ts';
import type {ListItem, ListKind} from './scan-list.ts';

export const listLabels: Record<ListKind, string> = {all:'全部待处理', error:'仅列失败', pending:'仅列未核对'};

function line(value: string) {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/gu, ' ').trim();
}

function position(chapter: {title: string} | undefined, index: number) {
  return chapter ? `第 ${index + 1} 章 · ${line(chapter.title) || '未命名章节'}` : '无此章';
}

/** Write only the visible task metadata. Never serialize the comparison or its query. */
export function scanListText(
  items: readonly ListItem[], kind: ListKind, beforeLabel: string, afterLabel: string,
  history?: {kind: HistoryKind; groupOf: (id: string) => HistoryGroup},
) {
  if (!items.length || items.some(item => kind !== 'all' && item.kind !== kind)) return null;
  const failures = items.filter(item => item.kind === 'error').length;
  const lines = [
    `待处理章节清单 · ${listLabels[kind]} · 共 ${items.length} 章`,
    `失败 ${failures} 章 · 未核对 ${items.length - failures} 章`,
    '仅记录下载时当前筛选下的待处理项，未核对不代表没有改动。',
  ];
  if (history) lines.push(`批次范围：${historyLabels[history.kind]}（本次核对，含确认后未执行的章节）`);
  for (const [i, {id, entry, kind:status, attempts, reason}] of items.entries()) {
    lines.push('', `${i + 1}. ${status === 'error' ? '核对失败' : '未核对'} · 已核对 ${attempts} 次`,
      `${line(beforeLabel)}：${position(entry.before, entry.beforeIndex)}`,
      `${line(afterLabel)}：${position(entry.after, entry.afterIndex)}`);
    if (status === 'error') lines.push(`原因：${line(reason) || '本章计算失败'}`);
    if (history) {
      const group = history.groupOf(id);
      if (!matchesHistory(group, history.kind)) return null;
      lines.push(`批次归属：${historyLabels[group]}`);
    }
  }
  return lines.join('\n') + '\n';
}

export function pinnedListText(state: PinState, kind: ListKind, beforeLabel: string, afterLabel: string) {
  const {items, total, completed, ineligible, missing} = state;
  if (missing || total !== completed + ineligible + items.length ||
      new Set(items.map(item => item.id)).size !== items.length) return null;
  const rows = items.filter(item => kind === 'all' || item.kind === kind);
  const text = scanListText(rows, kind, beforeLabel, afterLabel);
  if (!text) return null;
  return [
    '固定待处理清单',
    `固定总数 ${total} 章 · 已核对 ${completed} 章 · 不适用 ${ineligible} 章`,
    '仅列固定范围中符合当前筛选的待处理章节。已核对仅表示完成核对。',
    '', text,
  ].join('\n');
}
