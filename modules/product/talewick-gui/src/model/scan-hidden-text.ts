import {historyLabels, matchesHistory, type HistoryKind} from './scan-history.ts';
import type {HiddenRow} from './scan-hidden.ts';
import type {ListKind} from './scan-list.ts';
import {listLabels} from './scan-list-text.ts';
import {resultLabels} from './scan-results.ts';

function field(value: string) {
  return value.replace(/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/gu, ' ').trim();
}

/** Export only explicitly listed metadata from the current intersection, never a chapter object. */
export function hiddenText(rows: readonly HiddenRow[], filter: ListKind, kind: ListKind, history: HistoryKind) {
  if (!rows.length) return null;
  const errors = rows.filter(row => row.item.kind === 'error').length;
  const lines = [
    '最近批次筛选外待处理',
    `原清单 · ${listLabels[kind]} · ${historyLabels[history]}`,
    `导出范围 · ${listLabels[filter]} · 共 ${rows.length} 章（失败 ${errors} 章、未核对 ${rows.length - errors} 章）`,
    '按最近确认批次的原序号排列。当前状态以下载时为准。',
  ];
  const seen = new Set<string>();
  for (const {snapshot, item, byStatus, byHistory} of rows) {
    if (snapshot.id !== item.id || seen.has(item.id) || (!byStatus && !byHistory) ||
        (filter !== 'all' && item.kind !== filter) || byStatus !== (kind !== 'all' && kind !== item.kind) ||
        byHistory !== !matchesHistory('recent', history)) return null;
    seen.add(item.id);
    const cause = byStatus && byHistory ? '状态和批次范围' : byStatus ? '状态' : '批次范围';
    lines.push('', `批次第 ${snapshot.order} 项 · 因${cause}筛选隐藏`,
      `当时 · ${resultLabels[snapshot.status]} · 累计尝试 ${snapshot.attempts} 次`,
      `当前 · ${item.kind === 'error' ? '失败' : '未核对'} · 累计尝试 ${item.attempts} 次`,
      `来源：${field(snapshot.before)}`, `目标：${field(snapshot.after)}`);
    if (snapshot.reason) lines.push(`当时原因：${field(snapshot.reason)}`);
    if (item.kind === 'error') lines.push(`当前失败原因：${field(item.reason) || '未记录失败原因'}`);
  }
  return lines.join('\n') + '\n';
}
