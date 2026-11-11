// Real desktop HTTP + deterministic local OpenAI-compatible provider.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const ready=JSON.parse(fs.readFileSync(process.argv[2]||'.cache/api-audit/ready.json'));
const provider=JSON.parse(fs.readFileSync(process.argv[3]||'.cache/api-audit/provider.json'));
const out=process.env.MYSTERY_AI_EXPORT_REPORT||'docs/validation/api-prompts-2026-11-09';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 const report={modules:[],checks:[],errors:[]};
 try{
  const context=await browser.newContext({viewport:{width:1000,height:700},permissions:['clipboard-read','clipboard-write'],acceptDownloads:true});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>report.errors.push(e.message));
  const prefs={birth_onboarding_done:true,location_consent:'denied',location_enabled:false,birthday_reminders_enabled:false,pinned:true,reduced:true,quality:'low',effects_default:'full-1'};
  await page.addInitScript(p=>localStorage.setItem('mystery-preferences',JSON.stringify(p)),prefs);
  await page.goto(ready.url);await page.waitForFunction(()=>document.body.dataset.sceneReady==='true');
  const call=(action,payload={})=>page.evaluate(async({action,payload})=>{
   const response=await fetch('/api/'+action,{method:'POST',headers:{'Content-Type':'application/json','X-Mystery-Token':document.querySelector('meta[name=mystery-token]').content},body:JSON.stringify(payload)});
   const result=await response.json();if(!result.ok)throw Error(result.error);return result.data;
  },{action,payload});
  await call('preferences',prefs);
  const route=async name=>{if(await page.locator('#nav-recall').isVisible())await page.locator('#nav-recall').click();await page.locator(`[data-nav=${name}]`).click();await page.waitForFunction(()=>document.body.dataset.transitionState!=='running');};
  const copy=async expected=>{await page.locator('#copy-prompt').click();await page.getByText('已复制，可粘贴到其他 AI 中询问。',{exact:true}).waitFor();assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r\n/g,'\n'),expected);};
  for(const module of ['bazi','astro','ziwei','jyotish','liuyao','meihua','tarot','lenormand']){
   let p={module,datetime:'2000-08-16T04:00',first:34,second:43,question:'如何安排学习？',label:`导出验收 ${module}`};
   if(['tarot','lenormand'].includes(module))p={...p,...await call('shuffle',p)};
   const reference=await call('calculate',p);
   const record=await call('import',{record:{...reference,label:`导出验收 ${module}`,interpretation:'已有示例解读',history:[{role:'user',content:'历史问题'},{role:'assistant',content:'历史回答'}]}});
   await route('records');await page.locator('[name=search-records]').fill(record.label);await page.locator(`[data-record="${record.id}"]`).click();
   const initial=await call('prompt',{id:record.id});
   await page.locator('#export-record-prompt').click();await page.locator('#prompt-preview').waitFor();
   assert.equal(await page.locator('#prompt-preview').inputValue(),initial.text);
   await copy(initial.text);
   if(module==='bazi'){
    const downloaded=page.waitForEvent('download');await page.locator('#save-prompt').click();const file=await downloaded;
    assert.equal(fs.readFileSync(await file.path(),'utf8'),initial.text);
    report.checks.push('TXT file matches copied complete prompt');
    await page.screenshot({path:`${out}/prompt-preview.png`});
   }
   await page.locator('#modal-cancel').click();await page.locator('[data-tab=ai]').click();
   await page.locator('#export-prompt').click();await page.locator('#prompt-preview').waitFor();assert.equal(await page.locator('#prompt-preview').inputValue(),initial.text);await page.locator('#modal-cancel').click();
   await page.locator('[name=followup]').fill('请结合对照记录回答新的问题');
   await page.locator('#followup-form details').evaluate(e=>e.open=true);
   await page.locator(`#ai-refs input[value="${reference.id}"]`).check();
   await page.locator('#export-followup-prompt').click();await page.locator('#prompt-preview').waitFor();
   const expected=await call('prompt',{id:record.id,question:'请结合对照记录回答新的问题',refs:[reference.id]});
   await copy(expected.text);
   for(const text of ['已有示例解读','历史问题','历史回答','对照记录1','请结合对照记录回答新的问题'])assert(expected.text.includes(text));
   assert(!expected.text.includes('secret-test-key'));
   await page.locator('#modal-cancel').click();assert.equal(await page.locator('[name=followup]').inputValue(),'请结合对照记录回答新的问题');
   report.modules.push({module,initial:true,followup:true,clipboard:true,refs:true,history:true});
  }
  // Clipboard permission failure still exposes a fully selected prompt for manual copy.
  await page.locator('#export-prompt').click();await page.locator('#prompt-preview').waitFor();
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('denied')};document.execCommand=()=>false;});
  await page.locator('#copy-prompt').click();await page.getByText('已选中完整提示词，请按 Ctrl+C 或长按复制。',{exact:true}).waitFor();
  assert(await page.locator('#prompt-preview').evaluate(e=>e.selectionStart===0&&e.selectionEnd===e.value.length));
  for(const [width,height] of [[800,640],[1000,700],[1440,940]]){
   await page.setViewportSize({width,height});
   assert(await page.locator('.modal').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight+1&&e.scrollHeight<=e.clientHeight+1;}));
  }
  report.checks.push('permission denial selects all text; modal fits 800/1000/1440 widths');
  await page.locator('#modal-cancel').click();await route('settings');
  await page.locator('[name=api_base]').fill(provider.url);await page.locator('[name=api_key]').fill('secret-test-key');await page.locator('[name=model]').fill('full');
  await page.locator('#test-ai').click();await page.locator('#settings-feedback').filter({hasText:'文本对话可用；流式响应可用'}).waitFor();
  await page.locator('#fetch-models').click();await page.locator('#settings-feedback').filter({hasText:'已读取 2 个模型'}).waitFor();
  await page.locator('[name=model]').fill('denied');await page.locator('#test-ai').click();await page.locator('#settings-feedback').filter({hasText:'HTTP 401'}).waitFor();
  assert(!(await page.locator('#settings-feedback').textContent()).includes('secret-test-key'));
  assert(!JSON.stringify(await call('preferences')).includes('secret-test-key'));
  report.checks.push('settings model list, real chat/stream probe, failure feedback, key not persisted');
  assert.deepEqual(report.errors,[]);
  report.ok=true;
 }finally{await browser.close();fs.writeFileSync(`${out}/ui-report.json`,JSON.stringify(report,null,2));}
 console.log(JSON.stringify(report));
})().catch(error=>{console.error(error);process.exitCode=1});
