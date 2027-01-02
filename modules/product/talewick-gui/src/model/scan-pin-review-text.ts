import {liveLabels, reviewNavigation, type LiveFilter} from './scan-review-navigation.ts';
import {reviewLabels, type PinReview, type ReviewFilter} from './scan-pin-review.ts';
import {resultLabels} from './scan-results.ts';
import {field} from './scan-results-text.ts';

const labels = {...resultLabels, omitted:'未纳入', pending:'未核对', missing:'不可用'};

/** Export the selected historical group across pages, even if its last task was resolved. */
export function pinReviewText(review: PinReview, filter: ReviewFilter, live: LiveFilter = 'all') {
  const {rows} = review;
  if (review.missing || new Set(rows.map(row => row.snapshot.id)).size !== rows.length ||
      rows.some(({snapshot, now, attempts, item}, i) => !snapshot.id.trim() || snapshot.order !== i + 1 ||
        now === 'missing' || attempts < snapshot.attempts ||
        (item && (item.id !== snapshot.id || item.kind !== now)))) return null;
  // Validate the complete record first. An intersection can have gaps in its original numbering.
  const {rows: selected} = reviewNavigation(rows, filter, live);
  if (!selected.length) return null;
  const remaining = selected.filter(row => row.now === 'pending' || row.now === 'error').length;
  const lines = [
    `上次固定核对 · ${review.stopped ? '已停止' : '已结束'}`,
    `导出范围 · ${reviewLabels[filter]} · 共 ${selected.length} 章 · 当前待处理 ${remaining} 章`,
    `当前范围 · ${liveLabels[live]}`,
    '按上次确认时的固定待处理顺序编号。未执行指纳入后未运行，未纳入指当次计划没有选择该章。',
  ];
  for (const {snapshot, now, attempts, reason} of selected) {
    lines.push('', `${snapshot.order}. 上次：${labels[snapshot.status]} · 累计尝试 ${snapshot.attempts} 次`,
      `来源：${field(snapshot.before)}`, `目标：${field(snapshot.after)}`);
    if (snapshot.reason) lines.push(`上次原因：${field(snapshot.reason)}`);
    lines.push(`现在：${labels[now]} · 累计尝试 ${attempts} 次`);
    if (reason) lines.push(`当前说明：${field(reason)}`);
  }
  return lines.join('\n') + '\n';
}
