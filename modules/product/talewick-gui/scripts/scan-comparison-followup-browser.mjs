import assert from 'node:assert/strict';
import {runBatchScenario} from './scan-results-fixture.mjs';

await runBatchScenario(async ({page,query,width,height,checklist,preview,panel,ids,result,calls,press,
  scanButton,listButton,batchButton,finishSlices,allItems,download,assertChapterOrder,requests,errors})=>{
  const comparison=page.getByRole('region',{name:'两次批次对比',exact:true});
  const follow=page.getByRole('region',{name:'对比核对预览',exact:true});
  const recent=page.getByRole('region',{name:'继续核对预览',exact:true});
  const button=name=>comparison.getByRole('button',{name,exact:true});
  const fbutton=name=>follow.getByRole('button',{name,exact:true});
  const rowId=text=>{const match=text.match(/合成章(\d+)/);assert.ok(match,text);return 'batch-'+match[1];};
  const toggle=async box=>{
    const before=await box.isChecked();assert.equal(await box.isEnabled(),true);
    await box.locator('xpath=ancestor::label[1]').click();await page.clock.runFor(1);
    assert.equal(await box.isChecked(),!before);
  };
  const allSelected=async()=>{
    while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
    const found=[];
    for(;;){
      for(const box of await checklist.getByRole('checkbox').all())if(await box.isChecked())found.push(rowId(await box.evaluate(el=>el.closest('li').textContent)));
      if(await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
    }
    return found;
  };
  const candidates=async()=>{
    while(await fbutton('上一页预览').count()&&await fbutton('上一页预览').isEnabled())await press(fbutton('上一页预览'));
    const found=[];
    for(;;){
      for(const box of await follow.getByRole('checkbox').all()){
        assert.equal(await box.isChecked(),true);
        const number=found.length+1;
        assert.equal(await box.getAttribute('aria-label'),`对比核对第 ${number} 项`);
        found.push(rowId(await follow.getByRole('group',{name:`对比核对第 ${number} 项详情`,exact:true}).textContent()));
      }
      if(!await fbutton('下一页预览').count()||await fbutton('下一页预览').isDisabled())break;
      await press(fbutton('下一页预览'));
    }
    return found;
  };
  const comparisonIds=async()=>{
    while(await button('上一页对比').count()&&await button('上一页对比').isEnabled())await press(button('上一页对比'));
    const found=[];
    for(;;){
      found.push(...(await comparison.getByRole('listitem').allTextContents()).map(rowId));
      if(!await button('下一页对比').count()||await button('下一页对比').isDisabled())break;
      await press(button('下一页对比'));
    }
    return found;
  };
  const onlyPreview=async target=>{
    for(const locator of [preview,recent,follow])assert.equal(await locator.count(),locator===target?1:0,'only one preview may exist');
  };
  // First batch includes all24, but its tail remains unprocessed. Second includes only01.
  await press(scanButton('核对各章改动'));await page.clock.runFor(16);await press(scanButton('暂停核对'));
  assert.ok((await calls()).length>=3&&(await calls()).length<=8);
  await press(listButton('全选筛选结果'));await press(listButton('预览已选核对'));
  const beforeFirst=await calls();await press(preview.getByRole('button',{name:'确认核对已选',exact:true}));
  await page.clock.runFor(16);await press(scanButton('停止已选核对'));
  const firstProcessed=(await calls()).length-beforeFirst.length;assert.ok(firstProcessed>=3&&firstProcessed<=8);
  await press(listButton('清空勾选'));
  while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
  await toggle(checklist.getByRole('listitem').filter({hasText:'合成章01'}).getByRole('checkbox'));
  await press(listButton('预览已选核对'));
  assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),[ids[0]]);
  await press(preview.getByRole('button',{name:'确认核对已选',exact:true}));await finishSlices();
  await press(button('展开批次对比'));assert.deepEqual(await comparisonIds(),ids);
  // Chapter09 is frozen-unprocessed but now solved; the next preview must omit it.
  await press(result(ids[8]).getByRole('button',{name:'优先核对本章',exact:true}));await finishSlices();
  await press(result(ids[8]).getByRole('button',{name:'重试本章',exact:true}));await finishSlices();
  assert.equal((await calls()).at(-1).result.status,'matched');
  // The frozen row for 11 is still unprocessed, but its live action must now be a retry.
  await press(result(ids[10]).getByRole('button',{name:'优先核对本章',exact:true}));await finishSlices();
  assert.equal((await calls()).at(-1).result.status,'error');
  await press(listButton('全选筛选结果'));
  while(await listButton('下一页').isEnabled())await press(listButton('下一页'));
  await toggle(checklist.getByRole('listitem').filter({hasText:'合成章24'}).getByRole('checkbox'));
  const selection=await allSelected();assert.ok(selection.includes(ids[0]));assert.ok(!selection.includes(ids[23]));
  await press(listButton('仅列失败'));
  const beforePreviews=await calls();
  // Switching preview ownership discards the earlier preview, without scanning or replacing snapshots.
  await press(listButton('预览已选核对'));await onlyPreview(preview);
  await press(button('预览对比核对'));await onlyPreview(follow);
  await press(batchButton('预览继续核对'));await onlyPreview(recent);
  await press(button('预览对比核对'));await onlyPreview(follow);
  await press(listButton('预览已选核对'));await onlyPreview(preview);
  await press(preview.getByRole('button',{name:'取消预览',exact:true}));
  assert.deepEqual(await calls(),beforePreviews);
  // All comparison candidates contain the persistent failure plus omitted eligible tail.
  const omitted=ids.slice(firstProcessed).filter(id=>id!==ids[8]);
  await press(button('预览对比核对'));assert.deepEqual(await candidates(),[ids[0],...omitted]);
  const oldText=await download();
  const oldRetries=omitted.filter(id=>beforePreviews.some(call=>call.id===id));
  await press(fbutton('只选重试'));
  assert.ok((await follow.textContent()).includes(`首次核对 0、重试 ${1+oldRetries.length}`));
  await press(fbutton('只选首次核对'));
  assert.ok((await follow.textContent()).includes(`首次核对 ${omitted.length-oldRetries.length}、重试 0`));
  await press(fbutton('取消对比核对'));assert.deepEqual(await calls(),beforePreviews);
  assert.equal(await download(),oldText);
  await press(button('本次未纳入'));await press(button('下一页对比'));await press(button('预览对比核对'));
  assert.deepEqual(await candidates(),omitted);assert.ok(omitted.length>8);
  const live=await calls(),retries=omitted.filter(id=>live.some(call=>call.id===id)).length;
  assert.match(await follow.getByRole('status').textContent(),new RegExp(`首次核对 ${omitted.length-retries}、重试 ${retries}`));
  // Changing comparison page retains preview; changing its filter and collapsing cancel it.
  await press(button('上一页对比'));assert.equal(await follow.count(),1);
  await press(button('仍失败'));assert.equal(await follow.count(),0);
  await press(button('预览对比核对'));
  assert.ok((await follow.textContent()).includes(`有 ${omitted.length} 章待处理内容将移出两轮对比`));
  await press(button('收起批次对比'));assert.equal(await follow.count(),0);
  await press(button('展开批次对比'));await press(button('本次未纳入'));
  await press(button('预览对比核对'));assert.deepEqual(await candidates(),omitted);
  await press(fbutton('取消对比核对'));assert.deepEqual(await calls(),beforePreviews);
  await press(button('预览对比核对'));await press(fbutton('清空本次选择'));
  assert.equal(await fbutton('确认对比核对').isDisabled(),true);await press(fbutton('全选可处理章'));
  const excluded=[omitted[0],omitted[8]];
  await toggle(follow.getByRole('checkbox',{name:'对比核对第 1 项',exact:true}));
  await press(fbutton('查看下页待选章'));
  await toggle(follow.getByRole('checkbox',{name:'对比核对第 9 项',exact:true}));
  await press(fbutton('上一页预览'));
  assert.equal(await follow.getByRole('checkbox',{name:'对比核对第 1 项',exact:true}).isChecked(),false);
  const queue=omitted.filter(id=>!excluded.includes(id));
  assert.deepEqual(await calls(),beforePreviews);
  assert.match(await follow.textContent(),/有 2 章待处理内容将移出两轮对比/);
  assert.equal(await download(),oldText);
  const beforeConfirm=await calls();
  await fbutton('确认对比核对').evaluate(el=>{el.click();el.click();});
  await page.clock.runFor(17);
  await press(scanButton('停止已选核对'));
  const executed=(await calls()).slice(beforeConfirm.length);
  assert.ok(executed.length>0&&executed.length<queue.length);
  assert.deepEqual(executed.map(call=>call.id),queue.slice(0,executed.length));
  for(const call of executed)assert.equal(call.attempt,beforeConfirm.filter(old=>old.id===call.id).length+1);
  assert.equal(await follow.count(),0);
  await press(batchButton('全部结果'));assert.deepEqual((await allItems()).map(rowId),queue);
  const newText=await download();
  assertChapterOrder(newText,queue);
  for(const id of [...excluded,ids[0],ids[8]])assert.ok(!newText.includes('合成章'+id.slice(-2)));
  await press(listButton('全部待处理'));
  assert.deepEqual(await allSelected(),selection.filter(id=>!executed.some(call=>call.id===id)));
  assert.equal(await button('展开批次对比').isVisible(),true);
  await press(button('展开批次对比'));assert.deepEqual(await comparisonIds(),[ids[0],...queue],'pair rolls from single01 to newly confirmed queue');
  assert.ok(!(await comparisonIds()).includes(ids[1]));
  // The previous-only failure was never in the latest batch. Recover it directly.
  await press(button('本次未纳入'));await press(button('预览对比核对'));
  assert.deepEqual(await candidates(),[ids[0]]);
  assert.match(await follow.textContent(),/本次未纳入.*上次批次第 1 项为失败/);
  const beforeRecovery=await calls();
  await press(fbutton('确认对比核对'));await finishSlices();
  const recovery=(await calls()).slice(beforeRecovery.length);
  assert.deepEqual(recovery.map(call=>call.id),[ids[0]]);
  assert.equal(recovery[0].attempt,beforeRecovery.filter(call=>call.id===ids[0]).length+1);
  assert.deepEqual((await allItems()).map(rowId),[ids[0]]);
  await press(button('展开批次对比'));
  assert.deepEqual(await comparisonIds(),[...queue,ids[0]]);
  if(process.env.TALEWICK_SCREENSHOT)await page.screenshot({path:process.env.TALEWICK_SCREENSHOT,fullPage:true});
  // New query invalidates an open comparison preview and its ability to confirm.
  await press(button('预览对比核对'));await onlyPreview(follow);
  const finalCalls=await calls();await query.fill('changed-query');await page.clock.runFor(100);
  assert.equal(await comparison.count(),0);assert.equal(await follow.count(),0);
  assert.equal(await page.getByRole('button',{name:'确认对比核对',exact:true}).count(),0);
  assert.deepEqual(await calls(),finalCalls);
  assert.equal(await page.evaluate(()=>window.__readScanFixture()),await page.evaluate(()=>window.__scanFixture));
  assert.equal(await page.getByLabel('合成恢复调用',{exact:true}).textContent(),'[]');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log(`PASS comparison follow-up (${width}x${height}): omitted eligibility, live skip, preview ownership, pages, exclusions, stop, selection isolation, rolling pair, invalidation`);
});
