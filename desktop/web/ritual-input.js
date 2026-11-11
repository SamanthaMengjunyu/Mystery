// A bounded, phase-local trail. Only coordinates and relative timing are sent;
// no key contents or device identifiers are collected.
export function createRitualInput(now=()=>performance.now()){
  let start=now(),events=[];
  return {
    reset(){start=now();events=[];},
    sample(x=.5,y=.5,force=false){
      const t_ms=Math.min(86400000,Math.max(events.at(-1)?.t_ms??0,now()-start));
      if(!force&&events.length&&t_ms-events.at(-1).t_ms<40)return;
      const point={x:Math.max(0,Math.min(1,x)),y:Math.max(0,Math.min(1,y)),t_ms};
      if(events.length===512)events[511]=point;else events.push(point);
    },
    commit(){this.sample(.5,.5,true);return events.map(event=>({...event}));}
  };
}
