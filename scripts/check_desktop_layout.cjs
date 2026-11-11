// Real desktop backend, isolated data directory. No mutations to the user's library.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const out=process.env.MYSTERY_LAYOUT_REPORT||'docs/validation/desktop-layout-2026-11-09';
const ready=JSON.parse(fs.readFileSync(process.argv[2]||'.cache/desktop-spacing/ready.json','utf8'));
fs.mkdirSync(out,{recursive:true});
const report={checks:[],screens:[],measurements:[],errors:[],nativeWebViewTest:false};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:940}});
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('mystery-preferences',JSON.stringify({birth_onboarding_done:true,location_consent:'denied',location_enabled:false,pinned:true,reduced:true,quality:'low',effects_default:'full-1'})));
  await page.goto(ready.url);
  await page.waitForFunction(()=>document.body.dataset.sceneReady==='true'&&document.querySelector('#music-toggle'));
  const call=(action,payload={})=>page.evaluate(async({action,payload})=>{
   const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Mystery-Token':document.querySelector('meta[name=mystery-token]').content},body:JSON.stringify(payload)});
   const result=await response.json();if(!result.ok)throw Error(result.error);return result.data;
  },{action,payload});
  // Saved backend preferences take precedence over local storage.
  await call('preferences',{birth_onboarding_done:true,location_consent:'denied',location_enabled:false,pinned:true,reduced:true,quality:'low',effects_default:'full-1'});
  await page.reload();await page.waitForFunction(()=>document.body.dataset.sceneReady==='true');
  const route=async name=>{
   if(await page.locator('#nav-recall').isVisible())await page.locator('#nav-recall').click();
   await page.locator(`[data-nav=${name}]`).click();
   await page.waitForFunction(()=>document.body.dataset.transitionState!=='running');
  };
  const shot=async name=>{const path=`${out}/${name}.png`;await page.locator('#toast').evaluate(el=>el.className='');await page.screenshot({path,animations:'disabled'});report.screens.push(path);};
  const inspect=async label=>{
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   const result=await page.evaluate(()=>{
    const rect=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
    const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.closest('[inert]');
    const selector='.page-shell,.input-panel,.result-panel,.modal,.atlas-drawer,.atlas-filter-panel,.music-panel';
    const overflow=[...document.querySelectorAll(selector)].filter(visible).filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className);
    const outside=[...document.querySelectorAll('.app-header button,.app-footer button,.atlas-toolbar button,body.ritual-immersive .ritual-footer button,body.ritual-immersive .ritual-camera-tools button')].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1}).map(e=>e.id||e.textContent);
    const overlaps=(a,b)=>a&&b&&Math.min(a.right,b.right)>Math.max(a.x,b.x)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.y,b.y)+1;
    return{width:innerWidth,height:innerHeight,bodyOverflow:document.documentElement.scrollWidth>innerWidth+1,overflow,outside,header:rect('.app-header'),workspace:rect('#workspace'),workspaceScroll:document.querySelector('#workspace').scrollTop,footer:rect('.app-footer'),dockReturnOverlap:overlaps(rect('.music-dock'),visible(document.querySelector('#return-nebula'))?rect('#return-nebula'):null),contentTop:parseFloat(getComputedStyle(document.body).getPropertyValue('--desktop-workspace-top'))||parseFloat(getComputedStyle(document.querySelector('#workspace')).top)};
   });
   assert(!result.bodyOverflow,`${label}: body overflow`);
   assert.deepEqual(result.overflow,[],`${label}: overflowing surfaces`);
   assert.deepEqual(result.outside,[],`${label}: offscreen controls`);
   assert(!result.dockReturnOverlap,`${label}: player overlaps return action`);
   report.measurements.push({label,...result});return result;
  };
  const destinations=['home','charts','oracles','birthdays','records','settings'];
  const modules=['bazi','ziwei','astro','jyotish','solar','liuyao','meihua','tarot','lenormand','answers'];
  for(const [width,height] of [[1000,700],[1280,800],[1440,940],[1920,1080],[800,640]]){
   await page.setViewportSize({width,height});
   for(const name of destinations){
    await route(name);const m=await inspect(`${width}/${name}`);
    if(['charts','oracles','records','settings'].includes(name)){
     assert.equal(m.workspaceScroll,0,`${width}/${name}: fresh page starts at top`);
     assert(Math.abs(m.workspace.y-m.header.bottom-24)<=1,`${width}/${name}: header clearance`);
     assert(Math.abs(m.footer.y-m.workspace.bottom-24)<=1,`${width}/${name}: footer clearance`);
     assert(m.workspace.x>=m.header.x,`${width}/${name}: minimum outer gutter`);
     assert.equal(m.workspace.x,width-m.workspace.right,`${width}/${name}: centered reading surface`);
    }
   }
   for(const module of modules){await route(['bazi','ziwei','astro','jyotish','solar'].includes(module)?'charts':'oracles');await page.locator(`[data-module=${module}]`).click();await inspect(`${width}/form-${module}`);}
   await route('oracles');await page.locator('[data-module=tarot]').click();await page.locator('#ritual-action').click();
   await page.waitForFunction(()=>document.body.classList.contains('ritual-immersive'));
   await inspect(`${width}/immersive-tarot`);
   const clearance=await page.locator('.ritual-footer').evaluate(el=>document.querySelector('.app-footer').getBoundingClientRect().top-el.getBoundingClientRect().bottom);
   if(width===1000||width===1440)await shot(`tarot-immersive-${width}`);
   assert(clearance>=23,`${width}: ritual actions overlap player (clearance ${clearance})`);
   await page.locator('#ritual-reset').click();
   await route('settings');
   await page.locator('.app-about p:last-child').scrollIntoViewIfNeeded();
   const end=await page.locator('.app-about p:last-child').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,container:document.querySelector('#workspace').getBoundingClientRect().bottom}));
   assert(end.bottom<=end.container-20,`${width}: settings end padding`);
   if(width===1000||width===1440){await shot(`settings-bottom-${width}`);await page.locator('#workspace').evaluate(el=>el.scrollTop=0);await shot(`settings-${width}`);}
   report.checks.push(`${width}x${height}: six destinations, ten forms, aligned chrome, reachable settings and no horizontal clipping`);
  }
  await page.setViewportSize({width:1000,height:700});
  const records=[];
  for(const module of ['bazi','ziwei','astro','jyotish'])records.push(await call('calculate',{module,datetime:'2000-08-16T04:00',birth_place:'北京',longitude:116.41,latitude:39.9,tz_name:'Asia/Shanghai',label:'布局自检 '+module}));
  for(const record of records){
   await route('records');await page.locator(`[data-record="${record.id}"]`).click();
   await page.locator('#natal-core').waitFor();await inspect(`${record.module}/result`);
   await page.locator('[data-tab=overview]').focus();await page.keyboard.press('End');
   assert.equal(await page.locator('[data-tab=raw]').getAttribute('aria-selected'),'true');
   await page.keyboard.press('Home');await inspect(`${record.module}/overview`);
   if(record.module==='astro')await shot('astrology-1000');
   await page.locator('#natal-immersive-toggle').click();
   await inspect(`${record.module}/immersive-toggle`);
  }
  report.checks.push('Four calculated charts, overview/raw keyboard tabs and immersive layout');
  await route('birthdays');await page.locator('#add-birthday').click();
  assert(await page.locator('dialog.modal-backdrop').evaluate(el=>el.matches(':modal')));
  await page.locator('#birth-editor [name=name]').fill('布局自检');await inspect('birthday-dialog');
  let action=await page.locator('#modal-confirm').boundingBox();assert(action.y>=24&&action.y+action.height<=676);
  await shot('birthday-dialog-1000');await page.keyboard.press('Alt+n');assert.equal(await page.locator('#nav-recall').isVisible(),false);
  await page.locator('#modal-cancel').click();assert(await page.locator('#add-birthday').evaluate(el=>el===document.activeElement));
  await page.locator('#atlas-filter-toggle').click();await inspect('atlas-filter');await page.locator('#atlas-filter-toggle').click();
  await page.locator('#atlas-drawer-toggle').click();await inspect('atlas-drawer');await shot('birthday-atlas-1000');
  report.checks.push('Birthday modal action clearance, modal shortcut isolation, focus restoration and map panels');
  await route('charts');const expandedTop=await page.locator('#workspace').evaluate(el=>el.getBoundingClientRect().top);
  await page.locator('#nav-collapse').click();
  assert.equal(await page.locator('#workspace').evaluate(el=>el.scrollTop),0,'collapsing navigation preserves the top of a fresh page');
  assert.equal(await page.locator('#app-navigation').getAttribute('aria-hidden'),'true');
  assert(await page.locator('#app-navigation').evaluate(el=>el.inert));
  assert.equal(await page.locator('#nav-recall').getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('#nav-recall').evaluate(el=>el===document.activeElement),true);
  assert((await page.locator('#workspace').boundingBox()).y<expandedTop);
  await shot('navigation-collapsed-1000');
  await page.locator('#nav-recall').press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-nav=charts]')===document.activeElement);
  await page.keyboard.press('Alt+n');await page.keyboard.press('Alt+n');
  assert.equal(await page.locator('#nav-collapse').getAttribute('aria-expanded'),'true');
  await page.locator('#nav-collapse').click();await page.mouse.move(500,8);
  assert.equal(await page.locator('#nav-recall').isVisible(),false);
  await page.locator('#nav-collapse').click();await page.locator('#nav-recall').click();
  assert.equal(await page.locator('[data-nav=charts]').evaluate(el=>el===document.activeElement),true);
  report.checks.push('Explicit collapse, inert hidden controls, restored focus, reclaimed space, Enter/click, Alt+N and top-edge pointer recall');
  await route('settings');await page.locator('[name=pinned]').uncheck();
  await page.mouse.move(750,500);await page.locator('#nav [data-nav=settings]').focus();
  await page.waitForTimeout(3700);assert.equal(await page.locator('#nav-recall').isVisible(),false);
  await page.locator('#workspace').evaluate(el=>{el.tabIndex=-1;el.focus();});
  await page.waitForTimeout(3700);assert.equal(await page.locator('#nav-recall').isVisible(),true);
  await page.locator('#nav-recall').click();await page.mouse.move(500,60);await page.locator('#workspace').evaluate(el=>el.focus());
  await page.waitForTimeout(3700);assert.equal(await page.locator('#nav-recall').isVisible(),false);
  await page.mouse.move(750,500);await page.waitForTimeout(3700);assert.equal(await page.locator('#nav-recall').isVisible(),true);
  await page.locator('#nav-recall').click();await page.locator('[name=pinned]').check();
  await page.mouse.move(750,500);await page.locator('#workspace').evaluate(el=>el.focus());
  await page.waitForTimeout(3700);assert.equal(await page.locator('#nav-recall').isVisible(),false);
  report.checks.push('Automatic collapse after idle, pointer/focus protection and immediate settings pin synchronization');
  await page.locator('#music-toggle').click();await inspect('music-panel');await shot('music-panel-1000');await page.locator('#music-close').click();
  await page.locator('#focus-open').click();
  assert.equal(await page.locator('#nav-recall').isVisible(),false);await page.keyboard.press('Alt+n');
  assert(await page.locator('#app-navigation').evaluate(el=>el.inert));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#app-navigation').evaluate(el=>el.inert),false);
  report.checks.push('Scrollable music panel and navigation isolation during focus mode');
  assert.deepEqual(report.errors,[]);report.ok=true;
 }finally{fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}
 console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,measurements:report.measurements.length,screens:report.screens.length,errors:report.errors}));
})().catch(error=>{console.error(error);process.exitCode=1});
