import assert from 'node:assert/strict';
import {text as readText} from 'node:stream/consumers';
import {runBatchScenario} from './scan-results-fixture.mjs';

await runBatchScenario(async ({page,query,width,height,checklist,preview,panel,ids,result,calls,press,
  scanButton,listButton,finishSlices,requests,errors})=>{
  const pinned=page.getByRole('region',{name:'固定核对范围',exact:true});
  const pinPreview=page.getByRole('region',{name:'固定核对预览',exact:true});
  const review=page.getByRole('region',{name:'上次固定核对',exact:true});
  const remaining=page.getByRole('region',{name:'剩余核对预览',exact:true});
  const pbutton=name=>pinned.getByRole('button',{name,exact:true});
  const button=name=>review.getByRole('button',{name,exact:true});
  const rowId=text=>{const m=text.match(/合成章(\d+)/);assert.ok(m,text);return 'batch-'+m[1];};
  const listRows=()=>checklist.getByRole('listitem').filter({has:page.getByRole('checkbox')});
  const toggle=async box=>{
    const was=await box.isChecked();await box.locator('xpath=ancestor::label[1]').click();await page.clock.runFor(1);
    assert.equal(await box.isChecked(),!was);
  };
  const select=async wanted=>{
    await press(listButton('全部待处理'));await press(listButton('全部批次范围'));
    if(await listButton('清空勾选').isEnabled())await press(listButton('清空勾选'));
    while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
    for(;;){
      for(const row of await listRows().all())if(wanted.includes(rowId(await row.textContent())))await toggle(row.getByRole('checkbox'));
      if(await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
    }
  };
  const records=async()=>{
    while(await button('上一页记录').count()&&await button('上一页记录').isEnabled())await press(button('上一页记录'));
    const found=[];
    for(;;){
      found.push(...await review.getByRole('listitem').allTextContents());
      if(!await button('下一页记录').count()||await button('下一页记录').isDisabled())break;await press(button('下一页记录'));
    }
    return found;
  };
  const download=async expected=>{
    const event=page.waitForEvent('download');await press(button('下载核对记录'));const file=await event;
    assert.equal(file.suggestedFilename(),'上次固定核对.txt');assert.equal(await file.failure(),null);
    const text=await readText(await file.createReadStream());let prior=-1;
    for(const id of expected){const offset=text.indexOf('合成章'+id.slice(-2));assert.ok(offset>prior,id);prior=offset;}
    for(const id of ids.filter(id=>!expected.includes(id)))assert.ok(!text.includes('合成章'+id.slice(-2)),id);
    for(const secret of ['PRIVATE_BODY','PRIVATE_QUERY','batch-','synthetic-source'])assert.ok(!text.includes(secret),secret);
    return text;
  };
  const choiceIds=async()=>{
    const back=remaining.getByRole('button',{name:'上一页预览',exact:true}),next=remaining.getByRole('button',{name:'下一页预览',exact:true});
    while(await back.count()&&await back.isEnabled())await press(back);
    const found=[];
    for(;;){
      for(const box of await remaining.getByRole('checkbox').all()){
        assert.equal(await box.isChecked(),true);
        found.push(rowId(await box.evaluate(el=>el.closest('[role="group"][aria-label$="详情"]').textContent)));
      }
      if(!await next.count()||await next.isDisabled())break;await press(next);
    }
    return found;
  };
  const labels={error:'上次失败',unprocessed:'上次未执行',omitted:'上次未纳入',completed:'上次已核对',ineligible:'上次不适用'};
  const checkGroups=async expected=>{
    for(const [key,label] of Object.entries(labels)){
      await press(button(label));assert.deepEqual((await records()).map(rowId),expected[key],label);
      if(!expected[key].length)assert.equal(await button('下载核对记录').isDisabled(),true);
    }
    await press(button('全部上次记录'));
  };

  await press(scanButton('核对各章改动'));await finishSlices();
  assert.equal((await calls()).length,24);assert.equal(await review.count(),0);
  const fixed=ids.slice(0,20);await select(fixed);await press(listButton('固定已选范围'));
  assert.equal(await review.count(),0);
  await press(pbutton('预览固定核对'));
  await toggle(pinPreview.getByRole('checkbox',{name:'固定核对第 5 项',exact:true}));
  await press(pinPreview.getByRole('button',{name:'下一页预览',exact:true}));
  await toggle(pinPreview.getByRole('checkbox',{name:'固定核对第 10 项',exact:true}));
  const excluded=[ids[4],ids[9]],queue=fixed.filter(id=>!excluded.includes(id));
  const before=await calls();await press(pinPreview.getByRole('button',{name:'确认固定核对',exact:true}));
  await page.clock.runFor(16);await press(scanButton('停止已选核对'));
  const executed=(await calls()).slice(before.length);assert.ok(executed.length>=3&&executed.length<=8);
  assert.deepEqual(executed.map(call=>call.id),queue.slice(0,executed.length));
  await review.waitFor();assert.equal(await button('全部上次记录').isVisible(),true,'first stopped fixed run opens the review');
  assert.equal(await pinned.getByRole('region',{name:'上次固定核对',exact:true}).count(),0);
  assert.equal(await panel.getByRole('region',{name:'上次固定核对',exact:true}).count(),0);
  const groups={error:executed.filter(c=>c.result.status==='error').map(c=>c.id),
    unprocessed:queue.slice(executed.length),omitted:excluded,
    completed:executed.filter(c=>['matched','context'].includes(c.result.status)).map(c=>c.id),
    ineligible:executed.filter(c=>c.result.status==='ineligible').map(c=>c.id)};
  await checkGroups(groups);
  const original=await records();assert.deepEqual(original.map(rowId),fixed);
  for(const text of original){
    const id=rowId(text),attempt=executed.some(call=>call.id===id)?2:1;
    assert.ok(text.includes(`当时累计尝试 ${attempt} 次`),id);
  }
  const originalExport=await download(fixed); // currently last page; includes completed and omitted too
  await press(button('上次未纳入'));await download(excluded);await press(button('全部上次记录'));
  // Ordinary confirmed batches roll three times, but this distinct fixed-review snapshot is untouched.
  for(const id of ids.slice(20,23)){
    await select([id]);await press(listButton('预览已选核对'));
    const start=await calls();await press(preview.getByRole('button',{name:'确认核对已选',exact:true}));await finishSlices();
    assert.deepEqual((await calls()).slice(start.length).map(call=>call.id),[id]);
    assert.deepEqual(await records(),original);assert.equal(await download(fixed),originalExport);
  }
  // Resolve an old-unprocessed chapter through an ordinary single retry. Frozen grouping stays unchanged.
  const solved=groups.unprocessed[0];assert.ok(solved);
  const oldRecord=original.find(text=>rowId(text)===solved);
  await press(result(solved).getByRole('button',{name:'重试本章',exact:true}));await finishSlices();
  assert.equal((await calls()).at(-1).id,solved);assert.equal((await calls()).at(-1).result.status,'matched');
  await checkGroups(groups);
  const liveRecords=await records();assert.deepEqual(liveRecords.map(rowId),fixed);
  for(const text of liveRecords)if(rowId(text)!==solved)assert.equal(text,original.find(row=>rowId(row)===rowId(text)));
  const changedRecord=liveRecords.find(text=>rowId(text)===solved);
  assert.notEqual(changedRecord,oldRecord,'live status/attempt updates while frozen group remains unprocessed');
  assert.match(changedRecord,/上次：未执行.*当时累计尝试 1 次/);
  assert.match(changedRecord,/现在：涉及改动.*累计尝试 2 次/);
  await press(button('上次未执行'));await download(groups.unprocessed); // still includes now-resolved chapter
  const resumeQueue=groups.unprocessed.filter(id=>id!==solved);
  await press(button('预览剩余核对'));assert.deepEqual(await choiceIds(),resumeQueue);
  const beforeCancel=await calls();await press(remaining.getByRole('button',{name:'取消剩余核对',exact:true}));
  assert.deepEqual(await calls(),beforeCancel);assert.deepEqual((await records()).map(rowId),groups.unprocessed);
  await press(button('预览剩余核对'));assert.deepEqual(await choiceIds(),resumeQueue);
  // Only explicit confirmation replaces the review, capturing all currently pending fixed IDs.
  const beforeResume=await calls();const latest=new Map(beforeResume.map(call=>[call.id,call.result.status]));
  const pendingAtConfirm=fixed.filter(id=>!latest.has(id)||latest.get(id)==='error');
  await press(remaining.getByRole('button',{name:'确认剩余核对',exact:true}));await finishSlices();
  const resumed=(await calls()).slice(beforeResume.length);assert.deepEqual(resumed.map(call=>call.id),resumeQueue);
  for(const call of resumed)assert.equal(call.attempt,beforeResume.filter(old=>old.id===call.id).length+1);
  assert.ok(resumed.every(call=>call.result.status==='matched'));
  await press(button('全部上次记录'));assert.deepEqual((await records()).map(rowId),pendingAtConfirm);
  const nextOmitted=pendingAtConfirm.filter(id=>!resumeQueue.includes(id));
  await checkGroups({error:[],unprocessed:[],omitted:nextOmitted,completed:resumeQueue,ineligible:[]});
  await download(pendingAtConfirm);
  assert.ok(!pendingAtConfirm.includes(solved));assert.ok(!pendingAtConfirm.includes(ids[2]));
  await press(button('上次已核对'));assert.equal(await button('预览剩余核对').isDisabled(),true);
  await press(button('上次未纳入'));await press(button('预览剩余核对'));assert.deepEqual(await choiceIds(),nextOmitted);
  if(process.env.TALEWICK_SCREENSHOT)await page.screenshot({path:process.env.TALEWICK_SCREENSHOT,fullPage:true});
  const end=await calls();await press(pbutton('解除固定'));
  assert.equal(await review.count(),0);assert.equal(await remaining.count(),0);assert.equal(await pinned.count(),0);
  assert.deepEqual(await calls(),end);
  // Start a fresh pin with one failed chapter and three unscanned chapters. The first
  // confirmation is filtered to failures only and stops before any calls are made.
  await press(scanButton('清除核对'));
  await press(scanButton('核对各章改动'));await press(scanButton('暂停核对'));
  await press(result(ids[0]).getByRole('button',{name:'优先核对本章',exact:true}));await finishSlices();
  const baseline=await calls();assert.equal(baseline.at(-1).id,ids[0]);
  await select(ids.slice(0,4));await press(listButton('固定已选范围'));
  await press(pbutton('固定失败'));await press(pbutton('预览固定核对'));
  await press(pinPreview.getByRole('button',{name:'确认固定核对',exact:true}));
  await press(scanButton('停止已选核对'));assert.deepEqual(await calls(),baseline);
  await checkGroups({error:[],unprocessed:[ids[0]],omitted:ids.slice(1,4),completed:[],ineligible:[]});
  await press(button('预览剩余核对'));
  assert.deepEqual(await choiceIds(),ids.slice(0,4));
  const chooseRemaining=name=>remaining.getByRole('button',{name,exact:true});
  await press(chooseRemaining('只选重试'));
  assert.match(await remaining.getByRole('status').first().textContent(),/首次核对 0、重试 1/);
  await press(chooseRemaining('只选首次核对'));
  await toggle(remaining.getByRole('checkbox',{name:'剩余核对第 4 项',exact:true}));
  await press(chooseRemaining('确认剩余核对'));await finishSlices();
  assert.deepEqual((await calls()).slice(baseline.length).map(c=>c.id),ids.slice(1,3));
  await checkGroups({error:[],unprocessed:[],omitted:[ids[0],ids[3]],completed:[ids[1]],ineligible:[ids[2]]});
  assert.equal(await pbutton('固定失败').getAttribute('aria-pressed'),'true');
  await press(button('上次未纳入'));await press(button('预览剩余核对'));
  assert.deepEqual(await choiceIds(),[ids[0],ids[3]]);
  await query.fill('PRIVATE_BODY');await page.clock.runFor(100);
  assert.equal(await review.count(),0);assert.equal(await remaining.count(),0);
  assert.equal(await page.evaluate(()=>window.__readScanFixture()),await page.evaluate(()=>window.__scanFixture));
  assert.equal(await page.getByLabel('合成恢复调用',{exact:true}).textContent(),'[]');assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log(`PASS pin review (${width}x${height}): stopped groups/pages, independent snapshot across three batches, live state, private download, eligible-only resume, replacement, release`);
});
