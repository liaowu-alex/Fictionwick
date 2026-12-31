import assert from 'node:assert/strict';
import test from 'node:test';
import {pinnedListText, scanListText} from './scan-list-text.ts';
import type {ListItem} from './scan-list.ts';

const id = 'DO_NOT_EXPORT_ID';
const entry: ListItem['entry'] = {
  id, beforeIndex:3, afterIndex:0, moved:true, kinds:['edited','moved'],
  before:{id, title:'旧名\r\n伪行', body:'DO_NOT_EXPORT_BODY'},
  after:{id, title:'新名\u202e', body:'DO_NOT_EXPORT_CURRENT'},
};
const failure: ListItem = {entry, id, kind:'error', attempts:2, reason:'计算\u2028失败'};
const pending: ListItem = {entry:{...entry, before:undefined, afterIndex:1, after:{...entry.after!,title:'  '}},
  id, kind:'pending', attempts:0, reason:'DO_NOT_EXPORT_REASON'};

test('plain text describes both chapter positions and only task metadata', () => {
  const text = scanListText([failure, pending], 'all', '存稿', '当前稿')!;
  assert.match(text, /失败 1 章 · 未核对 1 章/);
  assert.match(text, /核对失败 · 已核对 2 次\n存稿：第 4 章 · 旧名  伪行\n当前稿：第 1 章 · 新名\n原因：计算 失败/);
  assert.match(text, /2\. 未核对 · 已核对 0 次\n存稿：无此章\n当前稿：第 2 章 · 未命名章节/);
  assert.doesNotMatch(text, /DO_NOT_EXPORT|[\r\u2028\u202e]/u);
});

test('download checks both axes and describes actual membership without leaking identifiers', () => {
  const old = {...failure, id:'DO_NOT_EXPORT_OLD', entry:{...entry, id:'DO_NOT_EXPORT_OLD'}};
  const groupOf = (key: string) => key === old.id ? 'earlier' as const : 'never' as const;
  const text = scanListText([old, pending], 'all', '来源', '目标', {kind:'outside', groupOf})!;
  assert.match(text, /批次范围：最近两批外/);
  assert.deepEqual(text.match(/批次归属：.+/g), ['批次归属：已移出最近两批', '批次归属：从未纳入批次']);
  assert.doesNotMatch(text, /DO_NOT_EXPORT/);
  assert.equal(scanListText([old, pending], 'all', 'A', 'B', {kind:'earlier', groupOf}), null);
  assert.equal(scanListText([old], 'pending', 'A', 'B', {kind:'earlier', groupOf}), null);
  assert.equal(scanListText([old], 'error', 'A', 'B', {kind:'outside', groupOf:() => 'recent'}), null);
});

test('pinned downloads distinguish resolved counts and limit metadata to the filtered IDs', () => {
  const other = {...pending, id:'DO_NOT_EXPORT_PENDING', entry:{...pending.entry, id:'DO_NOT_EXPORT_PENDING'}};
  const state = {items:[failure, other], total:5, completed:2, ineligible:1, missing:0};
  const text = pinnedListText(state, 'pending', '存稿', '当前稿')!;
  assert.match(text, /固定总数 5 章 · 已核对 2 章 · 不适用 1 章/);
  assert.match(text, /仅列未核对 · 共 1 章/);
  assert.doesNotMatch(text, /DO_NOT_EXPORT|旧名|计算|新名/);
  assert.equal(pinnedListText({...state, total:6}, 'all', 'A', 'B'), null);
  assert.equal(pinnedListText({...state, missing:1, total:6}, 'all', 'A', 'B'), null);
  assert.equal(pinnedListText({...state, items:[failure, failure]}, 'error', 'A', 'B'), null);
  assert.equal(pinnedListText({...state, total:4, items:[other]}, 'error', 'A', 'B'), null);
});

test('empty and stale lists cannot be saved under a misleading filter', () => {
  assert.equal(scanListText([], 'all', 'A', 'B'), null);
  assert.equal(scanListText([failure,pending], 'pending', 'A', 'B'), null);
  assert.equal(scanListText([pending], 'error', 'A', 'B'), null);
  assert.match(scanListText([failure], 'error', 'A', 'B')!, /仅列失败 · 共 1 章/);
});
