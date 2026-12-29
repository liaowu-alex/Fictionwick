import assert from 'node:assert/strict';
import test from 'node:test';
import {hiddenText} from './scan-hidden-text.ts';
import type {HiddenRow} from './scan-hidden.ts';

const id = 'PRIVATE_ID';
const row: HiddenRow = {
  snapshot:{id, order:11, status:'unprocessed', attempts:0, reason:'当时\r\n停止',
    kind:'pending', before:'旧章\u202e', after:'新章\u2028名称'},
  item:{id, kind:'error', attempts:2, reason:'现在\n失败',
    entry:{id, beforeIndex:1, afterIndex:2, moved:true, kinds:['edited'],
      before:{id, title:'旧章', get body(): string {throw new Error('body read');}}}},
  byHistory:true, byStatus:true,
};

test('hidden export preserves batch order numbers and separates the two states without private fields', () => {
  const text = hiddenText([row], 'error', 'pending', 'earlier')!;
  assert.match(text, /原清单 · 仅列未核对 · 已移出最近两批/);
  assert.match(text, /批次第 11 项 · 因状态和批次范围筛选隐藏/);
  assert.match(text, /当时 · 未执行 · 累计尝试 0 次\n当前 · 失败 · 累计尝试 2 次/);
  assert.match(text, /来源：旧章\n目标：新章 名称\n当时原因：当时  停止\n当前失败原因：现在 失败/);
  assert.doesNotMatch(text, /PRIVATE|[\r\u2028\u202e]/u);
});

test('empty, duplicate, mismatched and stale hidden rows cannot be exported', () => {
  const write = (items: HiddenRow[]) => hiddenText(items, 'all', 'pending', 'earlier');
  assert.equal(write([]), null);
  assert.equal(write([row, row]), null);
  assert.equal(write([{...row, snapshot:{...row.snapshot, id:'other'}}]), null);
  assert.equal(write([{...row, byHistory:false}]), null);
  assert.equal(write([{...row, byStatus:false}]), null);
  assert.equal(hiddenText([row], 'pending', 'pending', 'earlier'), null);
  assert.equal(hiddenText([row], 'error', 'pending', 'recent'), null);
  assert.equal(hiddenText([row], 'all', 'all', 'outside'), null);
});
