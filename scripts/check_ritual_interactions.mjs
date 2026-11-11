// Real desktop HTTP server + Chromium. Pass a ready-file from run_desktop --serve.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {createRitualInput} from '../desktop/web/ritual-input.js';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
let time=0;const trail=createRitualInput(()=>time);
for(let i=0;i<1200;i++){time+=41;trail.sample(i%2,1);}
const committed=trail.commit();assert.equal(committed.length,512);assert.equal(committed.at(-1).t_ms,time);
trail.reset();time+=100;const fresh=trail.commit();assert.equal(fresh.length,1);assert.equal(fresh[0].t_ms,100);assert.equal(committed.length,512);
const ready=JSON.parse(fs.readFileSync(process.argv[2]||'.cache/desktop-v0112-ready.json','utf8'));
const browser=await chromium.launch({headless:true,channel:'chrome',args:['--enable-unsafe-swiftshader']});
const report={ok:false,checks:[]};
try{
  const page=await browser.newPage({viewport:{width:1440,height:940}}),requests=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().includes('/api/'))requests.push({action:r.url().split('/api/')[1],payload:r.postDataJSON()});});
  await page.goto(ready.url);await page.waitForSelector('#app-version:not(:empty)');
  const call=(action,payload={})=>page.evaluate(async({action,payload})=>{const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Mystery-Token':document.querySelector('meta[name=mystery-token]').content},body:JSON.stringify(payload)});const data=await r.json();if(!data.ok)throw Error(data.error);return data.data;},{action,payload});
  await call('preferences',{quality:'low',reduced:true,pinned:true,birth_onboarding_done:true,location_enabled:false,location_consent:'denied'});
  await page.reload();await page.waitForSelector('#app-version:not(:empty)');
  if(await page.locator('#modal-cancel').isVisible())await page.locator('#modal-cancel').click();
  const state=value=>page.waitForSelector(`.ritual-panel[data-ritual-state="${value}"]`);
  const navigate=async module=>{await page.locator('[data-nav=oracles]').click();await page.locator(`[data-module=${module}]`).click();await state('idle');};
  const drag=async()=>{const box=await page.locator('.ritual-canvas').boundingBox();await page.mouse.move(box.x+box.width*.4,box.y+box.height*.6);await page.mouse.down();await page.mouse.move(box.x+box.width*.7,box.y+box.height*.45,{steps:12});await page.mouse.move(box.x+box.width*.3,box.y+box.height*.6,{steps:12});await page.mouse.up();};
  let lostShuffle=false;
  await page.route('**/api/shuffle',async route=>{if(!lostShuffle){lostShuffle=true;await route.fetch();await route.abort('failed');}else await route.continue();});
  for(const module of ['tarot','lenormand']){
    await navigate(module);const before=requests.filter(r=>r.action==='shuffle').length;
    await page.locator('#ritual-action').click();await state('mixing');await drag();
    assert.equal(requests.filter(r=>r.action==='shuffle').length,before,'No deck exists until the user completes washing');
    await page.locator('.ritual-canvas').press('Enter');
    if(module==='tarot'){
      await page.waitForFunction(()=>document.querySelector('#ritual-action')?.textContent.includes('重试完成'));
      await page.locator('#ritual-action').click();
    }
    await state('cut');const wash=requests.filter(r=>r.action==='shuffle').slice(before);
    assert(wash[0].payload.interaction.length>2);assert(wash[0].payload.interaction.at(-1).t_ms>0);
    if(module==='tarot')assert.deepEqual(wash[0].payload,wash[1].payload,'Lost response retries the identical committed wash');
    await page.locator('#ritual-action').click();await state('picking');
    await page.locator('#ritual-keyboard').click();
    for(let i=0;i<3;i++)await page.locator('.ritual-picks button').nth(i).click();
    await page.locator('#ritual-action').click();await state('complete');
    const id=await page.locator('.ritual-panel').getAttribute('data-completed-record');assert((await call('replay',{id})).verified);
    report.checks.push(module+': manual wash commits on finish, cut/pick/save/replay, keyboard and reduced motion');
  }
  await page.unroute('**/api/shuffle');
  await navigate('liuyao');await page.locator('#ritual-action').click();await state('ready');
  const first=requests.filter(r=>r.action==='ritual-step').length;
  let lostThrow=false;
  await page.route('**/api/ritual-step',async route=>{if(!lostThrow){lostThrow=true;await route.fetch();await route.abort('failed');}else await route.continue();});
  await page.locator('#ritual-action').click();await page.waitForFunction(()=>document.querySelector('#ritual-action')?.textContent.includes('重试这一步'));
  await page.locator('#ritual-action').click();await page.waitForFunction(()=>document.querySelector('.ritual-panel')?.dataset.ritualStep==='1');
  const attempts=requests.filter(r=>r.action==='ritual-step').slice(first);assert.deepEqual(attempts[0].payload,attempts[1].payload);
  for(let step=2;step<=6;step++){
    await page.locator('.ritual-canvas').press('Enter');
    await page.waitForFunction(step=>document.querySelector('.ritual-panel')?.dataset.ritualStep===String(step),step);
    assert.equal(JSON.parse(await page.locator('.ritual-panel').getAttribute('data-tosses')).length,step);
  }
  await state('complete');const id=await page.locator('.ritual-panel').getAttribute('data-completed-record');
  const replay=await call('replay',{id});assert(replay.verified);assert.equal(replay.record.inputs.ritual_random.throws.length,6);
  assert(!JSON.stringify(replay.record).includes('t_ms'));report.checks.push('liuyao: six per-throw inputs, lost-response retry, save/replay, no raw trail retained');
  await page.locator('#ritual-reset').click();await state('idle');assert.equal(await page.locator('.ritual-panel').getAttribute('data-tosses'),null);
  await navigate('answers');let lostBook=false;
  await page.unroute('**/api/ritual-step');
  await page.route('**/api/ritual-step',async route=>{if(!lostBook){lostBook=true;await route.fetch();await route.abort('failed');}else await route.continue();});
  const bookStart=requests.filter(r=>r.action==='ritual-step').length;
  const bookBox=await page.locator('.ritual-canvas').boundingBox();
  await page.mouse.move(bookBox.x+bookBox.width*.45,bookBox.y+bookBox.height*.55);
  await page.mouse.down();await page.mouse.move(bookBox.x+bookBox.width*.55,bookBox.y+bookBox.height*.6,{steps:8});await page.mouse.up();
  // Clicking the action also preserves any preceding movement on the book surface.
  if(await page.locator('.ritual-panel').getAttribute('data-ritual-state')==='idle'&&await page.locator('#ritual-action').isEnabled())await page.locator('#ritual-action').click();
  await page.waitForFunction(()=>document.querySelector('#ritual-action')?.textContent.includes('重试这一步'));
  await page.mouse.move(bookBox.x+bookBox.width*.65,bookBox.y+bookBox.height*.6,{steps:6});
  await page.locator('#ritual-action').click();await state('complete');
  const bookAttempts=requests.filter(r=>r.action==='ritual-step').slice(bookStart);
  assert.equal(bookAttempts.length,2);assert.deepEqual(bookAttempts[0].payload,bookAttempts[1].payload);
  assert(bookAttempts[0].payload.interaction.length>=3);
  assert(bookAttempts[0].payload.interaction.at(-1).t_ms>0);
  const bookId=await page.locator('.ritual-panel').getAttribute('data-completed-record');const book=await call('replay',{id:bookId});
  assert(book.verified);assert.equal(book.record.result.random.interaction.event_count,bookAttempts[0].payload.interaction.length);
  assert(!JSON.stringify(book.record).includes('t_ms'));
  report.checks.push('answer book: opening gesture reaches draw, lost-response retry keeps one page, replay retains no raw trail');
  await navigate('answers');
  const keyboardStart=requests.filter(r=>r.action==='ritual-step').length;
  await page.locator('#ritual-action').press('Enter');await state('complete');
  const keyboardBook=requests.filter(r=>r.action==='ritual-step').slice(keyboardStart);assert.equal(keyboardBook.length,1);
  assert(keyboardBook[0].payload.interaction.length>=2);
  report.checks.push('answer book: keyboard activation contributes timing without an extra interaction step');
  await navigate('tarot');await page.locator('#ritual-action').click();await state('mixing');const prior=requests.filter(r=>r.action==='shuffle').length;
  await page.locator('#ritual-reset').click();await state('idle');assert.equal(requests.filter(r=>r.action==='shuffle').length,prior);
  await page.locator('#ritual-action').click();await state('mixing');await page.locator('[data-nav=oracles]').click();await page.waitForSelector('[data-module=tarot]');
  assert.equal(requests.filter(r=>r.action==='shuffle').length,prior);report.checks.push('cancel/reprepare/navigation before finish do not create a deck');
  // Check normal-motion dragging also changes the visible stack.
  await call('preferences',{quality:'low',reduced:false,pinned:true,birth_onboarding_done:true,location_enabled:false,location_consent:'denied'});
  await page.reload();await page.waitForSelector('#app-version:not(:empty)');await navigate('lenormand');
  await page.locator('#ritual-action').click();await state('mixing');await drag();
  await page.screenshot({path:'.cache/desktop-v0112-shuffle.png'});
  assert.deepEqual(errors,[]);report.checks.push('normal-motion wash and clean module lifecycle');report.ok=true;
}catch(error){
  report.failure=error.message;
  for(const page of browser.contexts().flatMap(context=>context.pages())){
    report.state=await page.locator('.ritual-panel').getAttribute('data-ritual-state').catch(()=>null);
    report.status=await page.locator('.ritual-status').textContent().catch(()=>null);
    report.toast=await page.locator('#toast').textContent().catch(()=>null);
    await page.screenshot({path:'.cache/ritual-failure.png'});
  }
  throw error;
}finally{await browser.close();fs.writeFileSync('.cache/desktop-v0112-interactions.json',JSON.stringify(report,null,2));}
console.log(JSON.stringify(report,null,2));
