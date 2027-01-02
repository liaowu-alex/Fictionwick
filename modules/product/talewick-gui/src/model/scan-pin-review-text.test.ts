import assert from 'node:assert/strict';
import test from 'node:test';
import {pinReviewText} from './scan-pin-review-text.ts';
import {buildPinReview, type ReviewSnapshot} from './scan-pin-review.ts';

const snapshot: ReviewSnapshot = Array.from({length: 12}, (_, i) => ({
  id:'PRIVATE_ID_'+i, order:i+1, status:i === 0 ? 'omitted' : 'unprocessed', kind:'pending',
  reason:'中止\r\n伪行', before:'旧名'+i, after:'目标\u202e章'+i, attempts:0,
}));
const current = snapshot.slice(0,-1).map(({id}) => ({
  id, kind:'pending' as const, reason:'尚未核对', attempts:0,
  entry:{id, afterIndex:0, beforeIndex:0, moved:false, kinds:[],
    after:{id, title:'PRIVATE_TITLE', get body(): string {throw new Error('body must not be read');}}},
}));
const last = snapshot[11].id;
const review = buildPinReview(snapshot, true, current, new Map([[last, {status:'context'}]]), new Map([[last,1]]));

test('export spans all filtered pages and keeps the original order after later resolution', () => {
  const text = pinReviewText(review, 'unprocessed')!;
  assert.match(text, /已停止[\s\S]*上次未执行 · 共 11 章 · 当前待处理 10 章/);
  assert.match(text, /12\. 上次：未执行 · 累计尝试 0 次[\s\S]*现在：仅上下文 · 累计尝试 1 次/);
  assert.match(text, /目标 章11/);
  assert.doesNotMatch(text, /旧名0|PRIVATE|\r|\u202e|\n伪行/);
  assert.deepEqual(text.match(/旧名\d+/g), snapshot.slice(1).map(row => row.before));
  assert.match(pinReviewText(review, 'omitted')!, /1\. 上次：未纳入/);
  assert.equal(pinReviewText(review, 'completed'), null);
});

test('live filters intersect the historical group, keep sparse row numbers and do not expose discarded rows', () => {
  const failed = snapshot[1].id;
  const {rows} = buildPinReview(snapshot, true, current.map(item => item.id === failed
    ? {...item, kind:'error' as const, attempts:2, reason:'仍失败'} : item),
    new Map([[failed, {status:'error', reason:'仍失败'}], [last, {status:'context'}]]),
    new Map([[failed,2], [last,1]]));
  const text = pinReviewText({...review, rows}, 'unprocessed', 'changed')!;
  assert.match(text, /上次未执行 · 共 2 章 · 当前待处理 1 章/);
  assert.match(text, /当前范围 · 此后已再核对/);
  assert.deepEqual(text.match(/^\d+\. 上次/gm), ['2. 上次', '12. 上次']);
  assert.doesNotMatch(text, /旧名0|旧名5|PRIVATE/);
  assert.equal(pinReviewText(review, 'omitted', 'completed'), null);
  assert.equal(pinReviewText({...review, missing:1}, 'unprocessed', 'completed'), null);
  const completed = pinReviewText(review, 'unprocessed', 'completed')!;
  assert.match(completed, /12\. 上次：未执行/);
  assert.match(completed, /共 1 章 · 当前待处理 0 章/);
});

test('inconsistent or incomplete review cannot yield a misleading partial file', () => {
  assert.equal(pinReviewText({...review, missing:1}, 'omitted'), null);
  const first = review.rows[0];
  for (const bad of [{...first, now:'missing' as const}, {...first, attempts:-1},
    {...first, item:review.rows[1].item}, {...first, snapshot:{...first.snapshot, id:last}}]) {
    assert.equal(pinReviewText({...review, rows:[bad, ...review.rows.slice(1)]}, 'unprocessed'), null);
  }
});
