const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const WEATHER=Object.freeze({
 clear:{label:'TEMPO ABERTO',fog:.0019,wet:0,rain:0,light:1,sky:null},
 rain:{label:'CHUVA · PISTA MOLHADA',fog:.0042,wet:1,rain:1,light:.70,sky:'#84999f'},
 mist:{label:'NEBLINA · VISIBILIDADE REDUZIDA',fog:.006,wet:.35,rain:0,light:.84,sky:'#a4b4b2'}
});
// Fixed atmospheric variation; the same contract always has the same weather.
export function weatherFor(contract){
 const n=Number(String(contract?.id||'').slice(1));
 return [5,8,12,17,22,27].includes(n)?'rain':[7,13,18,23,28].includes(n)?'mist':'clear';
}
export function weatherVisual(kind,night=false,tunnel=false){
 const p=WEATHER[kind]||WEATHER.clear;
 return {...p,sky:night?'#142635':p.sky,rain:tunnel?0:p.rain,fog:tunnel?.0019:p.fog,light:tunnel?1:p.light};
}
export const FX_BUDGET=Object.freeze({eco:{rain:18,dust:5,hz:15,width:360},balanced:{rain:48,dust:12,hz:24,width:600},high:{rain:80,dust:20,hz:30,width:800}});
export function fxBudget(quality,reduced=false,slow=false){
 if(reduced)return {rain:0,dust:0,hz:0,width:360};
 return FX_BUDGET[slow?'eco':quality]||FX_BUDGET.balanced;
}
export function createFxGovernor(){return {average:1/60,slow:false,held:0};}
export function updateFxGovernor(state,dt){
 if(!Number.isFinite(dt)||dt<=0||dt>.25)return state.slow;
 state.average+=(dt-state.average)*.04;state.held+=dt;
 if(state.held>2){if(!state.slow&&state.average>1/28){state.slow=true;state.held=0;}else if(state.slow&&state.average<1/43){state.slow=false;state.held=0;}}
 return state.slow;
}
export function wiperAngle(time,enabled){return enabled?-.73+1.46*(.5-.5*Math.cos(time*2*Math.PI*.80)):-1.46;}
export const WIPER_X=Object.freeze([-.27,.60]),WIPER_DELAY=.035,CABIN_FOV=65;
const projection=.5/Math.tan(CABIN_FOV*Math.PI/360)/1.04;
// Mounts move inward on narrow phones. Project the same dimensions for the
// weather mask so droplets never cross a mirror when the viewport rotates.
export const mirrorScale=aspect=>Math.min(1,aspect*1.05)*.725;
export const mirrorOffset=aspect=>Math.min(.945*.725,.74*aspect*.725-.25*mirrorScale(aspect));
export function onGlass(x,y,aspect=1.2){
 if(x<-.495||x>.678||y<-.364||y>.136)return false;
 if(y<-.34&&x>.21&&x<.55)return false;
 const half=mirrorScale(aspect)*.19;
 if(Math.abs(y+.15)<half*.7+.008&&Math.abs(Math.abs(x)-mirrorOffset(aspect)*.94)<half+.014)return false;
 return true;
}
export function wiped(x,y,time){
 const dy=.40-y/projection;
 for(let i=0;i<WIPER_X.length;i++){
  const dx=WIPER_X[i]-x/projection,r2=dx*dx+dy*dy;
  if(r2<.17*.17||r2>.49*.49)continue;
  const a=Math.atan2(dx,dy),t=time+i*WIPER_DELAY;
  const now=wiperAngle(t,true),then=wiperAngle(t-.25,true);
  if(a>=Math.min(now,then)-.07&&a<=Math.max(now,then)+.07)return true;
 }
 return false;
}

export function createWeatherOverlay(canvas){
 let next=0,lastTime=-1,lastKey='',cleared=true;
 const context=canvas.getContext('2d');
 let seed=9131;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 const drops=Array.from({length:FX_BUDGET.high.rain},()=>({
  x:random(),y:random(),speed:.51+random()*.73,size:.55+random()*.73
 }));
 function clear(){
  if(!cleared){context.clearRect(0,0,canvas.width,canvas.height);cleared=true;}
  next=0;
 }
 function rainfall(w,h,count,time,cabin,wipers,speed){
  // Batch thin distant drops and fast foreground streaks separately.
  for(let layer=0;layer<2;layer++){
   context.strokeStyle=layer?'rgba(210,232,244,.37)':'rgba(191,221,240,.24)';
   context.lineWidth=layer?1.1:.74;context.beginPath();
   for(let i=layer;i<count;i+=2){
    const d=drops[i],x=((d.x-time*.064%1+1)%1)*w,y=((d.y+time*d.speed)%1)*h;
    const len=h*d.size*(.018+.018*layer+speed*.00035);
    const dx=-len*.20+(x-w*.5)*speed*.00052;
    if(cabin&&(!onGlass((x-w*.5)/h,y/h-.5,w/h)||!onGlass((x+dx-w*.5)/h,(y+len)/h-.5,w/h)))continue;
    context.moveTo(x,y);context.lineTo(x+dx,y+len);
   }
   context.stroke();
  }
  if(!cabin)return;
  // Slower beads cling to the windscreen until the blade passes.
  context.fillStyle='rgba(51,81,103,.32)';context.strokeStyle='rgba(225,245,255,.61)';
  context.lineWidth=.75;context.beginPath();
  for(let i=0;i<count;i++){
   const d=drops[i],x=d.x*1.16-.49,y=(d.y+time*d.speed*.032)%1*.58-.395;
   if(!onGlass(x,y,w/h)||wipers&&wiped(x,y,time))continue;
   const cx=w*.5+x*h,cy=(.5+y)*h,r=d.size*Math.min(1.7,h*.0048);
   context.moveTo(cx+r,cy);context.arc(cx,cy,r,0,Math.PI*2);
  }
  context.fill();context.stroke();
 }
 function draw({time,quality,reduced,slow,kind,tunnel,run,cabin,wipers,width,height}){
  const p=fxBudget(quality,reduced,slow),rain=kind==='rain';
  const speed=Math.abs(run.speed),dust=kind==='clear'&&Math.abs(run.x)>7.5&&speed>5&&!cabin;
  if(!context||!p.hz||tunnel||(!rain&&!dust)){clear();return;}
  const w=Math.max(1,Math.min(p.width,Math.round(width))),h=Math.max(1,Math.round(w*height/Math.max(1,width)));
  const key=w+'x'+h+kind+cabin+wipers;
  if(time>=lastTime&&time<next&&key===lastKey)return;
  next=time+1/p.hz;lastTime=time;lastKey=key;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  context.clearRect(0,0,w,h);cleared=false;
  if(rain)rainfall(w,h,p.rain,time,cabin,wipers,speed);
  if(dust){
   context.fillStyle='rgba(174,143,91,.16)';
   for(let i=0;i<p.dust;i++){
    const d=drops[i],phase=(d.y+time*.6)%1,x=w*.5+(d.x-.5)*w*(.15+phase*.75),y=h*(.68+phase*.31);
    context.beginPath();context.arc(x,y,3+phase*13,0,Math.PI*2);context.fill();
   }
  }
 }
 return {draw,clear};
}
