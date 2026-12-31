import assert from 'node:assert/strict';
import {text as readText} from 'node:stream/consumers';
import {runBatchScenario} from './scan-results-fixture.mjs';

await runBatchScenario(async ({page,query,width,height,checklist,preview,ids,result,calls,press,
  scanButton,listButton,batchButton,focused,finishSlices,allItems,requests,errors})=>{
  const pinned=page.getByRole('region',{name:'固定核对范围',exact:true});
  const follow=page.getByRole('region',{name:'固定核对预览',exact:true});
  const button=name=>pinned.getByRole('button',{name,exact:true});
  const fbutton=name=>follow.getByRole('button',{name,exact:true});
  const rowId=text=>{const m=text.match(/合成章(\d+)/);assert.ok(m,text);return 'batch-'+m[1];};
  const listRows=()=>checklist.getByRole('listitem').filter({has:page.getByRole('checkbox')});
  const pinRow=id=>pinned.getByRole('listitem').filter({hasText:'合成章'+id.slice(-2)});
  const toggle=async box=>{
    const before=await box.isChecked();await box.locator('xpath=ancestor::label[1]').click();await page.clock.runFor(1);
    assert.equal(await box.isChecked(),!before);
  };
  const listSelection=async()=>{
    while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
    const selected=[];
    for(;;){
      for(const row of await listRows().all())if(await row.getByRole('checkbox').isChecked())selected.push(rowId(await row.textContent()));
      if(await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
    }
    return selected;
  };
  const select=async wanted=>{
    await press(listButton('全部待处理'));await press(listButton('全部批次范围'));
    if(await listButton('清空勾选').isEnabled())await press(listButton('清空勾选'));
    while(await listButton('上一页').isEnabled())await press(listButton('上一页'));
    for(;;){
      for(const row of await listRows().all())if(wanted.includes(rowId(await row.textContent())))await toggle(row.getByRole('checkbox'));
      if(await listButton('下一页').isDisabled())break;await press(listButton('下一页'));
    }
    assert.deepEqual(await listSelection(),wanted);
  };
  const pinIds=async()=>{
    while(await button('上一页固定').count()&&await button('上一页固定').isEnabled())await press(button('上一页固定'));
    const found=[];
    for(;;){
      found.push(...(await pinned.getByRole('listitem').allTextContents()).map(rowId));
      if(!await button('下一页固定').count()||await button('下一页固定').isDisabled())break;await press(button('下一页固定'));
    }
    return found;
  };
  const choices=async()=>{
    while(await fbutton('上一页预览').count()&&await fbutton('上一页预览').isEnabled())await press(fbutton('上一页预览'));
    const found=[];
    for(;;){
      for(const box of await follow.getByRole('checkbox').all()){
        const n=found.length+1;assert.equal(await box.getAttribute('aria-label'),`固定核对第 ${n} 项`);
        found.push({id:rowId(await follow.getByRole('group',{name:`固定核对第 ${n} 项详情`,exact:true}).textContent()),selected:await box.isChecked()});
      }
      if(!await fbutton('下一页预览').count()||await fbutton('下一页预览').isDisabled())break;await press(fbutton('下一页预览'));
    }
    return found;
  };
  const download=async expected=>{
    const event=page.waitForEvent('download');await press(button('下载固定清单'));const file=await event;
    assert.equal(file.suggestedFilename(),'固定待处理清单.txt');assert.equal(await file.failure(),null);
    const text=await readText(await file.createReadStream());let prior=-1;
    for(const id of expected){const offset=text.indexOf('合成章'+id.slice(-2));assert.ok(offset>prior,id);prior=offset;}
    for(const id of ids.filter(id=>!expected.includes(id)))assert.ok(!text.includes('合成章'+id.slice(-2)),id);
    for(const secret of ['PRIVATE_QUERY','PRIVATE_BODY','batch-','synthetic-source'])assert.ok(!text.includes(secret),secret);
    return text;
  };
  await press(scanButton('核对各章改动'));await page.clock.runFor(16);await press(scanButton('暂停核对'));
  const initial=await calls();assert.ok(initial.length>=3&&initial.length<=8);
  const fixed=ids.slice(0,20);
  await select(fixed);await press(listButton('固定已选范围'));await pinned.waitFor();
  assert.equal(await listButton('固定已选范围').count(),0);assert.deepEqual(await pinIds(),fixed);
  assert.equal(await checklist.getByRole('region',{name:'固定核对范围',exact:true}).count(),0);
  await press(listButton('清空勾选'));await press(listButton('仅列未核对'));await press(listButton('从未纳入批次'));
  assert.deepEqual(await pinIds(),fixed);assert.deepEqual(await calls(),initial);
  // Three immediately stopped batches outside the pin roll recent history without changing fixed IDs.
  for(const id of ids.slice(20,23)){
    await select([id]);await press(listButton('预览已选核对'));
    await press(preview.getByRole('button',{name:'确认核对已选',exact:true}));await press(scanButton('停止已选核对'));
    assert.deepEqual(await calls(),initial);assert.deepEqual(await pinIds(),fixed);
  }
  await press(button('固定失败'));assert.deepEqual(await pinIds(),initial.map(call=>call.id));
  await download(initial.map(call=>call.id));
  await press(button('固定未核对'));assert.deepEqual(await pinIds(),fixed.slice(initial.length));
  await press(button('全部固定待处理'));await pinIds();await download(fixed);
  // Locate from page2 and cross its boundary; returning lands on the corresponding pinned row.
  await press(button('上一页固定'));
  await press(pinRow(ids[8]).getByRole('button',{name:'定位固定章节',exact:true}));await focused(result(ids[8]));
  await press(result(ids[8]).getByRole('button',{name:'上一处固定',exact:true}));await focused(result(ids[7]));
  await press(result(ids[7]).getByRole('button',{name:'下一处固定',exact:true}));await focused(result(ids[8]));
  await press(result(ids[8]).getByRole('button',{name:'返回固定范围',exact:true}));await focused(pinRow(ids[8]));
  assert.deepEqual(await calls(),initial);
  // Original selection deliberately differs from fixed membership, and stays separate from preview choices.
  const original=[...fixed,ids[23]];await select(original);
  await press(listButton('仅列失败'));await press(listButton('最近两批外'));
  await press(button('预览固定核对'));assert.deepEqual(await choices(),fixed.map(id=>({id,selected:true})));
  await press(fbutton('取消固定核对'));assert.deepEqual(await calls(),initial);assert.deepEqual(await pinIds(),fixed);
  await press(button('预览固定核对'));await press(fbutton('只选首次核对'));
  assert.deepEqual((await choices()).filter(row=>row.selected).map(row=>row.id),fixed.slice(initial.length));
  await press(fbutton('只选重试'));assert.deepEqual((await choices()).filter(row=>row.selected).map(row=>row.id),fixed.slice(0,initial.length));
  await press(fbutton('清空本次选择'));assert.equal(await fbutton('确认固定核对').isDisabled(),true);
  await press(fbutton('全选可处理章'));
  while(await fbutton('上一页预览').isEnabled())await press(fbutton('上一页预览'));
  const excluded=[ids[4],ids[9]];
  await toggle(follow.getByRole('checkbox',{name:'固定核对第 5 项',exact:true}));await press(fbutton('查看下页待选章'));
  await toggle(follow.getByRole('checkbox',{name:'固定核对第 10 项',exact:true}));
  const queue=fixed.filter(id=>!excluded.includes(id));assert.deepEqual((await choices()).filter(row=>row.selected).map(row=>row.id),queue);
  await press(fbutton('确认固定核对'));await page.clock.runFor(16);await press(scanButton('停止已选核对'));
  const executed=(await calls()).slice(initial.length);assert.ok(executed.length>=3&&executed.length<queue.length);
  assert.deepEqual(executed.map(call=>call.id),queue.slice(0,executed.length));
  for(const call of executed)assert.equal(call.attempt,initial.filter(old=>old.id===call.id).length+1);
  assert.equal(await listButton('仅列失败').getAttribute('aria-pressed'),'true');assert.equal(await listButton('最近两批外').getAttribute('aria-pressed'),'true');
  const resolved=new Set(executed.filter(call=>call.result.status!=='error').map(call=>call.id));
  assert.ok(resolved.has(ids[1]));assert.ok(resolved.has(ids[2])); // real context and ineligible both leave pending list
  await press(button('全部固定待处理'));const remaining=fixed.filter(id=>!resolved.has(id));assert.deepEqual(await pinIds(),remaining);
  const completed=executed.filter(call=>['matched','context'].includes(call.result.status)).length;
  const ineligible=executed.filter(call=>call.result.status==='ineligible').length;
  const latest=new Map((await calls()).map(call=>[call.id,call]));
  const failed=remaining.filter(id=>latest.get(id)?.result.status==='error').length;
  const summary=await pinned.textContent();
  for(const fragment of [`固定总数 20 章`,`已核对 ${completed} 章`,`不适用 ${ineligible} 章`,`当前失败 ${failed} 章`,`未核对 ${remaining.length-failed} 章`])assert.ok(summary.includes(fragment),fragment);
  await download(remaining);
  await press(batchButton('全部结果'));assert.deepEqual((await allItems()).map(rowId),queue);
  await press(listButton('全部待处理'));await press(listButton('全部批次范围'));
  assert.deepEqual(await listSelection(),original.filter(id=>!resolved.has(id)),'failed/excluded/unexecuted and unrelated24 remain selected');
  assert.ok((await listSelection()).includes(ids[0]));
  // Unpin invalidates an open pin preview; pinning a new scope does not resurrect old IDs.
  await press(button('预览固定核对'));await press(button('解除固定'));assert.equal(await pinned.count(),0);assert.equal(await follow.count(),0);
  assert.equal(await listButton('固定已选范围').isVisible(),true);
  await select([ids[0],ids[23]]);await press(listButton('仅列未核对'));await press(listButton('固定已选范围'));assert.deepEqual(await pinIds(),[ids[23]]);
  await press(pinRow(ids[23]).getByRole('button',{name:'定位固定章节',exact:true}));
  for(const name of ['上一处固定','下一处固定'])assert.equal(await result(ids[23]).getByRole('button',{name,exact:true}).isDisabled(),true);
  await press(result(ids[23]).getByRole('button',{name:'返回固定范围',exact:true}));await focused(pinRow(ids[23]));
  if(process.env.TALEWICK_SCREENSHOT)await page.screenshot({path:process.env.TALEWICK_SCREENSHOT,fullPage:true});
  const end=await calls();await press(scanButton('清除核对'));assert.equal(await pinned.count(),0);assert.deepEqual(await calls(),end);
  // Before a first batch, cancel on filter change, retry a failed download and exhaust a one-chapter pin.
  await press(scanButton('核对各章改动'));await press(scanButton('暂停核对'));
  await select([ids[23]]);await press(listButton('固定已选范围'));
  await press(button('预览固定核对'));await press(button('固定失败'));
  assert.equal(await follow.count(),0);assert.ok(await button('预览固定核对').isDisabled());
  assert.deepEqual(await calls(),end);
  await press(button('全部固定待处理'));
  await page.evaluate(()=>{window.savedURL=URL.createObjectURL;URL.createObjectURL=()=>{throw new Error('synthetic download failure');};});
  await press(button('下载固定清单'));assert.match(await pinned.getByRole('alert').textContent(),/未能下载固定清单/);
  await page.evaluate(()=>{URL.createObjectURL=window.savedURL;delete window.savedURL;});
  await download([ids[23]]);assert.equal(await pinned.getByRole('alert').count(),0);
  for(const attempt of [1,2]){
    await press(button('预览固定核对'));await press(fbutton('确认固定核对'));await finishSlices();
    assert.deepEqual((await calls()).slice(end.length).map(call=>call.id),Array(attempt).fill(ids[23]));
    if(attempt===1){
      assert.match(await pinned.textContent(),/当前失败 1 章/);
      assert.deepEqual(await listSelection(),[ids[23]]);
    }
  }
  assert.match(await pinned.textContent(),/固定总数 1 章 · 已核对 1 章 · 不适用 0 章 · 当前失败 0 章 · 未核对 0 章/);
  assert.equal(await pinned.getByRole('listitem').count(),0);
  for(const name of ['下载固定清单','预览固定核对'])assert.ok(await button(name).isDisabled());
  assert.deepEqual(await listSelection(),[]);
  await query.fill('PRIVATE_BODY');await page.clock.runFor(100);assert.equal(await pinned.count(),0);
  assert.equal(await page.evaluate(()=>window.__readScanFixture()),await page.evaluate(()=>window.__scanFixture));
  assert.equal(await page.getByLabel('合成恢复调用',{exact:true}).textContent(),'[]');assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log(`PASS pinned scan (${width}x${height}): fixed IDs across filters/selections/three batches, pages/navigation, mixed preview, exact calls, retained choices, TXT, unpin/reset`);
});
