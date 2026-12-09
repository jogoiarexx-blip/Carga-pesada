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
export function wiperAngle(time,enabled){return enabled?-.73+1.46*(.5-.5*Math.cos(time*2*Math.PI*.80)):-.73;}
export function createWeatherOverlay(canvas){
 let next=0,lastKey='',cleared=true;
 const context=canvas.getContext('2d'),drop=Array.from({length:80},(_,i)=>({x:((i*173+29)%997)/997,y:((i*263+91)%991)/991,speed:.34+(i%9)*.065}));
 function clear(){if(!cleared){context.clearRect(0,0,canvas.width,canvas.height);cleared=true;}next=0;}
 function draw({time,quality,reduced,slow,kind,tunnel,run,cabin,wipers,width,height}){
  const p=fxBudget(quality,reduced,slow),rain=kind==='rain'&&!tunnel,dust=kind==='clear'&&Math.abs(run.x)>7.5&&Math.abs(run.speed)>5&&!cabin;
  if(!context||!p.hz||(!rain&&!dust)){clear();return;}if(time<next)return;next=time+1/p.hz;
  const w=Math.max(1,Math.min(p.width,Math.round(width))),h=Math.max(1,Math.round(w*height/Math.max(1,width))),key=w+'x'+h;
  if(key!==lastKey){canvas.width=w;canvas.height=h;lastKey=key;}
  context.clearRect(0,0,w,h);cleared=false;
  if(rain){
   context.strokeStyle=cabin?'rgba(182,216,233,.34)':'rgba(181,215,234,.30)';context.lineWidth=1;context.beginPath();
   for(let i=0;i<p.rain;i++){const d=drop[i],y=((d.y+time*d.speed)%1)*h,x=((d.x-time*.05%1+1)%1)*w;if(cabin&&wipers&&Math.abs(x/w-.5)<.30&&Math.sin(time*5+x/w*3)>0)continue;const len=6+(i%7)*2+Math.abs(run.speed)*.20;context.moveTo(x,y);context.lineTo(x-3,y+len);}context.stroke();
  }
  if(dust){context.fillStyle='rgba(174,143,91,.16)';for(let i=0;i<p.dust;i++){const d=drop[i],phase=(d.y+time*.6)%1,x=w*.5+(d.x-.5)*w*(.15+phase*.75),y=h*(.68+phase*.31);context.beginPath();context.arc(x,y,3+phase*13,0,Math.PI*2);context.fill();}}
 }
 return {draw,clear};
}
