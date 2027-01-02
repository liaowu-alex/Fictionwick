import assert from 'node:assert/strict';
import {text as readText} from 'node:stream/consumers';
import {runBatchScenario} from './scan-results-fixture.mjs';

await runBatchScenario(async ({page,query,width,height,checklist,panel,ids,result,calls,press,
  scanButton,listButton,focused,finishSlices,requests,errors})=>{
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

  const record=id=>review.getByRole('listitem',{name:`上次固定第 ${ids.indexOf(id)+1} 项记录`,exact:true});
  const scope=async(old,live)=>{await press(button(old));await press(button(live));};
  const firstPage=async()=>{while(await button('上一页记录').isEnabled())await press(button('上一页记录'));};
  const locate=async id=>{
    await firstPage();
    while(!await record(id).count()){
      assert.equal(await button('下一页记录').isEnabled(),true,id);await press(button('下一页记录'));
    }
    await press(record(id).getByRole('button',{name:'定位记录章节',exact:true}));await focused(result(id));
  };
  const back=async(id,target)=>{
    await press(result(id).getByRole('button',{name:'返回上次记录',exact:true}));
    await focused(target?record(target):review.getByRole('status').first());
  };
  const retry=async id=>{
    const beforeRetry=await calls();await press(result(id).getByRole('button',{name:'重试本章',exact:true}));await finishSlices();
    assert.deepEqual((await calls()).slice(beforeRetry.length).map(call=>call.id),[id]);
  };
  const snapshotGroups={...groups,all:fixed};
  const oldLabels={all:'全部上次记录',...labels};
  const currentGroups={all:fixed,remaining:fixed.filter(id=>!groups.completed.includes(id)&&!groups.ineligible.includes(id)),completed:groups.completed,ineligible:groups.ineligible,changed:[]};
  const liveLabels={all:'全部当前状态',remaining:'当前待处理',completed:'当前已核对',ineligible:'当前不适用',changed:'此后已再核对'};
  // Independent Cartesian intersection oracle; no production navigation helper used.
  for(const [old,oldLabel] of Object.entries(oldLabels))for(const [live,liveLabel] of Object.entries(liveLabels)){
    await scope(oldLabel,liveLabel);
    assert.deepEqual((await records()).map(rowId),snapshotGroups[old].filter(id=>currentGroups[live].includes(id)),`${old}/${live}`);
  }
  await scope('全部上次记录','全部当前状态');
  assert.deepEqual((await records()).map(rowId),fixed);
  const beforeNav=await calls();
  // The source chapter can be absent from a narrowed comparison view. Revealing
  // it must leave the preview open and preserve a deliberate exclusion.
  await press(scanButton('只看失败章节'));
  assert.equal(await page.locator('.tw-manuscript-history-change').count(),24-groups.completed.length-groups.ineligible.length);
  await press(button('预览剩余核对'));
  const firstChoice=remaining.getByRole('checkbox',{name:'剩余核对第 1 项',exact:true});
  await toggle(firstChoice);
  await locate(ids[2]);await back(ids[2],ids[2]);
  assert.equal(await page.locator('.tw-manuscript-history-change').count(),24);
  assert.equal(await firstChoice.isChecked(),false);
  await press(remaining.getByRole('button',{name:'取消剩余核对',exact:true}));
  assert.deepEqual(await calls(),beforeNav);
  await locate(ids[8]);
  await press(result(ids[8]).getByRole('button',{name:'上一条记录',exact:true}));await focused(result(ids[7]));
  await back(ids[7],ids[7]);assert.match(await review.getByRole('status').textContent(),/第 1 \/ 3 页/);
  await locate(ids[7]);await press(result(ids[7]).getByRole('button',{name:'下一条记录',exact:true}));await focused(result(ids[8]));
  await back(ids[8],ids[8]);assert.match(await review.getByRole('status').textContent(),/第 2 \/ 3 页/);
  assert.deepEqual(await calls(),beforeNav);
  // Completed and ineligible chapter results remain navigable, although not eligible for a new run.
  for(const [live,wanted] of [['当前已核对',groups.completed],['当前不适用',groups.ineligible]]){
    await scope('全部上次记录',live);await download(wanted);
    assert.equal(await button('预览剩余核对').isDisabled(),true);
    await locate(wanted[0]);await back(wanted[0],wanted[0]);
  }
  assert.deepEqual(await calls(),beforeNav);
  // Preview survives ordinary pagination/locate; either filter dimension invalidates it.
  await scope('上次未执行','当前待处理');await press(button('预览剩余核对'));
  assert.deepEqual(await choiceIds(),groups.unprocessed);
  await press(button('下一页记录'));assert.equal(await remaining.count(),1);
  await locate(groups.unprocessed[0]);await back(groups.unprocessed[0],groups.unprocessed[0]);assert.equal(await remaining.count(),1);
  await press(button('全部当前状态'));assert.equal(await remaining.count(),0);
  await press(button('预览剩余核对'));await press(button('全部上次记录'));assert.equal(await remaining.count(),0);
  assert.deepEqual(await calls(),beforeNav);
  // A retry temporarily unmounts the review; anchor and intersection must survive.
  await scope('上次未执行','当前待处理');
  const first=groups.unprocessed[0],last=groups.unprocessed.at(-1);assert.ok(groups.unprocessed.length>=3);
  await locate(first);await retry(first);assert.equal((await calls()).at(-1).result.status,'matched');
  await back(first,groups.unprocessed[1]); // first disappeared: next in original order
  assert.equal(await button('上次未执行').getAttribute('aria-pressed'),'true');
  assert.equal(await button('当前待处理').getAttribute('aria-pressed'),'true');
  await locate(last);assert.equal(await result(last).getByRole('button',{name:'下一条记录',exact:true}).isDisabled(),true);
  await retry(last);await back(last,groups.unprocessed.at(-2)); // no next: previous
  const still=groups.unprocessed.filter(id=>id!==first&&id!==last);
  assert.deepEqual((await records()).map(rowId),still);await download(still);
  await scope('上次未执行','当前已核对');assert.deepEqual((await records()).map(rowId),[first,last]);await download([first,last]);
  await scope('上次未执行','全部当前状态');assert.deepEqual((await records()).map(rowId),groups.unprocessed);
  // "Changed" is attempts-based; it includes a retried chapter that still fails.
  await scope('上次失败','当前待处理');await locate(ids[0]);await retry(ids[0]);
  assert.equal((await calls()).at(-1).result.status,'error');await back(ids[0],ids[0]);
  await scope('全部上次记录','此后已再核对');assert.deepEqual((await records()).map(rowId),[ids[0],first,last]);
  await download([ids[0],first,last]);await press(button('预览剩余核对'));assert.deepEqual(await choiceIds(),[ids[0]]);
  await press(remaining.getByRole('button',{name:'取消剩余核对',exact:true}));
  // Exhaust a two-row intersection: next row first, then empty status fallback.
  await scope('上次未纳入','当前待处理');await locate(excluded[0]);await retry(excluded[0]);await back(excluded[0],excluded[1]);
  await locate(excluded[1]);await retry(excluded[1]);await back(excluded[1]);
  assert.equal((await records()).length,0);
  for(const name of ['下载核对记录','预览剩余核对'])assert.equal(await button(name).isDisabled(),true);
  await scope('上次未纳入','当前已核对');assert.deepEqual((await records()).map(rowId),excluded);
  await scope('上次未执行','当前待处理');await download(still);
  await press(button('预览剩余核对'));assert.deepEqual(await choiceIds(),still);
  const beforeConfirm=await calls();await press(remaining.getByRole('button',{name:'确认剩余核对',exact:true}));await finishSlices();
  assert.deepEqual((await calls()).slice(beforeConfirm.length).map(call=>call.id),still);
  // Check reset before manually changing any filters.
  for(const name of ['全部上次记录','全部当前状态'])assert.equal(await button(name).getAttribute('aria-pressed'),'true');
  assert.equal(await button('上一页记录').isDisabled(),true);
  // New record resets stale anchor; only the current fixed pending scope is captured.
  await scope('全部上次记录','全部当前状态');
  assert.deepEqual((await records()).map(rowId),[ids[0],...still]);
  assert.equal(await page.getByRole('button',{name:'返回上次记录',exact:true}).count(),0);
  if(process.env.TALEWICK_SCREENSHOT)await page.screenshot({path:process.env.TALEWICK_SCREENSHOT,fullPage:true});
  await locate(ids[0]);await press(pbutton('解除固定'));
  assert.equal(await review.count(),0);assert.equal(await page.getByRole('button',{name:'返回上次记录',exact:true}).count(),0);
  const end=await calls();await query.fill('PRIVATE_BODY');await page.clock.runFor(100);assert.deepEqual(await calls(),end);
  assert.equal(await page.evaluate(()=>window.__readScanFixture()),await page.evaluate(()=>window.__scanFixture));
  assert.equal(await page.getByLabel('合成恢复调用',{exact:true}).textContent(),'[]');assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log(`PASS review navigation (${width}x${height}): intersection matrix, cross-page anchors, completed/ineligible navigation, retry fallback, download/preview scope, new-record reset`);
});
