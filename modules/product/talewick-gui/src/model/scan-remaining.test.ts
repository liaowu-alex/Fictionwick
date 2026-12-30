import assert from 'node:assert/strict';
import test from 'node:test';
import type {ChangeRow} from './scan-comparison.ts';
import type {ListItem} from './scan-list.ts';
import type {ResultRow, ResultStatus} from './scan-results.ts';
import {remainingByOutcome} from './scan-remaining.ts';

function record(id: string, status: ResultStatus): ResultRow {
  return {id, status, kind:'pending', order:1, attempts:1, before:'同名', after:'同名', reason:''};
}

function outstanding(...ids: string[]): ListItem[] {
  return ids.map(id => ({
    id, kind:'error', attempts:3, reason:'当前失败',
    entry:{id, beforeIndex:0, afterIndex:0, moved:false, kinds:['edited']},
  }));
}

test('recovery groups live tasks by last recorded outcome, not by later retry status', () => {
  const rows: ChangeRow[] = [
    {id:'a', kind:'persistent', previous:record('a','error'), current:record('a','error')},
    {id:'b', kind:'unprocessed', previous:record('b','error'), current:record('b','unprocessed')},
    {id:'c', kind:'omitted', previous:record('c','unprocessed')},
    {id:'d', kind:'omitted', previous:record('d','error')},
    {id:'e', kind:'omitted', previous:record('e','matched')},
    {id:'f', kind:'resolved', previous:record('f','error'), current:record('f','matched')},
  ];
  const live = outstanding('a','b','c','d','other');
  assert.deepEqual(remainingByOutcome(rows,live), {error:1,unprocessed:1,omitted:2});
  assert.deepEqual(remainingByOutcome(rows,outstanding('b','d')), {error:0,unprocessed:1,omitted:1});
  assert.deepEqual(remainingByOutcome(rows,[]), {error:0,unprocessed:0,omitted:0});
});

test('recovery ignores duplicate identities and cannot borrow another chapter’s result', () => {
  const entry: ChangeRow = {id:'x', kind:'omitted', previous:record('x','error')};
  const rows: ChangeRow[] = [entry, entry, {id:'y', kind:'failed', current:record('z','error')}];
  assert.deepEqual(remainingByOutcome(rows,outstanding('x','x','y')), {error:0,unprocessed:0,omitted:1});
});
