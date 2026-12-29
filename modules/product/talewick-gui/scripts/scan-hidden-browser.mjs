import assert from 'node:assert/strict';
import {text as readText} from 'node:stream/consumers';
import {runBatchScenario} from './scan-results-fixture.mjs';

await runBatchScenario(async ({page,query,width,height,checklist,preview,panel,ids,result,calls,press,
  scanButton,listButton,focused,finishSlices,download:batchDownload,requests,errors})=>{
  const hidden=page.getByRole('region',{name:'最近批次筛选外待处理',exact:true});
  const button=name=>hidden.getByRole('button',{name,exact:true});
  const rowId=text=>{const m=text.match(/合成章(\d+)/);assert.ok(m,text);return 'batch-'+m[1];};
  const row=id=>hidden.getByRole('listitem').filter({hasText:'合成章'+id.slice(-2)});
  const listRows=()=>checklist.getByRole('listitem').filter({has:page.getByRole('checkbox')});
  const rows=async()=>{
    while(await button('上一页筛选外').count()&&await button('上一页筛选外').isEnabled())await press(button('上一页筛选外'));
    const found=[];
    for(;;){
      found.push(...await hidden.getByRole('listitem').allTextContents());
      if(!await button('下一页筛选外').count()||await button('下一页筛选外').isDisabled())break;
      await press(button('下一页筛选外'));
    }
    return found;
  };
  const listState=async()=>{
    const filters=await checklist.getByRole('button',{pressed:true}).allTextContents();
    while(await listButton('上一页').count()&&await listButton('上一页').isEnabled())await press(listButton('上一页'));
    const items=[];
    for(;;){
      for(const item of await listRows().all())items.push({id:rowId(await item.textContent()),checked:await item.getByRole('checkbox').isChecked()});
      if(!await listButton('下一页').count()||await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
    }
    return {filters,items};
  };
  const download=async expected=>{
    const event=page.waitForEvent('download');await press(button('下载筛选外清单'));const file=await event;
    assert.equal(file.suggestedFilename(),'最近批次筛选外待处理.txt');assert.equal(await file.failure(),null);
    const text=await readText(await file.createReadStream());
    let previous=-1;for(const id of expected){const offset=text.indexOf('合成章'+id.slice(-2));assert.ok(offset>previous,id);previous=offset;}
    for(const id of ids.filter(id=>!expected.includes(id)))assert.ok(!text.includes('合成章'+id.slice(-2)),id);
    for(const secret of ['PRIVATE_QUERY','PRIVATE_BODY','batch-','synthetic-source'])assert.ok(!text.includes(secret),secret);
    return text;
  };
  const confirmStopped=async()=>{
    const before=await calls();await press(preview.getByRole('button',{name:'确认核对已选',exact:true}));
    await press(scanButton('停止已选核对'));assert.deepEqual(await calls(),before);
  };
  await press(scanButton('核对各章改动'));await finishSlices();
  const initial=await calls();assert.equal(initial.length,24);assert.ok(initial.every(call=>call.result.status==='error'));
  await press(listButton('从未纳入批次'));
  // Select first16 in two pages; chapter24 is an unrelated selection added after confirmation.
  await press(listButton('全选本页'));await press(listButton('下一页'));await press(listButton('全选本页'));
  await press(listButton('预览已选核对'));assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),ids.slice(0,16));
  await confirmStopped();await hidden.waitFor();
  assert.equal(await checklist.getByRole('region',{name:'最近批次筛选外待处理',exact:true}).count(),0);
  assert.equal(await panel.getByRole('region',{name:'最近批次筛选外待处理',exact:true}).count(),0);
  assert.equal(await hidden.evaluate(el=>Boolean(el.compareDocumentPosition(document.querySelector('[aria-label="待处理章节清单"]'))&Node.DOCUMENT_POSITION_FOLLOWING)),true);
  const tail=listRows().filter({hasText:'合成章24'}).getByRole('checkbox');
  await tail.locator('xpath=ancestor::label[1]').click();await page.clock.runFor(1);assert.equal(await tail.isChecked(),true);
  const frozenBatch=await batchDownload();
  const baseline=await listState();assert.deepEqual(baseline.items.map(item=>item.id),ids.slice(16));
  const snapshot=await rows();assert.deepEqual(snapshot.map(rowId),ids.slice(0,16));
  for(const text of snapshot){assert.match(text,/未执行/);assert.match(text,/失败/);assert.match(text,/最近两批内/);}
  // Actual cross-page export includes all16, although page2 is displayed.
  const initialText=await download(ids.slice(0,16));assert.match(initialText,/未执行/);assert.match(initialText,/失败/);
  await page.evaluate(()=>{window.__createURL=URL.createObjectURL;URL.createObjectURL=()=>{throw new Error('synthetic');};});
  await press(button('下载筛选外清单'));
  assert.match(await hidden.getByRole('alert').textContent(),/未能下载/);
  await page.evaluate(()=>{URL.createObjectURL=window.__createURL;});
  assert.equal(await download(ids.slice(0,16)),initialText);
  assert.equal(await hidden.getByRole('alert').count(),0);
  await press(button('筛选外未核对'));await focused(hidden.getByRole('heading').first());
  assert.equal((await rows()).length,0);assert.equal(await button('下载筛选外清单').isDisabled(),true);
  await press(button('筛选外失败'));await focused(hidden.getByRole('heading').first());assert.equal((await rows()).length,16);
  await press(button('全部筛选外'));await press(button('下一页筛选外'));await focused(hidden.getByRole('heading').first());
  // A locate return focuses the corresponding row, while pagination itself focuses the heading.
  await press(row(ids[8]).getByRole('button',{name:'定位筛选外章节',exact:true}));await focused(result(ids[8]));
  await press(result(ids[8]).getByRole('button',{name:'上一处筛选外',exact:true}));await focused(result(ids[7]));
  await press(result(ids[7]).getByRole('button',{name:'下一处筛选外',exact:true}));await focused(result(ids[8]));
  await press(result(ids[8]).getByRole('button',{name:'返回筛选外清单',exact:true}));await focused(row(ids[8]));
  assert.deepEqual(await listState(),baseline);assert.deepEqual(await calls(),initial);
  // Successful retry removes09 from the hidden list; frozen recent result stays unprocessed.
  await press(row(ids[8]).getByRole('button',{name:'定位筛选外章节',exact:true}));
  await press(result(ids[8]).getByRole('button',{name:'重试本章',exact:true}));await finishSlices();
  assert.equal((await calls()).at(-1).id,ids[8]);assert.equal((await calls()).at(-1).result.status,'matched');
  await press(result(ids[8]).getByRole('button',{name:'返回筛选外清单',exact:true}));
  await page.clock.runFor(50);
  assert.equal(await hidden.evaluate(el=>{const active=document.activeElement;const item=active.closest('li');return el.contains(active)&&(item?/合成章(?:08|10)/.test(item.textContent):/^H[1-6]$/.test(active.tagName));}),true);
  assert.deepEqual((await rows()).map(rowId),ids.slice(0,16).filter(id=>id!==ids[8]));
  assert.deepEqual(await listState(),baseline);
  // Persistent failure01 remains and its live attempt/reason changes, not the frozen snapshot.
  while(await button('上一页筛选外').isEnabled())await press(button('上一页筛选外'));
  const before01=await row(ids[0]).textContent();
  await press(row(ids[0]).getByRole('button',{name:'定位筛选外章节',exact:true}));
  assert.equal(await result(ids[0]).getByRole('button',{name:'上一处筛选外',exact:true}).isDisabled(),true);
  await press(result(ids[0]).getByRole('button',{name:'重试本章',exact:true}));await finishSlices();
  await press(result(ids[0]).getByRole('button',{name:'返回筛选外清单',exact:true}));await focused(row(ids[0]));
  const after01=await row(ids[0]).textContent();assert.notEqual(after01,before01);assert.match(after01,/未执行/);assert.match(after01,/合成失败原因01第2次/);
  assert.equal(await batchDownload(),frozenBatch,'single retries preserve original batch download bytes');
  const afterRetries=await calls();assert.deepEqual(afterRetries.slice(24).map(call=>call.id),[ids[8],ids[0]]);
  await download(ids.slice(0,16).filter(id=>id!==ids[8]));assert.deepEqual(await listState(),baseline);
  // Hide by status only, then expose everything: zero hidden removes this independent region.
  await press(listButton('仅列未核对'));await press(listButton('全部批次范围'));
  assert.deepEqual((await rows()).map(rowId),ids.slice(0,16).filter(id=>id!==ids[8]));
  await press(listButton('全部待处理'));assert.equal(await hidden.count(),0);
  // Failed 01 stays checked, resolved 09 leaves the queue, unrelated 24 remains checked.
  await press(listButton('预览已选核对'));
  assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),[...ids.slice(0,16).filter(id=>id!==ids[8]),ids[23]]);
  await press(preview.getByRole('button',{name:'取消预览',exact:true}));
  await press(listButton('从未纳入批次'));await hidden.waitFor();
  // Replacement batch contains only24 and must reset the old hidden rows, filter, and page.
  await press(listButton('预览已选核对'));assert.deepEqual((await preview.getByRole('listitem').allTextContents()).map(rowId),[ids[23]]);
  await confirmStopped();assert.deepEqual((await rows()).map(rowId),[ids[23]]);
  await press(row(ids[23]).getByRole('button',{name:'定位筛选外章节',exact:true}));
  for(const name of ['上一处筛选外','下一处筛选外'])assert.equal(await result(ids[23]).getByRole('button',{name,exact:true}).isDisabled(),true);
  await press(result(ids[23]).getByRole('button',{name:'返回筛选外清单',exact:true}));await focused(row(ids[23]));
  if(process.env.TALEWICK_SCREENSHOT)await page.screenshot({path:process.env.TALEWICK_SCREENSHOT,fullPage:true});
  // Resolve the only hidden chapter. Return must focus a mounted checklist, not a stale row.
  await press(row(ids[23]).getByRole('button',{name:'定位筛选外章节',exact:true}));
  await press(result(ids[23]).getByRole('button',{name:'重试本章',exact:true}));await finishSlices();
  assert.equal(await hidden.count(),0);
  await press(result(ids[23]).getByRole('button',{name:'返回筛选外清单',exact:true}));
  await focused(checklist.getByRole('heading').first());
  await press(scanButton('清除核对'));assert.equal(await hidden.count(),0);assert.equal(await panel.count(),0);

  // Fresh session: 8 stopped pending tasks and two pages remaining in the original checklist.
  await press(scanButton('核对各章改动'));await press(scanButton('暂停核对'));
  await press(listButton('从未纳入批次'));await press(listButton('全选本页'));
  await press(listButton('预览已选核对'));await confirmStopped();
  await press(listButton('下一页'));
  const originalPage=await checklist.getByRole('status').textContent();
  assert.match(originalPage,/9–16 \/ 16 项/);
  await press(button('筛选外未核对'));
  assert.deepEqual((await rows()).map(rowId),ids.slice(0,8));
  await press(row(ids[0]).getByRole('button',{name:'定位筛选外章节',exact:true}));
  await press(result(ids[0]).getByRole('button',{name:'优先核对本章',exact:true}));await finishSlices();
  await press(result(ids[0]).getByRole('button',{name:'返回筛选外清单',exact:true}));
  await focused(row(ids[1]));
  assert.deepEqual((await rows()).map(rowId),ids.slice(1,8));
  await download(ids.slice(1,8));
  await press(button('筛选外失败'));
  assert.deepEqual((await rows()).map(rowId),[ids[0]]);
  assert.match(await row(ids[0]).textContent(),/未执行.*累计尝试 0 次.*失败.*累计尝试 1 次/);
  const onlyFailure=await download([ids[0]]);
  assert.match(onlyFailure,/未执行[\s\S]*当前 · 失败/);
  assert.equal(await checklist.getByRole('status').textContent(),originalPage);
  await press(listButton('仅列未核对'));
  assert.match(await row(ids[0]).textContent(),/状态筛选和批次范围筛选/);
  assert.match(await row(ids[1]).textContent(),/隐藏原因：批次范围筛选/);
  await press(listButton('全部批次范围'));
  assert.deepEqual((await rows()).map(rowId),[ids[0]]);
  assert.match(await row(ids[0]).textContent(),/隐藏原因：状态筛选/);
  const end=await calls();await query.fill('PRIVATE_BODY');await page.clock.runFor(100);assert.equal(await hidden.count(),0);assert.deepEqual(await calls(),end);
  assert.equal(await page.evaluate(()=>window.__readScanFixture()),await page.evaluate(()=>window.__scanFixture));
  assert.equal(await page.getByLabel('合成恢复调用',{exact:true}).textContent(),'[]');assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log(`PASS scan hidden (${width}x${height}): independent region, live filters, pages, focus, retry/remove, frozen status, download, unchanged checklist, replacement/reset`);
});
