// Desktop presentation: keep the scene still while revealing one task at a time.
// Existing inputs, chart elements and their event handlers are moved, never copied.
export function createDesktopExperience({getPrefs,openModal}) {
  document.body.classList.add('desktop-experience');
  let keyboard=false;
  document.addEventListener('keydown',()=>{keyboard=true;},true);
  document.addEventListener('pointerdown',()=>{keyboard=false;},true);
  const reduce=()=>keyboard||getPrefs().reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motions=new WeakMap();
  const resultCleanups=new WeakMap();
  const inputStates=new Map();
  let currentNatal=null,ritualObserver=null;
  document.addEventListener('keydown',event=>{
    if(document.querySelector('dialog[open],#control-options:not([hidden]),.music-panel:not([hidden])')||document.body.classList.contains('focus-mode'))return;
    if(event.key==='Escape'){
      const filter=document.querySelector('.atlas-filter-panel:not([hidden])');
      const mapClose=document.querySelector('.birthday-atlas.drawer-open #atlas-close');
      const ritualClose=document.body.classList.contains('ritual-drawer-open')&&document.querySelector('.ritual-close-sidebar');
      const control=filter?document.querySelector('#atlas-filter-toggle'):mapClose||ritualClose;
      if(control){event.preventDefault();event.stopImmediatePropagation();control.click();if(filter)control.focus({preventScroll:true});return;}
      if(document.body.classList.contains('natal-drawer-open'))return;
    }
    if(event.key==='Escape'&&currentNatal?.root.isConnected&&currentNatal.experience.dataset.natalView!=='natal-core'){
      event.preventDefault();event.stopImmediatePropagation();currentNatal.activate('natal-core');currentNatal.first.focus({preventScroll:true});return;
    }
  },true);
  function reveal(element,axis='y') {
    motions.get(element)?.cancel();
    if(reduce()||!element?.isConnected)return;
    const animation=element.animate([
      {opacity:0,transform:element.classList.contains('modal')?'translateY(8px) scale(.975)':axis==='x'?'translateX(14px)':'translateY(10px)'},
      {opacity:1,transform:'translate(0)'}
    ],{duration:220,easing:'cubic-bezier(.23,1,.32,1)'});
    motions.set(element,animation);
    animation.finished.catch(()=>{});
  }
  // An interruptible physical spring for direct manipulation. Retargeting keeps
  // velocity; a release never restarts a canned bounce from its first frame.
  const springs=new Map();let frame=0;
  function spring(element,target) {
    let state=springs.get(element);
    if(!state){state={value:1,velocity:0,target:1,time:performance.now()};springs.set(element,state);}
    state.target=target;
    if(!frame)frame=requestAnimationFrame(tick);
  }
  function tick(now){
    frame=0;let moving=false;
    for(const [element,state] of springs){
      if(!element.isConnected||reduce()){
        element.style.removeProperty('scale');springs.delete(element);continue;
      }
      const dt=Math.min((now-state.time)/1000,1/30);state.time=now;
      state.velocity+=((state.target-state.value)*560-state.velocity*32)*dt;
      state.value+=state.velocity*dt;
      element.style.scale=String(state.value);
      if(Math.abs(state.velocity)<.004&&Math.abs(state.value-state.target)<.0004){
        if(state.target===1){element.style.removeProperty('scale');springs.delete(element);}
        else element.style.scale=String(state.target);
      }else moving=true;
    }
    if(moving)frame=requestAnimationFrame(tick);
  }
  let pressed=null;
  document.addEventListener('pointerdown',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled||event.button!==0||reduce()||!matchMedia('(pointer:fine)').matches)return;
    if(button.closest('#scene-labels,.world-labels,.natal-art')||button.classList.contains('nav-recall'))return;
    pressed=button;spring(button,.975);
  },true);
  function release(){if(pressed){spring(pressed,1);pressed=null;}}
  document.addEventListener('pointerup',release,true);
  document.addEventListener('pointercancel',release,true);
  addEventListener('blur',release);

  function tabs(buttons,activate,{vertical=false}={}) {
    for(const [i,button] of buttons.entries())button.addEventListener('keydown',event=>{
      let next;
      if(event.key===(vertical?'ArrowDown':'ArrowRight'))next=(i+1)%buttons.length;
      else if(event.key===(vertical?'ArrowUp':'ArrowLeft'))next=(i-1+buttons.length)%buttons.length;
      else if(event.key==='Home')next=0;
      else if(event.key==='End')next=buttons.length-1;
      else return;
      event.preventDefault();event.stopPropagation();activate(next);buttons[next].focus({preventScroll:true});
    });
  }
  function revealInvalid(form,panels,activate){
    let first=null;
    form.addEventListener('invalid',event=>{
      // Native validation reports all invalid fields synchronously. Reveal only
      // the first one, otherwise a later hidden step steals its focus target.
      if(first&&first!==event.target){event.preventDefault();return;}
      first=event.target;queueMicrotask(()=>{first=null;});
      const index=panels.findIndex(p=>p.contains(event.target));if(index>=0)activate(index);
      for(let d=event.target.closest('details');d;d=d.parentElement.closest('details'))d.open=true;
    },true);
  }
  function settings(shell) {
    const grid=shell.querySelector('.settings-grid');if(!grid)return;
    const blocks=[...grid.querySelectorAll('.setting-block')];
    const rail=document.createElement('nav');rail.className='settings-rail';rail.setAttribute('role','tablist');rail.setAttribute('aria-label','设置分类');rail.setAttribute('aria-orientation','vertical');
    const stage=document.createElement('div');stage.className='settings-stage';
    const labels=['AI 解读','空间与动效','本机数据','定位与提醒','关于 Mystery'];
    const buttons=blocks.map((block,i)=>{
      const button=document.createElement('button');button.type='button';button.id=`setting-tab-${i}`;button.setAttribute('role','tab');button.setAttribute('aria-controls',`setting-panel-${i}`);button.innerHTML=`<span aria-hidden="true">0${i+1}</span>${labels[i]}`;
      block.id=`setting-panel-${i}`;block.setAttribute('role','tabpanel');block.setAttribute('aria-labelledby',button.id);block.tabIndex=0;
      rail.append(button);stage.append(block);return button;
    });
    const form=stage.querySelector('#ai-settings'),fields=form?.querySelector('.fields');
    if(fields){
      const advanced=document.createElement('details');advanced.className='settings-advanced';
      advanced.innerHTML='<summary>备用模型与失败回退</summary><div class="fields"></div>';
      for(const name of ['lite_model','fallback']){
        const input=fields.querySelector(`[name=${name}]`);if(input)advanced.lastElementChild.append(input.closest('label'));
      }
      fields.after(advanced);
      const explanation=blocks[0].querySelector(':scope>p');
      if(explanation){
        const short=document.createElement('p');short.className='subtle';short.textContent='主动生成时才发送当前结果，API Key 仅保留在本次运行中。';
        explanation.replaceWith(short);advanced.append(explanation);
      }
    }
    grid.replaceChildren(rail,stage);grid.classList.add('settings-disclosure');
    const activate=i=>{
      blocks.forEach((block,n)=>{block.hidden=n!==i;});
      buttons.forEach((button,n)=>{button.setAttribute('aria-selected',String(n===i));button.tabIndex=n===i?0:-1;});
      grid.dataset.setting=String(i);blocks[i].scrollTop=0;reveal(blocks[i],'x');
    };
    buttons.forEach((button,i)=>button.onclick=()=>activate(i));tabs(buttons,activate,{vertical:true});activate(0);
  }
  function page(shell,title){
    shell.dataset.desktopPage=title==='设置'?'settings':title==='星迹'?'records':'modules';
    if(title==='设置')settings(shell);
    reveal(shell);
  }
  function natal(root){
    const experience=root.querySelector('.natal-experience');if(!experience)return;
    root.dataset.disclosure='natal';
    const guide=experience.querySelector('.natal-guide'),core=experience.querySelector('#natal-core'),detail=experience.querySelector('[data-natal-detail]');
    const stage=document.createElement('div');stage.className='natal-stage';
    const context=document.createElement('aside');context.className='natal-context';context.setAttribute('aria-label','当前选中解读');
    const reading=core.querySelector('.natal-reading');
    const well=document.createElement('div');well.className='natal-reading-well';
    const expand=document.createElement('button');expand.type='button';expand.className='natal-expand-reading';expand.textContent='展开当前解读 ↗';expand.setAttribute('aria-haspopup','dialog');
    expand.onclick=()=>openModal('当前选中解读',`<div class="natal-expanded-reading">${detail.innerHTML}</div>`);
    well.append(detail,expand);
    const contextNotes=document.createElement('section');contextNotes.className='natal-context-notes';
    if(reading){
      for(const node of [...reading.children])if(node.tagName==='P'||node.classList.contains('natal-bars'))contextNotes.append(node);
      reading.append(well);
    }else{context.append(well);core.classList.add('natal-core-with-context');core.append(context);}
    const nodes=[...experience.children].filter(el=>el!==guide&&!el.classList.contains('natal-intro'));
    const advanced=document.createElement('section');advanced.id='natal-advanced';advanced.className='natal-advanced';
    if(contextNotes.children.length)advanced.append(contextNotes);
    const pages=[];
    for(const node of nodes){
      if(node.id?.startsWith('natal-')){pages.push(node);stage.append(node);}
      else advanced.append(node);
    }
    if(advanced.children.length){pages.push(advanced);stage.append(advanced);}
    const more=document.createElement('button');more.type='button';more.dataset.natalJump='natal-advanced';more.textContent='完整明细';guide.append(more);
    const buttons=[...guide.querySelectorAll('[data-natal-jump]')];
    guide.setAttribute('role','tablist');guide.setAttribute('aria-label','命盘阅读层次');
    buttons.forEach((button,i)=>{
      button.id=`natal-view-${i}`;button.setAttribute('role','tab');button.setAttribute('aria-controls',button.dataset.natalJump);
      button.querySelector('span')?.remove();
    });
    experience.append(stage);
    const activate=id=>{
      const selected=pages.find(p=>p.id===id)||core;
      for(const p of pages){p.hidden=p!==selected;p.setAttribute('role','tabpanel');p.tabIndex=p===core?-1:0;}
      buttons.forEach(b=>{const on=b.dataset.natalJump===selected.id;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;if(on)selected.setAttribute('aria-labelledby',b.id);});
      experience.dataset.natalView=selected.id;selected.scrollTop=0;root.scrollTop=0;reveal(selected,'x');
    };
    const changeView=event=>activate(event.detail.target);
    root.addEventListener('mystery-natal-view',changeView);
    resultCleanups.set(root,()=>root.removeEventListener('mystery-natal-view',changeView));
    currentNatal={root,experience,activate,first:buttons[0]};
    tabs(buttons,i=>activate(buttons[i].dataset.natalJump));activate(core.id);
    // Secondary tables keep a pinned reading well; selection never scrolls the scene.
    for(const p of pages.filter(p=>p!==core))p.addEventListener('click',event=>{
      if(event.target.closest('[data-natal-select]')){
        let well=p.querySelector('.natal-inline-detail');
        if(!well){well=document.createElement('aside');well.className='natal-inline-detail';well.setAttribute('aria-live','polite');p.append(well);}
        queueMicrotask(()=>{well.innerHTML=detail.innerHTML;reveal(well);});
      }
    });
  }
  function result(root){
    currentNatal=null;
    resultCleanups.get(root)?.();resultCleanups.delete(root);
    delete root.dataset.disclosure;
    if(root.querySelector('.natal-experience'))natal(root);
    else root.dataset.disclosure='reading';
    reveal(root);
  }
  function input(panel,module){
    const form=panel.querySelector('#calculation-form'),fieldset=form?.querySelector('#calculation-fields'),fields=fieldset?.querySelector(':scope>.fields');
    if(!fields||panel.dataset.inputSteps)return;
    panel.dataset.inputSteps='true';
    const header=document.createElement('header');header.className='input-heading';
    while(panel.firstElementChild&&panel.firstElementChild!==form)header.append(panel.firstElementChild);
    panel.prepend(header);
    const picker=fieldset.querySelector('.birth-picker');
    const chart=!!fields.querySelector('[name=birth_place]');
    const groups=chart?[[],[],[],[]]:[[],[],[]];
    if(picker)groups[0].push(picker);
    for(const node of [...fields.children]){
      const name=node.querySelector('input,select,textarea')?.name;
      if(chart)groups[node.classList.contains('place-field')?2:['label','datetime'].includes(name)?1:3].push(node);
      else groups[node.matches('details')?2:groups[0].length<1?0:1].push(node);
    }
    for(const node of [...fieldset.children])if(node!==fields&&node!==picker)groups.at(-1).push(node);
    const labels=['人物','生辰','地点','规则'];
    const stages=chart?groups.map((nodes,i)=>({nodes,label:labels[i]})):[{nodes:groups[0],label:'问题'},...Array.from({length:Math.ceil(groups[1].length/2)},(_,i)=>({nodes:groups[1].slice(i*2,i*2+2),label:i===0?'方式':'参数'})),{nodes:groups[2],label:'更多'}];
    for(let i=stages.length-1;i>=0;i--)if(!stages[i].nodes.length)stages.splice(i,1);
    const nav=document.createElement('nav');nav.className='input-steps';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','输入步骤');
    const body=document.createElement('div');body.className='input-step-body';
    const buttons=[],panels=[];
    stages.forEach((group,i)=>{
      const button=document.createElement('button');button.type='button';button.textContent=`${i+1} ${group.label}`;button.id=`input-step-tab-${i}`;button.setAttribute('role','tab');button.setAttribute('aria-controls',`input-step-${i}`);nav.append(button);buttons.push(button);
      const pane=document.createElement('section');pane.id=`input-step-${i}`;pane.className='input-step fields';pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);pane.append(...group.nodes);body.append(pane);panels.push(pane);
    });
    fieldset.replaceChildren(nav,body);
    const controls=document.createElement('div');controls.className='input-step-actions';controls.innerHTML='<button type="button" class="secondary" data-step-back>上一步</button><button type="button" class="secondary" data-step-next>下一步 →</button>';
    form.querySelector('#calculate').before(controls);
    let current=0;
    const activate=i=>{
      current=i;inputStates.set(module,i);panels.forEach((p,n)=>{p.hidden=n!==i;});buttons.forEach((b,n)=>{b.setAttribute('aria-selected',String(n===i));b.tabIndex=n===i?0:-1;});
      controls.querySelector('[data-step-back]').disabled=i===0;controls.querySelector('[data-step-next]').hidden=i===panels.length-1;
      panel.dataset.inputStep=String(i);body.scrollTop=0;reveal(panels[i],'x');
    };
    buttons.forEach((b,i)=>b.onclick=()=>activate(i));tabs(buttons,activate);
    controls.querySelector('[data-step-back]').onclick=()=>activate(Math.max(0,current-1));
    controls.querySelector('[data-step-next]').onclick=()=>{
      const invalid=[...panels[current].querySelectorAll('input,select,textarea')].find(e=>!e.checkValidity());
      if(invalid){invalid.reportValidity();return;}activate(Math.min(panels.length-1,current+1));
    };
    revealInvalid(form,panels,activate);
    const note=panel.querySelector(':scope>p.subtle');
    if(note){const disclosure=document.createElement('details');disclosure.className='input-notes';disclosure.innerHTML='<summary>使用说明</summary>';disclosure.append(note);panel.append(disclosure);}
    activate(Math.min(inputStates.get(module)||0,panels.length-1));
  }
  function editor(modal){
    const form=modal.querySelector('#birth-editor');if(!form)return;
    modal.classList.add('desktop-birth-editor');
    const sections=[...form.querySelectorAll(':scope>.editor-section')];
    const groups=[sections.slice(0,1),sections.slice(1),[]];
    for(const node of [...form.children]){
      if(sections.includes(node)||node.id==='birth-feedback'||node.matches('button[type=submit]'))continue;
      groups[node.id==='birth-current-place'?1:2].push(node);
    }
    const nav=document.createElement('nav');nav.className='editor-steps';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','生辰编辑步骤');
    const stages=document.createElement('div');stages.className='editor-stage';
    const buttons=[],panels=[];
    for(const [i,nodes] of groups.entries()){
      const button=document.createElement('button');button.type='button';button.id=`birth-step-tab-${i}`;button.setAttribute('role','tab');button.setAttribute('aria-controls',`birth-step-${i}`);button.textContent=`0${i+1} ${['基本资料','出生地与现居地','代表色与备注'][i]}`;buttons.push(button);nav.append(button);
      const pane=document.createElement('section');pane.id=`birth-step-${i}`;pane.setAttribute('role','tabpanel');pane.setAttribute('aria-labelledby',button.id);pane.append(...nodes);stages.append(pane);panels.push(pane);
    }
    form.prepend(stages);form.before(nav);
    const activate=i=>{
      buttons.forEach((b,n)=>{b.setAttribute('aria-selected',String(n===i));b.tabIndex=n===i?0:-1;});panels.forEach((p,n)=>p.hidden=n!==i);modal.dataset.editorStep=String(i);panels[i].scrollTop=0;reveal(panels[i],'x');
    };
    buttons.forEach((b,i)=>b.onclick=()=>activate(i));tabs(buttons,activate);
    revealInvalid(form,panels,activate);
    activate(0);
  }
  function ritual(host){
    ritualObserver?.disconnect();ritualObserver=null;
    if(!host.classList.contains('candle-table'))return;
    const list=document.createElement('ol');list.className='ritual-journey';list.setAttribute('aria-label','本次抽牌步骤');
    for(const [i,label] of ['洗牌','切牌','选牌','揭示'].entries()){
      const item=document.createElement('li');item.innerHTML=`<span aria-hidden="true">${i+1}</span><b>${label}</b>`;list.append(item);
    }
    host.append(list);
    const update=()=>{
      const active=({idle:0,mixing:0,cut:1,picking:2,revealing:3,complete:3})[host.dataset.ritualState]??0;
      [...list.children].forEach((item,i)=>{if(i===active)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');item.dataset.complete=String(i<active);});
    };
    ritualObserver=new MutationObserver(update);ritualObserver.observe(host,{attributes:true,attributeFilter:['data-ritual-state']});update();
  }
  function clear(){currentNatal=null;ritualObserver?.disconnect();ritualObserver=null;}
  return {page,result,input,editor,ritual,clear,reveal,reduce};
}
