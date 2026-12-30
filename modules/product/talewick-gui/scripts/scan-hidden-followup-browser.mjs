import assert from 'node:assert/strict';
import {text as readText} from 'node:stream/consumers';
import {runBatchScenario} from './scan-results-fixture.mjs';

await runBatchScenario(async ({page,query,width,height,checklist,preview,panel,ids,calls,press,
  scanButton,listButton,batchButton,finishSlices,allItems,requests,errors})=>{
  const hidden=page.getByRole('region',{name:'最近批次筛选外待处理',exact:true});
  const follow=page.getByRole('region',{name:'筛选外核对预览',exact:true});
  const recent=page.getByRole('region',{name:'继续核对预览',exact:true});
  const comparison=page.getByRole('region',{name:'两次批次对比',exact:true});
  const hbutton=name=>hidden.getByRole('button',{name,exact:true});
  const fbutton=name=>follow.getByRole('button',{name,exact:true});
  const rowId=text=>{const m=text.match(/合成章(\d+)/);assert.ok(m,text);return 'batch-'+m[1];};
  const listRows=()=>checklist.getByRole('listitem').filter({has:page.getByRole('checkbox')});
  const toggle=async box=>{
    const before=await box.isChecked();await box.locator('xpath=ancestor::label[1]').click();await page.clock.runFor(1);
    assert.equal(await box.isChecked(),!before);
  };
  const walkList=async()=>{
    while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
    const found=[];
    for(;;){
      for(const row of await listRows().all())found.push({id:rowId(await row.textContent()),selected:await row.getByRole('checkbox').isChecked()});
      if(await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
    }
    return found;
  };
  const choices=async()=>{
    while(await fbutton('上一页预览').count()&&await fbutton('上一页预览').isEnabled())await press(fbutton('上一页预览'));
    const found=[];
    for(;;){
      for(const box of await follow.getByRole('checkbox').all()){
        const n=found.length+1;
        assert.equal(await box.getAttribute('aria-label'),`筛选外核对第 ${n} 项`);
        found.push({id:rowId(await follow.getByRole('group',{name:`筛选外核对第 ${n} 项详情`,exact:true}).textContent()),selected:await box.isChecked()});
      }
      if(!await fbutton('下一页预览').count()||await fbutton('下一页预览').isDisabled())break;await press(fbutton('下一页预览'));
    }
    return found;
  };
  const hiddenIds=async()=>{
    while(await hbutton('上一页筛选外').count()&&await hbutton('上一页筛选外').isEnabled())await press(hbutton('上一页筛选外'));
    const found=[];
    for(;;){
      found.push(...(await hidden.getByRole('listitem').allTextContents()).map(rowId));
      if(!await hbutton('下一页筛选外').count()||await hbutton('下一页筛选外').isDisabled())break;await press(hbutton('下一页筛选外'));
    }
    return found;
  };
  const open=()=>press(hbutton('预览筛选外核对'));
  const cancel=()=>press(fbutton('取消筛选外核对'));

  await press(scanButton('核对各章改动'));await page.clock.runFor(16);await press(scanButton('暂停核对'));
  const ordinary=await calls();assert.ok(ordinary.length>=3&&ordinary.length<=8);
  assert.deepEqual(ordinary.map(call=>call.id),ids.slice(0,ordinary.length));
  await press(listButton('从未纳入批次'));
  const batch=ids.slice(0,20);
  while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
  for(;;){
    for(const row of await listRows().all())if(batch.includes(rowId(await row.textContent())))await toggle(row.getByRole('checkbox'));
    if(await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
  }
  await press(listButton('预览已选核对'));assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),batch);
  await press(preview.getByRole('button',{name:'确认核对已选',exact:true}));await press(scanButton('停止已选核对'));
  assert.deepEqual(await calls(),ordinary);await hidden.waitFor();
  await toggle(listRows().filter({hasText:'合成章24'}).getByRole('checkbox'));
  const originalList=await walkList(),originalSelection=[...batch,ids[23]];
  assert.deepEqual(originalList.map(row=>row.id),ids.slice(20));
  await press(hbutton('下一页筛选外'));
  const pageBefore=await hidden.getByRole('listitem').allTextContents();
  await open();assert.equal(await hidden.getByRole('region',{name:'筛选外核对预览',exact:true}).count(),1);
  assert.deepEqual(await choices(),batch.map(id=>({id,selected:true})));await cancel();
  assert.deepEqual(await hidden.getByRole('listitem').allTextContents(),pageBefore);assert.deepEqual(await walkList(),originalList);
  assert.deepEqual(await calls(),ordinary);
  // Filters and other previews invalidate, whereas outer page navigation preserves the open preview.
  await open();await press(hbutton('下一页筛选外'));assert.equal(await follow.count(),1);await cancel();
  await open();await press(hbutton('筛选外失败'));assert.equal(await follow.count(),0);
  await open();assert.deepEqual((await choices()).map(row=>row.id),ids.slice(0,ordinary.length));await cancel();
  await press(hbutton('筛选外未核对'));await open();assert.deepEqual((await choices()).map(row=>row.id),batch.slice(ordinary.length));await cancel();
  await press(hbutton('全部筛选外'));await open();await press(listButton('仅列失败'));assert.equal(await follow.count(),0);
  await press(listButton('全部待处理'));await open();await press(listButton('最近两批外'));assert.equal(await follow.count(),0);
  await press(listButton('从未纳入批次'));await open();await press(batchButton('预览继续核对'));
  assert.equal(await follow.count(),0);assert.equal(await recent.count(),1);
  await open();assert.equal(await recent.count(),0);
  await press(listButton('预览已选核对'));assert.equal(await follow.count(),0);assert.equal(await preview.count(),1);
  await press(preview.getByRole('button',{name:'取消预览',exact:true}));
  assert.deepEqual(await calls(),ordinary);
  // Mixed shortcuts apply to all preview pages and replace this preview's selection only.
  await open();
  assert.match(await follow.getByRole('status').textContent(),new RegExp(`首次核对 ${20-ordinary.length}、重试 ${ordinary.length}`));
  await press(fbutton('只选首次核对'));
  assert.deepEqual((await choices()).filter(row=>row.selected).map(row=>row.id),batch.slice(ordinary.length));
  await press(fbutton('只选重试'));assert.deepEqual((await choices()).filter(row=>row.selected).map(row=>row.id),batch.slice(0,ordinary.length));
  await press(fbutton('清空本次选择'));assert.equal(await fbutton('确认筛选外核对').isDisabled(),true);
  await press(fbutton('全选可处理章'));
  while(await fbutton('上一页预览').isEnabled())await press(fbutton('上一页预览'));
  const excluded=[ids[1],ids[9]];
  await toggle(follow.getByRole('checkbox',{name:'筛选外核对第 2 项',exact:true}));await press(fbutton('查看下页待选章'));
  await toggle(follow.getByRole('checkbox',{name:'筛选外核对第 10 项',exact:true}));
  const queue=batch.filter(id=>!excluded.includes(id));assert.deepEqual((await choices()).filter(row=>row.selected).map(row=>row.id),queue);
  assert.deepEqual(await calls(),ordinary);assert.deepEqual(await walkList(),originalList);
  await press(fbutton('确认筛选外核对'));await page.clock.runFor(16);await press(scanButton('停止已选核对'));
  const executed=(await calls()).slice(ordinary.length);assert.ok(executed.length>0&&executed.length<queue.length);
  assert.deepEqual(executed.map(call=>call.id),queue.slice(0,executed.length));
  for(const call of executed)assert.equal(call.attempt,ordinary.filter(old=>old.id===call.id).length+1);
  assert.equal(await follow.count(),0);
  assert.equal(await hbutton('全部筛选外').getAttribute('aria-pressed'),'true');
  if(await hbutton('上一页筛选外').count())assert.equal(await hbutton('上一页筛选外').isDisabled(),true);
  await press(batchButton('全部结果'));assert.deepEqual((await allItems()).map(rowId),queue);
  assert.equal(await listButton('从未纳入批次').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await walkList(),originalList);
  // Unlike batch completion by itself, failed and unexecuted choices remain selected; only resolved rows drop.
  await press(listButton('全部批次范围'));
  const resolved=new Set(executed.filter(call=>call.result.status!=='error').map(call=>call.id));
  assert.deepEqual((await walkList()).filter(row=>row.selected).map(row=>row.id),originalSelection.filter(id=>!resolved.has(id)));
  await press(listButton('从未纳入批次'));
  const recovery=page.getByRole('region',{name:'筛选外核对去向',exact:true});
  const failed=executed.filter(call=>call.result.status==='error').map(call=>call.id);
  assert.ok(failed.length>0);
  assert.ok((await recovery.textContent()).includes(`本次失败 ${failed.length} 章、未执行 ${queue.length-executed.length} 章、上批有而本次未纳入 2 章`));
  await press(recovery.getByRole('button',{name:'查看本次失败',exact:true}));
  assert.deepEqual((await allItems()).map(rowId),failed);
  await press(recovery.getByRole('button',{name:'查看本次未纳入',exact:true}));
  assert.equal(await comparison.getByRole('button',{name:'本次未纳入',exact:true}).getAttribute('aria-pressed'),'true');
  assert.deepEqual((await comparison.getByRole('listitem').allTextContents()).map(rowId),excluded);
  // Recovery of unexecuted chapters uses recent results; exclusions stay outside that next confirmation.
  await press(recovery.getByRole('button',{name:'查看本次未执行',exact:true}));
  assert.deepEqual((await allItems()).map(rowId),queue.slice(executed.length));
  assert.deepEqual(await calls(),[...ordinary,...executed]);
  await press(batchButton('预览继续核对'));
  const resumedQueue=queue.slice(executed.length);
  const resumeIds=[];
  for(;;){
    for(const box of await recent.getByRole('checkbox').all())resumeIds.push(rowId(await box.evaluate(el=>el.closest('[role="group"][aria-label$="详情"]').textContent)));
    const next=recent.getByRole('button',{name:'下一页预览',exact:true});if(!await next.count()||await next.isDisabled())break;await press(next);
  }
  assert.deepEqual(resumeIds,resumedQueue);
  const beforeResume=await calls();await press(recent.getByRole('button',{name:'确认继续核对',exact:true}));await finishSlices();
  assert.equal(await recovery.count(),0);
  const resumed=(await calls()).slice(beforeResume.length);assert.deepEqual(resumed.map(call=>call.id),resumedQueue);
  for(const call of resumed)assert.equal(call.attempt,beforeResume.filter(old=>old.id===call.id).length+1);
  // Privacy: actual exported latest snapshot contains no body/query/internal identifiers.
  await press(batchButton('全部结果'));const event=page.waitForEvent('download');await press(batchButton('下载批次明细'));
  const file=await event;assert.equal(await file.failure(),null);const text=await readText(await file.createReadStream());
  for(const secret of ['PRIVATE_BODY','PRIVATE_QUERY','batch-','synthetic-source'])assert.ok(!text.includes(secret));
  if(process.env.TALEWICK_SCREENSHOT)await page.screenshot({path:process.env.TALEWICK_SCREENSHOT,fullPage:true});
  await open();const end=await calls();await query.fill('PRIVATE_BODY');await page.clock.runFor(100);
  assert.equal(await follow.count(),0);assert.equal(await hidden.count(),0);assert.deepEqual(await calls(),end);
  assert.equal(await page.evaluate(()=>window.__readScanFixture()),await page.evaluate(()=>window.__scanFixture));
  assert.equal(await page.getByLabel('合成恢复调用',{exact:true}).textContent(),'[]');assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log(`PASS hidden follow-up (${width}x${height}): mixed shortcuts, pages/exclusion, cancel/invalidation, exact execution, retained selection, omitted recovery, resume, privacy`);
});
