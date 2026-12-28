import assert from 'node:assert/strict';
import {text as readText} from 'node:stream/consumers';
import {runBatchScenario} from './scan-results-fixture.mjs';

await runBatchScenario(async ({page,query,width,height,checklist,preview,panel,ids,result,calls,press,
  scanButton,listButton,batchButton,focused,finishSlices,requests,errors})=>{
  const history=['全部批次范围','最近两批内','最近两批外','已移出最近两批','从未纳入批次'];
  const rowId=text=>{const match=text.match(/合成章(\d+)/);assert.ok(match,text);return 'batch-'+match[1];};
  const listRows=()=>checklist.getByRole('listitem').filter({has:page.getByRole('checkbox')});
  const walk=async()=>{
    while(await listButton('上一页').count()&&await listButton('上一页').isEnabled())await press(listButton('上一页'));
    const rows=[];
    for(;;){
      for(const row of await listRows().all())rows.push({id:rowId(await row.textContent()),text:await row.textContent(),selected:await row.getByRole('checkbox').isChecked()});
      if(!await listButton('下一页').count()||await listButton('下一页').isDisabled())break;
      await press(listButton('下一页'));
    }
    return rows;
  };
  const toggle=async box=>{
    const was=await box.isChecked();await box.locator('xpath=ancestor::label[1]').click();await page.clock.runFor(1);
    assert.equal(await box.isChecked(),!was);
  };
  const choose=async wanted=>{
    if(await listButton('清空勾选').isEnabled())await press(listButton('清空勾选'));
    await press(listButton('全部待处理'));await press(listButton(history[0]));
    while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
    for(;;){
      for(const row of await listRows().all())if(wanted.includes(rowId(await row.textContent())))await toggle(row.getByRole('checkbox'));
      if(await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
    }
    await press(listButton('预览已选核对'));
    assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),wanted);
  };
  const stopImmediately=async wanted=>{
    await choose(wanted);const before=await calls();
    await press(preview.getByRole('button',{name:'确认核对已选',exact:true}));
    await press(scanButton('停止已选核对'));await panel.waitFor();
    assert.deepEqual(await calls(),before,'confirmation then immediate stop runs no chapter');
  };
  const download=async(label,wanted,groups)=>{
    const pending=page.waitForEvent('download');await press(listButton('下载待处理清单'));const file=await pending;
    assert.equal(await file.failure(),null);assert.ok(file.suggestedFilename().endsWith('.txt'));
    const text=await readText(await file.createReadStream());assert.ok(text.includes('批次范围：'+label));
    let prior=-1;
    for(const id of wanted){const offset=text.indexOf('合成章'+id.slice(-2));assert.ok(offset>prior,id);prior=offset;}
    for(const id of ids.filter(id=>!wanted.includes(id)))assert.ok(!text.includes('合成章'+id.slice(-2)),id);
    for(const label of new Set(groups))assert.ok(text.includes('批次归属：'+label),label);
    for(const secret of ['PRIVATE_QUERY','PRIVATE_BODY','batch-','synthetic-source'])assert.ok(!text.includes(secret),secret);
    return text;
  };
  const follow=page.getByRole('region',{name:'继续核对预览',exact:true});
  const comparison=page.getByRole('region',{name:'两次批次对比',exact:true});
  const comparisonFollow=page.getByRole('region',{name:'对比核对预览',exact:true});
  const followIds=async(region,prefix)=>{
    const prev=region.getByRole('button',{name:'上一页预览',exact:true}),next=region.getByRole('button',{name:'下一页预览',exact:true});
    while(await prev.count()&&await prev.isEnabled())await press(prev);
    const found=[];
    for(;;){
      for(const box of await region.getByRole('checkbox').all()){
        assert.equal(await box.isChecked(),true);
        found.push(rowId(await region.getByRole('group',{name:`${prefix}第 ${found.length+1} 项详情`,exact:true}).textContent()));
      }
      if(!await next.count()||await next.isDisabled())break;await press(next);
    }
    return found;
  };

  await press(scanButton('核对各章改动'));await page.clock.runFor(16);await press(scanButton('暂停核对'));
  const initial=await calls();assert.ok(initial.length>=3&&initial.length<=8);
  await press(listButton(history[4]));assert.deepEqual((await walk()).map(row=>row.id),ids,'ordinary checks never enroll in batches');
  await press(listButton(history[1]));assert.equal((await walk()).length,0);
  // Every confirmed row counts, even when the batch was stopped before its first execution.
  await stopImmediately(ids.slice(0,10));
  await press(listButton(history[1]));assert.deepEqual((await walk()).map(row=>row.id),ids.slice(0,10));
  await stopImmediately(ids.slice(10,12));await stopImmediately(ids.slice(12,14));
  // A non-batch task must keep chapter15 in never, and add a failure within that history group.
  await press(result(ids[14]).getByRole('button',{name:'优先核对本章',exact:true}));await finishSlices();
  assert.equal((await calls()).at(-1).id,ids[14]);
  const failures=new Set([...initial.map(call=>call.id),ids[14]]);
  const ranges=new Map([[history[0],ids],[history[1],ids.slice(10,14)],
    [history[2],[...ids.slice(0,10),...ids.slice(14)]],[history[3],ids.slice(0,10)],[history[4],ids.slice(14)]]);
  await press(listButton('全部待处理'));
  for(const [label,range] of ranges){
    const count=await listButton(label).locator('..').locator(':scope > span').textContent();
    assert.equal(count.trim(),`${range.length} 章`);
  }
  const group=id=>ids.indexOf(id)<10?history[3]:ids.indexOf(id)<14?history[1]:history[4];
  for(const [status,predicate] of [['全部待处理',()=>true],['仅列失败',id=>failures.has(id)],['仅列未核对',id=>!failures.has(id)]]){
    await press(listButton(status));
    for(const [label,range] of ranges){
      await press(listButton(label));const rows=await walk();assert.deepEqual(rows.map(row=>row.id),range.filter(predicate),`${status} × ${label}`);
      for(const row of rows)assert.ok(row.text.includes(group(row.id)),row.text);
    }
  }
  await press(listButton('全部待处理'));await press(listButton(history[2]));
  const outside=ranges.get(history[2]);assert.ok(outside.length>8);
  // Download at last page must include every page of the intersection.
  await walk();await download(history[2],outside,outside.map(group));
  await press(listButton('仅列失败'));await download(history[2],outside.filter(id=>failures.has(id)),[history[3],history[4]]);
  // Selection survives history changes; preview scope and its hidden count are independent.
  await press(listButton('全部待处理'));await choose([ids[10]]);
  await press(preview.getByRole('button',{name:'取消预览',exact:true}));
  await press(listButton(history[2]));await press(listButton('全选筛选结果'));
  await press(listButton('预览已选核对'));
  assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),outside);
  assert.match(await preview.textContent(),/筛选外跳过 1 章/);
  const noCalls=await calls();await press(listButton(history[4]));assert.equal(await preview.count(),0,'history change cancels checklist preview');
  await press(listButton('预览已选核对'));
  assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),ids.slice(14));
  await press(preview.getByRole('button',{name:'取消预览',exact:true}));
  await press(listButton(history[0]));assert.deepEqual((await walk()).filter(row=>row.selected).map(row=>row.id),ids.filter(id=>outside.includes(id)||id===ids[10]));
  assert.deepEqual(await calls(),noCalls);
  // Navigation follows the filtered list and cannot step into a hidden chapter.
  await press(listButton(history[4]));while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
  await press(listRows().first().getByRole('button',{name:'定位本章',exact:true}));await focused(result(ids[14]));
  assert.equal(await result(ids[14]).getByRole('button',{name:'上一处待处理',exact:true}).isDisabled(),true);
  await press(result(ids[14]).getByRole('button',{name:'下一处待处理',exact:true}));await focused(result(ids[15]));
  await press(result(ids[15]).getByRole('button',{name:'返回待处理清单',exact:true}));
  assert.deepEqual(await calls(),noCalls);
  // Recent-result and comparison follow-ups ignore the current never/failed checklist view.
  await press(listButton('仅列失败'));
  await press(batchButton('预览继续核对'));assert.deepEqual(await followIds(follow,'继续核对'),ids.slice(12,14));
  await press(follow.getByRole('button',{name:'取消继续核对',exact:true}));
  await press(comparison.getByRole('button',{name:'展开批次对比',exact:true}));
  await press(comparison.getByRole('button',{name:'预览对比核对',exact:true}));
  assert.deepEqual(await followIds(comparisonFollow,'对比核对'),ids.slice(10,14));
  await press(comparisonFollow.getByRole('button',{name:'取消对比核对',exact:true}));assert.deepEqual(await calls(),noCalls);
  if(process.env.TALEWICK_SCREENSHOT)await page.screenshot({path:process.env.TALEWICK_SCREENSHOT,fullPage:true});
  // Clear and query change forget batch membership. A new ordinary scan cannot restore it.
  await press(scanButton('清除核对'));assert.equal(await comparison.count(),0);assert.equal(await panel.count(),0);
  await press(scanButton('核对各章改动'));await page.clock.runFor(16);await press(scanButton('暂停核对'));
  await press(listButton('全部待处理'));await press(listButton(history[1]));assert.equal((await walk()).length,0);
  await press(listButton(history[4]));assert.ok((await walk()).length>0);
  await query.fill('PRIVATE_BODY');await page.clock.runFor(100);assert.equal(await panel.count(),0);
  await press(scanButton('核对各章改动'));await page.clock.runFor(16);await press(scanButton('暂停核对'));
  await press(listButton('全部待处理'));await press(listButton(history[3]));assert.equal((await walk()).length,0);
  await press(listButton(history[1]));assert.equal((await walk()).length,0);
  assert.equal(await page.evaluate(()=>window.__readScanFixture()),await page.evaluate(()=>window.__scanFixture));
  assert.equal(await page.getByLabel('合成恢复调用',{exact:true}).textContent(),'[]');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log(`PASS scan history (${width}x${height}): zero-execution batches, rolling membership, state intersections, hidden selection, TXT, scoped navigation, independent follow-ups, reset`);
});
