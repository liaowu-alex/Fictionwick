import {Button} from '@/components/base/buttons/button';
import type {ReviewRow} from '@/model/scan-pin-review';
import {resultLabels} from '@/model/scan-results';

type ReviewChapterNavProps = {
  row: ReviewRow;
  inScope: boolean;
  hasPrev: boolean;
  hasNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onReturn: () => void;
};

export function ReviewChapterNav({row, inScope, hasPrev, hasNext, onPrev, onNext, onReturn}: ReviewChapterNavProps) {
  const now = row.now === 'pending' ? '未核对' : row.now === 'missing' ? '不可用' : resultLabels[row.now];
  return <div role="group" aria-label="上次记录导航" className="flex min-w-0 flex-col gap-2 rounded-xl border border-border-button-default p-3">
    <p className="text-body-2-medium">上次固定第 {row.snapshot.order} 项记录</p>
    <p className="text-caption-1-regular text-text-secondary">上次：{row.snapshot.status === 'omitted' ? '未纳入' : resultLabels[row.snapshot.status]} · 当时累计尝试 {row.snapshot.attempts} 次</p>
    <p className="text-caption-1-regular text-text-secondary">现在：{now} · 累计尝试 {row.attempts} 次</p>
    {!inScope && <p className="text-caption-1-regular text-text-secondary">本条记录已离开当前交叉筛选。返回时将定位下一项。没有下一项则定位上一项，没有剩余项则返回回顾状态。</p>}
    {row.now === 'missing' && <p className="text-caption-1-regular text-text-secondary">本章当前不可用，可查看其他记录或返回回顾。</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="small" variant="secondary" disabled={!hasPrev} onClick={() => {if (hasPrev) onPrev();}}>上一条记录</Button>
      <Button type="button" size="small" variant="secondary" disabled={!hasNext} onClick={() => {if (hasNext) onNext();}}>下一条记录</Button>
      <Button type="button" size="small" variant="secondary" onClick={onReturn}>返回上次记录</Button>
    </div>
  </div>;
}
