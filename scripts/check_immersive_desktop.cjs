// Desktop scene/disclosure regression, using the real backend and isolated data.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const ready=JSON.parse(fs.readFileSync(process.argv[2]||'.cache/immersive-ui/ready.json','utf8'));
const out=process.env.MYSTERY_IMMERSIVE_REPORT||'docs/validation/immersive-desktop-2026-11-09';
fs.mkdirSync(out,{recursive:true});
const report={checks:[],measurements:[],screens:[],errors:[],nativeWebViewTest:false};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:940}});page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('not focusable'))report.errors.push(m.text());});
  const preferences={birth_onboarding_done:true,location_consent:'denied',location_enabled:false,birthday_reminders_enabled:false,pinned:true,reduced:true,quality:'low',effects_default:'full-1'};
  await page.addInitScript(p=>localStorage.setItem('mystery-preferences',JSON.stringify(p)),preferences);
  await page.goto(ready.url);await page.waitForFunction(()=>document.body.dataset.sceneReady==='true');
  const call=(action,payload={})=>page.evaluate(async({action,payload})=>{
   const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Mystery-Token':document.querySelector('meta[name=mystery-token]').content},body:JSON.stringify(payload)});
   const result=await r.json();if(!result.ok)throw Error(result.error);return result.data;
  },{action,payload});
  const person=await call('save-birthday',{name:'沉浸验收生辰',datetime:'2000-08-16T04:00',birth_place:'北京',longitude:116.41,latitude:39.9,tz_name:'Asia/Shanghai',gender:'女'});
  await call('preferences',{...preferences,active_birth_id:person.id});
  const stamp=Date.now(),records=[];
  for(const module of ['bazi','astro','ziwei','jyotish'])records.push(await call('calculate',{module,datetime:'2000-08-16T04:00',birth_place:'北京',longitude:116.41,latitude:39.9,tz_name:'Asia/Shanghai',label:`沉浸验收 ${module} ${stamp}`}));
  for(let i=0;i<13;i++)await call('calculate',{module:'answers',question:'沉浸验收记录浏览',label:`沉浸浏览 ${stamp} ${i}`,seed:i});
  await page.reload();await page.waitForFunction(()=>document.body.dataset.sceneReady==='true');
  const settled=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const route=async name=>{if(await page.locator('#nav-recall').isVisible())await page.locator('#nav-recall').click();await page.locator(`[data-nav=${name}]`).click();await page.waitForFunction(()=>document.body.dataset.transitionState!=='running');await settled();};
  const shot=async name=>{await page.locator('#toast').evaluate(e=>e.className='');await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});report.screens.push(`${out}/${name}.png`);};
  const bounds=async label=>{
   await settled();
   const state=await page.evaluate(()=>{
    const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[inert]');
    const bounded=['#workspace','.page-shell','.input-panel','.result-panel','.natal-stage','.natal-reading','#result-body[data-disclosure=natal]'];
    const overflow=bounded.flatMap(s=>[...document.querySelectorAll(s)].filter(visible).filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map(e=>({selector:s,client:[e.clientWidth,e.clientHeight],scroll:[e.scrollWidth,e.scrollHeight]})));
    const outside=[...document.querySelectorAll('.app-header button,.app-footer button,#calculate,.record-pager button,.settings-rail button,.editor-steps button')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.left<-1||r.right>innerWidth+1||r.top<-1||r.bottom>innerHeight+1;}).map(e=>e.id||e.textContent);
    return{width:innerWidth,height:innerHeight,bodyOverflow:document.documentElement.scrollHeight>innerHeight+1||document.documentElement.scrollWidth>innerWidth+1,overflow,outside,workspaceScroll:document.querySelector('#workspace').scrollTop};
   });
   assert(!state.bodyOverflow,`${label}: document overflow`);assert.deepEqual(state.overflow,[],`${label}: scene surface scrolls`);assert.deepEqual(state.outside,[],`${label}: offscreen controls`);assert.equal(state.workspaceScroll,0,`${label}: scene scrolled`);report.measurements.push({label,...state});
  };
  const openRecord=async record=>{await route('records');await page.locator('[name=search-records]').fill(record.label);await page.locator(`[data-record="${record.id}"]`).click();await page.locator('#result-body[data-disclosure=natal]').waitFor();await settled();};
  const modules=['bazi','ziwei','astro','jyotish','solar','liuyao','meihua','tarot','lenormand','answers'];
  const sizes=process.env.MYSTERY_CHECK_SIZES?JSON.parse(process.env.MYSTERY_CHECK_SIZES):[[1000,700],[1440,940],[1920,1080],[800,640]];
  for(const [width,height] of sizes){
   await page.setViewportSize({width,height});
   for(const name of ['home','charts','oracles','birthdays','records','settings']){await route(name);await bounds(`${width}/${name}`);}
   await page.mouse.move(width-30,height-150);await page.mouse.wheel(0,500);assert.equal(await page.locator('#workspace').evaluate(e=>e.scrollTop),0);
   for(const module of modules){
    await route(['bazi','ziwei','astro','jyotish','solar'].includes(module)?'charts':'oracles');await page.locator(`[data-module=${module}]`).click();await bounds(`${width}/input-${module}`);
    const count=await page.locator('.input-steps [role=tab]').count();assert(count>=1&&count<=4);
    for(let i=0;i<count;i++){await page.locator('.input-steps [role=tab]').nth(i).click();assert.equal(await page.locator('.input-step:visible').count(),1);await bounds(`${width}/${module}/step-${i}`);}
    await page.locator('.input-steps [role=tab]').first().click();
    assert(await page.locator('.input-step-body').evaluate(e=>e.scrollHeight<=e.clientHeight+1),`${width}/${module}: initial input step requires scrolling`);
    if(module==='bazi'&&width===1000)await shot('input-steps-1000');
   }
   for(const record of records){
    await openRecord(record);await bounds(`${width}/chart-${record.module}`);
    if(record.module!=='ziwei'){
     const diagram=await page.locator('.natal-art').boundingBox(),core=await page.locator('#natal-core').boundingBox();
     assert(diagram.y>=core.y-1&&diagram.y+diagram.height<=core.y+core.height+1,'primary chart clipped');
    }else assert.equal(await page.locator('.natal-palace').count(),12);
    const views=await page.locator('.natal-guide [role=tab]').count();
    for(let i=0;i<views;i++){
     await page.locator('.natal-guide [role=tab]').nth(i).click();assert.equal(await page.locator('.natal-stage>[role=tabpanel]:visible').count(),1);await bounds(`${width}/${record.module}/view-${i}`);
    }
    await page.keyboard.press('Escape');assert.equal(await page.locator('.natal-experience').getAttribute('data-natal-view'),'natal-core');
    assert.equal(await page.locator('[data-nav=charts]').getAttribute('aria-current'),'page');
    await page.locator('.natal-expand-reading').click();await page.locator('dialog[open] .natal-expanded-reading').waitFor();await page.keyboard.press('Escape');
    assert(await page.locator('.natal-expand-reading').evaluate(e=>e===document.activeElement));
    if(record.module==='astro'&&(width===1000||width===1440))await shot(`astrology-${width}`);
   }
   await route('settings');
   for(let i=0;i<5;i++){await page.locator('.settings-rail [role=tab]').nth(i).click();assert.equal(await page.locator('.settings-stage>[role=tabpanel]:visible').count(),1);await bounds(`${width}/setting-${i}`);}
   await page.locator('.settings-rail [role=tab]').first().click();
   if(width===1000||width===1440)await shot(`settings-${width}`);
   report.checks.push(`${width}x${height}: bounded scene, six routes, ten stepped forms, four complete charts, every reading layer and all five settings categories`);
  }
  await page.setViewportSize({width:1000,height:700});
  await route('records');await page.locator('[name=search-records]').fill(`沉浸浏览 ${stamp}`);
  const seen=new Set();
  while(true){for(const id of await page.locator('[data-record]').evaluateAll(list=>list.map(e=>e.dataset.record)))seen.add(id);await bounds('records-pagination');if(await page.locator('[data-record-step="1"]').isDisabled())break;await page.locator('[data-record-step="1"]').click();}
  assert.equal(seen.size,13);await page.locator('[name=search-records]').fill('不会匹配的筛选');assert((await page.locator('#record-list').textContent()).includes('没有匹配的星迹'));
  await page.locator('[name=search-records]').fill('');assert((await page.locator('#record-pager').textContent()).includes('第 1 /'));
  await shot('records-1000');report.checks.push('All thirteen filtered records reachable through bounded pages; empty filter and page reset work');
  await openRecord(records[1]);
  for(let i=0;i<3;i++){await page.locator('[data-tab=raw]').click();await page.locator('[data-tab=overview]').click();await page.locator('[data-natal-jump=natal-positions]').click();assert.equal(await page.locator('.natal-stage>[role=tabpanel]:visible').count(),1);await page.keyboard.press('Escape');}
  await page.locator('[data-natal-select="planet:月亮"]').first().click();assert((await page.locator('[data-natal-detail] h4').textContent()).includes('月亮'));
  assert.equal(await page.locator('#result-panel').evaluate(e=>e.scrollTop),0);
  await page.locator('.natal-guide [role=tab]').first().focus();await page.keyboard.press('End');assert.equal(await page.locator('[data-natal-jump=natal-advanced]').getAttribute('aria-selected'),'true');await page.keyboard.press('Home');assert.equal(await page.locator('[data-natal-jump=natal-core]').getAttribute('aria-selected'),'true');
  await page.locator('[data-tab=overview]').focus();await page.keyboard.press('End');assert.equal(await page.locator('[data-tab=raw]').getAttribute('aria-selected'),'true');await page.keyboard.press('Home');assert.equal(await page.locator('[data-tab=overview]').getAttribute('aria-selected'),'true');
  report.checks.push('Live chart selection stays in place; nested tab keyboards, Escape goes up one level, and repeated tab remounts stay singular');
  await route('settings');await page.locator('.settings-rail [role=tab]').nth(1).click();
  const quality=page.locator('.settings-stage .setting-block:visible .select-trigger').first();await quality.press('Enter');await quality.press('Home');
  assert.equal(await quality.getAttribute('aria-activedescendant'),await page.locator('#control-options .control-option').first().getAttribute('id'));
  await quality.press('End');assert.equal(await quality.getAttribute('aria-activedescendant'),await page.locator('#control-options .control-option').last().getAttribute('id'));
  await quality.press('Escape');assert.equal(await page.locator('[data-nav=settings]').getAttribute('aria-current'),'page');
  report.checks.push('Home/End remain owned by custom selectors within disclosed settings panels');
  await route('birthdays');await page.keyboard.press('Escape');assert.equal(await page.locator('#atlas-drawer-toggle').getAttribute('aria-expanded'),'false');
  await page.locator('#atlas-filter-toggle').click();await page.keyboard.press('Escape');assert.equal(await page.locator('#atlas-filter-toggle').getAttribute('aria-expanded'),'false');assert.equal(await page.locator('[data-nav=birthdays]').getAttribute('aria-current'),'page');
  await page.locator('#add-birthday').click();
  assert(await page.locator('dialog').evaluate(e=>e.matches(':modal')));
  await page.locator('#modal-confirm').click();assert.equal(await page.evaluate(()=>document.activeElement.name),'name');
  const savedName=`分步生辰 ${stamp}`;await page.locator('[name=name]').fill(savedName);await page.locator('#modal-confirm').click();assert.equal(await page.evaluate(()=>document.activeElement.name),'datetime');
  await page.locator('#birth-editor [name=datetime]').fill('2001-08-16T04:00');await page.locator('#modal-confirm').click();assert.equal(await page.locator('.desktop-birth-editor').getAttribute('data-editor-step'),'1');
  await page.locator('#birth-editor [name=birth_place]').fill('北京');await page.locator('#birth-editor [data-place-field=birth] .place-results button').first().click();
  await page.locator('#birth-step-tab-2').click();await page.locator('#birth-advanced summary').click();await page.locator('#birth-editor [name=notes]').fill('三个步骤之间数据保留');
  await bounds('birthday-stepped-editor');await shot('birthday-editor-1000');await page.locator('#modal-confirm').click();await page.waitForFunction(()=>!document.querySelector('dialog[open]'));
  const saved=(await call('birthdays')).find(p=>p.name===savedName);assert.equal(saved.notes,'三个步骤之间数据保留');assert.equal(saved.birth_place.includes('北京'),true);await call('delete-birthday',{id:saved.id});
  report.checks.push('Native birthday modal: sequential invalid fields reveal first required step, offline place choice, hidden-step values, notes and real persistence');
  await route('charts');await page.locator('[data-module=bazi]').click();
  await page.evaluate(()=>{document.querySelector('[name=datetime]').value='';document.querySelector('[name=birth_place]').value='';document.querySelector('#calculation-form').requestSubmit();});
  assert.equal(await page.locator('.input-panel').getAttribute('data-input-step'),'1');
  assert.equal(await page.evaluate(()=>document.activeElement.name),'datetime');
  report.checks.push('Calculation validation reveals the first invalid input step without hidden-field focus errors');
  await route('oracles');await page.locator('[data-module=tarot]').click();await page.locator('#ritual-action').click();await page.waitForFunction(()=>document.body.classList.contains('ritual-immersive'));
  assert.equal(await page.locator('.ritual-journey [aria-current=step]').textContent(),'1洗牌');
  await page.locator('.ritual-canvas').press('Enter');await page.waitForFunction(()=>document.querySelector('.ritual-panel').dataset.ritualState==='cut');
  assert.equal(await page.locator('.ritual-journey [aria-current=step]').textContent(),'2切牌');
  await page.locator('#ritual-action').click();await page.waitForFunction(()=>document.querySelector('.ritual-panel').dataset.ritualState==='picking');assert.equal(await page.locator('.ritual-journey [aria-current=step]').textContent(),'3选牌');await shot('tarot-progress-1000');
  await page.locator('#ritual-reset').click();report.checks.push('Real wash/cut/pick transitions drive the progressive ritual indicator');
  await call('preferences',{...preferences,active_birth_id:person.id,reduced:false});await page.reload();await page.waitForFunction(()=>document.body.dataset.sceneReady==='true');await page.emulateMedia({reducedMotion:'no-preference'});
  const nav=page.locator('[data-nav=charts]');await nav.hover();await page.mouse.down();await page.waitForTimeout(90);
  let scale=await nav.evaluate(e=>parseFloat(e.style.scale||'1'));assert(scale<.998&&scale>.96,`spring press ${scale}`);
  await page.mouse.up();await page.waitForTimeout(450);assert.equal(await nav.evaluate(e=>e.style.scale),'');
  await page.waitForFunction(()=>document.body.dataset.transitionState!=='running');
  await nav.focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#transition-surface').evaluate(e=>e.classList.contains('active')),false);assert.equal(await nav.evaluate(e=>e.style.scale),'');
  await page.emulateMedia({reducedMotion:'reduce'});await nav.hover();await page.mouse.down();await page.waitForTimeout(70);assert.equal(await nav.evaluate(e=>e.style.scale),'');await page.mouse.up();
  report.checks.push('Physical press/release spring settles cleanly; keyboard routes and system reduced motion bypass movement');
  await call('preferences',{...preferences,active_birth_id:person.id});
  assert.deepEqual(report.errors,[]);report.ok=true;
 }finally{fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}
 console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,measurements:report.measurements.length,screens:report.screens.length,errors:report.errors}));
})().catch(error=>{console.error(error);process.exitCode=1});
