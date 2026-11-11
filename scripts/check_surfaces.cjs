// Check surface hierarchy and scrolling using the real application routes.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const out='docs/validation/surfaces-2026-10-26';fs.mkdirSync(out,{recursive:true});
const ready=JSON.parse(fs.readFileSync(process.argv[2]||'.cache/surface-refinement/desktop-ready.json','utf8'));
const report={checks:[],screens:[],errors:[],nativeDeviceTest:false};
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
  for(const mobile of [false,true]){
   const name=mobile?'mobile':'desktop';
   const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:940},isMobile:mobile,hasTouch:mobile,colorScheme:'light'});
   page.setDefaultTimeout(20000);page.on('pageerror',e=>report.errors.push({name,error:e.message}));
   await page.addInitScript(()=>localStorage.setItem('mystery-preferences',JSON.stringify({birth_onboarding_done:true,location_consent:'denied',location_enabled:false,reduced:true,pinned:true,quality:'low',effects_default:'full-1'})));
   await page.goto(mobile?(process.env.MYSTERY_PREVIEW_URL||'http://127.0.0.1:18772/'):ready.url);
   await page.waitForFunction(()=>document.body.dataset.sceneReady&&document.querySelector('#music-toggle')&&!document.documentElement.classList.contains('mystery-booting'),null,{timeout:90000});
   const route=async value=>{if(mobile&&value==='records'){await page.locator('[data-nav=home]').click();await page.locator('[data-home-route=records]').click();}else await page.locator(`[data-nav=${value}]`).click();await page.waitForFunction(()=>document.body.dataset.transitionState!=='running');};
   const shot=async label=>{const path=`${out}/${name}-${label}.png`;await page.screenshot({path,animations:'disabled'});report.screens.push(path);};
   const inspect=async label=>{
    const result=await page.evaluate(()=>{
     const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
     const selectors=['.setting-block','.page-heading>.toolbar','.birth-picker','.fact','.data-item','.natal-selection','.insight','.natal-art','.appearance-preview','.modal'];
     return{overflow:document.documentElement.scrollWidth>innerWidth+1,frames:selectors.flatMap(sel=>[...document.querySelectorAll(sel)].filter(visible).filter(e=>{const s=getComputedStyle(e);return ['Top','Right','Bottom','Left'].some(side=>parseFloat(s[`border${side}Width`])>0)}).map(e=>({selector:sel,class:e.className}))),focus:getComputedStyle(document.querySelector('#workspace')).outlineStyle};
    });
    assert(!result.overflow,`${name}/${label}: horizontal overflow`);assert.deepEqual(result.frames,[],`${name}/${label}: decorative frames`);
   };
   for(const value of ['home','charts','oracles','birthdays','records','settings']){await route(value);await inspect(value);}
   for(const module of ['bazi','ziwei','astro','jyotish','solar','liuyao','meihua','tarot','lenormand','answers']){
    await route(['bazi','ziwei','astro','jyotish','solar'].includes(module)?'charts':'oracles');await page.locator(`[data-module=${module}]`).click();await inspect(module);
   }
   report.checks.push(`${name}: six destinations and ten forms have no nested decorative outlines or horizontal overflow`);
   for(const mode of mobile?['light','dark']:['silver']){
    if(mobile)await page.evaluate(mode=>mysteryAppearance.set(mode),mode);
    for(const size of mobile?[[320,640],[390,844],[768,1024],[844,390]]:[[1000,700],[1440,940]]){
     await page.setViewportSize({width:size[0],height:size[1]});await route('settings');await inspect('settings');
     const first=page.locator('#ai-settings [name=api_base]');await first.scrollIntoViewIfNeeded();await first.focus();
     assert.equal(await first.evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
     assert.equal(await first.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
     await page.locator('#workspace').evaluate(el=>el.scrollTop=0);await first.evaluate(el=>el.blur());
     if(size[0]===390||size[0]===1000)await shot(`settings-${mode}-top`);
     await page.locator('.app-about p:last-child').scrollIntoViewIfNeeded();
     const geometry=await page.locator('.app-about p:last-child').evaluate(el=>{const r=el.getBoundingClientRect(),w=document.querySelector('#workspace').getBoundingClientRect();return{top:r.top,bottom:r.bottom,viewportTop:w.top,viewportBottom:w.bottom}});
     assert(geometry.bottom<=geometry.viewportBottom+1,`${name}/${mode}/${size.join('x')}: last section clipped ${JSON.stringify(geometry)}`);
     if(size[0]===390||size[0]===1000)await shot(`settings-${mode}-bottom`);
    }
   }
   report.checks.push(`${name}: settings sections and filled controls fit narrow/landscape viewports, focus remains visible, final section is fully reachable`);
   await page.setViewportSize(mobile?{width:390,height:844}:{width:1440,height:940});await route('birthdays');await page.locator('#add-birthday').click();
   await page.locator('#birth-editor [name=name]').fill('界面留白检查');await inspect('birthday-editor');
   if(mobile)await page.setViewportSize({width:390,height:480});
   const action=await page.locator('#modal-confirm').boundingBox();assert(action.y>=0&&action.y+action.height<= (mobile?481:941));
   await shot('birthday-editor');await page.locator('#modal-cancel').click();
   report.checks.push(`${name}: borderless birthday dialog retains complete reachable actions`);
   await page.setViewportSize(mobile?{width:390,height:844}:{width:1440,height:940});await route('charts');await shot('charts');
   await page.close();
  }
  assert.deepEqual(report.errors,[]);report.ok=true;
 }finally{fs.writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}
 console.log(JSON.stringify({ok:report.ok,checks:report.checks.length,screens:report.screens.length,errors:report.errors}));
})().catch(e=>{console.error(e);process.exitCode=1});
