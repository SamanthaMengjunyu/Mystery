// Browser regression against real local desktop and Android-preview backends.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const out=process.env.MYSTERY_UI_REPORT||'docs/validation/ui-ux-2026-10-26';
fs.mkdirSync(out,{recursive:true});
const desktop=JSON.parse(fs.readFileSync(process.argv[2]||'.cache/ui-ux-audit/desktop-ready.json','utf8')).url;
const mobile=process.env.MYSTERY_PREVIEW_URL||'http://127.0.0.1:18771/';
const report={checks:[],screens:[],errors:[],nativeDeviceTest:false};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try {
  for(const phone of process.env.MYSTERY_UI_DESKTOP_ONLY==='1'?[false]:[false,true]){
   const name=phone?'mobile':'desktop';
   const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:940},isMobile:phone,hasTouch:phone,colorScheme:'light'});
   page.setDefaultTimeout(15000);
   page.on('pageerror',error=>report.errors.push({name,message:error.message}));
   await page.addInitScript(()=>localStorage.setItem('mystery-preferences',JSON.stringify({birth_onboarding_done:true,location_consent:'denied',location_enabled:false,pinned:true,reduced:true,quality:'low',effects_default:'full-1'})));
   await page.goto(phone?mobile:desktop);
   await page.waitForFunction(()=>document.body.dataset.sceneReady&&document.querySelector('#music-toggle')&&!document.documentElement.classList.contains('mystery-booting'),null,{timeout:90000});
   const route=async value=>{
    if(phone&&value==='records'){await page.locator('[data-nav=home]').click();await page.locator('[data-home-route=records]').click();}
    else await page.locator(`[data-nav=${value}]`).click();
    await page.waitForFunction(()=>document.body.dataset.transitionState!=='running');
    await page.waitForFunction(value=>value==='home'?!document.querySelector('#home').classList.contains('hidden'):!document.querySelector('#workspace').classList.contains('hidden'),value);
   };
   const call=(action,payload={})=>page.evaluate(async({action,payload})=>{
    const r=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Mystery-Token':document.querySelector('meta[name=mystery-token]').content},body:JSON.stringify(payload)});const data=await r.json();if(!data.ok)throw Error(data.error);return data.data;
   },{action,payload});
   report[`${name}Version`]=(await call('catalog')).version;
   async function bounds(label){
    const value=await page.evaluate(()=>{const w=document.querySelector('#workspace'),r=w.getBoundingClientRect();return{body:document.documentElement.scrollWidth>innerWidth+1,workspace:w.scrollWidth>w.clientWidth+1,rect:{top:r.top,bottom:r.bottom,width:r.width,height:r.height},scroll:w.scrollTop}});
    assert(!value.body&&!value.workspace,`${name}/${label}: overflow ${JSON.stringify(value)}`);
   }
   async function shot(label){await page.waitForFunction(()=>document.body.dataset.transitionState!=='running');await page.locator('#toast').evaluate(el=>el.className='');const path=`${out}/${name}-${label}.png`;await page.screenshot({path,animations:'disabled'});report.screens.push(path);}
   for(const value of ['home','charts','oracles','birthdays','records','settings']){
    await route(value);await bounds(value);
    assert.equal(await page.locator(`[data-nav=${value}]`).getAttribute('aria-current'),'page');
   }
   report.checks.push(`${name}: six destinations, navigation semantics and viewport bounds`);
   for(const module of ['bazi','ziwei','astro','jyotish','solar','liuyao','meihua','tarot','lenormand','answers']){
    await route(['bazi','ziwei','astro','jyotish','solar'].includes(module)?'charts':'oracles');
    await page.locator(`[data-module=${module}]`).click();await bounds(module);
    const unnamed=await page.locator('#calculation-form').evaluate(form=>[...form.querySelectorAll('input:not([type=hidden]),select,textarea')].filter(e=>!e.labels?.length&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')).map(e=>e.name));
    assert.deepEqual(unnamed,[],`${name}/${module}: unlabeled fields`);
   }
   report.checks.push(`${name}: ten module forms have labels and fit the viewport`);
   const records=[];
   for(const module of ['bazi','ziwei','astro','jyotish'])records.push(await call('calculate',{module,datetime:'2000-08-16T04:00',birth_place:'北京',longitude:116.41,latitude:39.9,tz_name:'Asia/Shanghai',label:'自检 '+module}));
   for(const record of records){
    await route('records');await page.locator('[name=search-records]').fill(record.label);await page.locator(`[data-record="${record.id}"]`).click();
    await page.locator('#natal-core').waitFor();await bounds(`${record.module}-result`);
    assert.equal(await page.locator('.result-tabs').getAttribute('role'),'tablist');
    const first=page.locator('[data-tab=overview]');await first.focus();await first.press('End');
    assert.equal(await page.locator('[data-tab=raw]').getAttribute('aria-selected'),'true');
    await page.locator('[data-tab=raw]').press('Home');
    assert.equal(await first.getAttribute('aria-selected'),'true');
    await first.press('ArrowRight');assert.equal(await page.locator('[data-tab=ai]').getAttribute('aria-selected'),'true');
    await page.locator('[data-tab=ai]').press('ArrowLeft');assert.equal(await first.getAttribute('aria-selected'),'true');
    if(record.module==='bazi')await shot('bazi');
   }
   report.checks.push(`${name}: four real charts and result tabs support arrows/Home/End without triggering scene navigation`);
   // A local-service failure must remain visible beside the unchanged form.
   await page.evaluate(()=>{
    const native=window.fetch;
    window.fetch=(input,init)=>String(input)==='/api/calculate'?Promise.resolve(new Response(JSON.stringify({ok:false,error:'自检：本地计算暂时不可用'}),{headers:{'Content-Type':'application/json'}})):native(input,init);
    window.restoreUIFetch=()=>window.fetch=native;
    document.querySelector('#calculation-form').requestSubmit();
   });
   await page.waitForFunction(()=>document.querySelector('#calculation-error')?.textContent.includes('自检：'));
   assert.equal(await page.locator('[name=datetime]').inputValue(),'2000-08-16T04:00');
   assert.equal(await page.locator('#calculation-error').getAttribute('role'),'alert');
   await page.evaluate(()=>restoreUIFetch());report.checks.push(`${name}: calculation errors persist inline and inputs survive`);
   await route('records');await page.locator('[name=search-records]').fill('没有这条记录-UI-AUDIT');
   assert(await page.locator('#record-list').textContent().then(t=>t.includes('没有匹配的星迹')));
   assert(await page.locator('#record-count').textContent().then(t=>t.includes(phone?'当前显示 0 份':'找到 0 份')));
   await page.locator('[name=search-records]').fill('');
   await page.locator('[name=search-records]').fill(records[0].label);
   const trigger=page.locator(`[data-delete="${records[0].id}"]`);await trigger.click();
   assert(await page.locator('dialog.modal-backdrop').evaluate(el=>el.matches(':modal')));
   await page.evaluate(()=>document.querySelector('[data-nav=home]').focus());
   assert(await page.evaluate(()=>!!document.activeElement.closest('dialog')),'background focus escaped native modal');
   await page.keyboard.press('Home');assert.equal(await page.locator('[data-nav=records]').getAttribute('aria-current'),'page');
   await page.locator('#modal-confirm').evaluate(el=>el.disabled=true);
   await page.locator('#modal-cancel').focus();await page.keyboard.press('Shift+Tab');
   assert(await page.evaluate(()=>!document.activeElement.disabled));
   await page.keyboard.press('Escape');assert.equal(await page.locator('dialog[open]').count(),0);
   assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
   report.checks.push(`${name}: filtered empty copy/count, native modal background isolation, disabled controls and restored delete-button focus`);
   await route('birthdays');await page.locator('#add-birthday').click();
   await page.locator('#birth-editor [name=name]').fill('键盘与触摸自检');
   if(!phone){
    const select=page.locator('dialog .select-trigger').first();await select.click();
    assert.equal(await page.locator('#control-options').evaluate(el=>!!el.closest('dialog[open]')),true);
    await select.press('Escape');assert.equal(await page.locator('dialog[open]').count(),1);
   } else {
    await page.setViewportSize({width:390,height:480});
    const rect=await page.locator('#modal-confirm').boundingBox();assert(rect.y>=0&&rect.y+rect.height<=481);
    await shot('keyboard-dialog');await page.setViewportSize({width:390,height:844});
   }
   await page.locator('#modal-cancel').click();assert.equal(await page.locator('#add-birthday').evaluate(el=>el===document.activeElement),true);
   report.checks.push(`${name}: birthday dialog and ${phone?'reduced keyboard viewport':'custom picker within native modal'} work`);
   const sizes=phone?[[320,640],[375,812],[390,844],[430,932],[768,1024],[844,390]]:[[1000,700],[1440,940],[1920,1080]];
   for(const theme of phone?['light','dark']:['desktop']){
    if(phone)await page.evaluate(t=>mysteryAppearance.set(t),theme);
    if(phone){
     const ratios=await page.evaluate(()=>{
      const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number);
      const light=color=>rgb(color).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
      const ratio=(a,b)=>{const x=light(a),y=light(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
      const probe=document.createElement('span');probe.style.setProperty('transition','none','important');document.body.append(probe);
      const color=token=>{probe.style.color=`var(${token})`;return getComputedStyle(probe).color};
      const result={mutedOnSurface:ratio(color('--m-muted'),color('--m-surface')),mutedOnBackground:ratio(color('--m-muted'),color('--m-bg')),primaryButton:ratio(color('--m-on-accent'),color('--m-accent'))};
      const toast=document.querySelector('#toast');toast.style.setProperty('transition','none','important');toast.className='visible error';const style=getComputedStyle(toast);result.errorToast=ratio(style.color,style.backgroundColor);toast.className='';toast.style.removeProperty('transition');probe.remove();return result;
     });
     for(const [key,value] of Object.entries(ratios))assert(value>=4.5,`${theme}/${key}: ${value}`);
     (report.mobileContrast||={})[theme]=ratios;
    }
    for(const [width,height] of sizes){
     await page.setViewportSize({width,height});
     for(const value of ['home','charts','oracles','records','settings']){await route(value);await bounds(`${value}/${theme}/${width}`);}
     if(width===390||width===1000)await shot(`settings-${theme}-${width}`);
    }
   }
   await page.setViewportSize(phone?{width:390,height:844}:{width:1440,height:940});await route('charts');
   await page.locator('.skip-content').focus();await page.keyboard.press('Enter');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'workspace');
   await shot('charts-final');
   report.checks.push(`${name}: ${sizes.length} viewport sizes${phone?' in both themes':''}, keyboard skip link and final screenshots`);
   await page.close();
  }
  assert.deepEqual(report.errors,[]);
  report.ok=true;
 } finally {
  fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));
  await browser.close();
 }
 console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,screens:report.screens.length,errors:report.errors}));
})().catch(error=>{console.error(error);process.exitCode=1});
