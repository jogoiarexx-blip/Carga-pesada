import * as THREE from './vendor/three.module.js';
import {mergeStatic} from './truck-model.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const COUNTDOWN_SECONDS=3;
export function createStartSequence(race,reduced=false){return {time:0,intro:reduced?0:race?2.2:.7,done:false,last:''};}
export function startFrame(state){const left=state.intro+COUNTDOWN_SECONDS-state.time;if(left<=0)return {phase:'go',label:'VAI!',lights:0,done:true};if(state.time<state.intro)return {phase:'intro',label:'PREPARE-SE',lights:0,done:false};const count=Math.min(3,Math.ceil(left));return {phase:'count',label:String(count),lights:4-count,done:false};}
export function advanceStart(state,seconds){state.time=Math.min(state.intro+COUNTDOWN_SECONDS,state.time+Math.max(0,Math.min(.25,seconds)));const frame=startFrame(state);state.done=frame.done;return frame;}
export function skipIntro(state){state.time=Math.max(state.time,state.intro);return startFrame(state);}
export function finishPresentation(session,result){const {contract,run,rival}=session,success=!!result.success;return {success,title:success?(contract.race?'VITÓRIA!':'CARGA ENTREGUE!'):(contract.race?'PROVA ENCERRADA':'VIAGEM ENCERRADA'),subtitle:success?(contract.race?'1º LUGAR · '+(contract.rival||'Coiote')+' superado':'INTEGRIDADE DA CARGA · '+Math.round(run.cargo)+'%'):(contract.race&&rival&&rival.s>=contract.length?'RIVAL VENCEU':'TENTATIVA ENCERRADA'),duration:success?3.3:1.65,elapsed:run.elapsed,gap:rival?Math.round(Math.abs(run.s-rival.s)):null};}
export function presentationCamera(target,forward,t,kind='start',reduced=false){
 const right={x:-forward.z,z:forward.x},u=reduced?1:clamp(t,0,1),angle=kind==='start'?(-.95+u*.95):(1.03-u*.5),distance=kind==='start'?23:18;
 return {position:{x:target.x-forward.x*distance*Math.cos(angle)+right.x*distance*Math.sin(angle),y:target.y+5.4+u*1.7,z:target.z-forward.z*distance*Math.cos(angle)+right.z*distance*Math.sin(angle)},look:{x:target.x+forward.x*4,y:target.y+1.7,z:target.z+forward.z*4}};
}
// One static gantry per end; lights use shared materials, no dynamic light sources.
export function createRaceGates(textSign){
 const steel=new THREE.MeshStandardMaterial({color:'#394b4c',roughness:.66}),gold=new THREE.MeshBasicMaterial({color:'#e7bb70'}),cream=new THREE.MeshBasicMaterial({color:'#d9e5d5'}),dark=new THREE.MeshBasicMaterial({color:'#23302f'}),off=new THREE.MeshBasicMaterial({color:'#613c32'}),red=new THREE.MeshBasicMaterial({color:'#ec563f'}),green=new THREE.MeshBasicMaterial({color:'#79e99b'});
 const allMaterials=[steel,gold,cream,dark,off,red,green],lamps=[];
 const start=new THREE.Group(),finish=new THREE.Group();
 function box(root,w,h,d,m,x,y,z){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);o.position.set(x,y,z);root.add(o);return o;}
 function arch(root,label,checker){
  for(const side of [-1,1]){box(root,.55,6.7,.65,steel,side*7.8,3.35,0);box(root,.7,.18,1,gold,side*7.8,6.7,0);box(root,.85,.24,.85,dark,side*7.8,.12,0);}
  box(root,16.1,.9,.65,steel,0,6.95,0);box(root,16.2,.11,.75,gold,0,7.42,0);box(root,16.2,.11,.75,gold,0,6.48,0);
  for(let i=0;i<14;i++)for(let j=0;j<2;j++)box(root,1,.012,.46,checker?(i+j)%2?dark:cream:cream,i-6.5,.14,j*.46-.23);
  mergeStatic(root);
  const sign=textSign(label,10,1.15);sign.position.set(0,6.94,.36);root.add(sign);
  root.visible=false;
 }
 arch(start,'SANTA BRAVA · LARGADA',false);arch(finish,'SANTA BRAVA · CHEGADA',true);
 const delivery=textSign('ENTREGA · OFICINA FAROL',10,1.15);delivery.position.set(0,6.94,.37);finish.add(delivery);
 const raceSign=finish.children.find(o=>o.material?.map&&o!==delivery);
 for(let i=0;i<3;i++)lamps.push(box(start,.60,.43,.13,off,(i-1)*.8,5.96,.4));
 function signal(count,go=false){lamps.forEach((lamp,i)=>lamp.material=go?green:i<count?red:off);}
 return {start,finish,signal,setRace(race){if(raceSign)raceSign.visible=race;delivery.visible=!race;},dispose(){const geometries=new Set(),materials=new Set(allMaterials),textures=new Set();for(const root of [start,finish]){root.removeFromParent();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material){materials.add(o.material);if(o.material.map)textures.add(o.material.map);}});}geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}};
}
export function playRaceCue(context,phase,volume=.5){
 if(!context?.createOscillator||!context?.createGain||!volume)return;
 const notes=phase==='go'?[880,1174]:phase==='win'?[523,659,784,1047]:phase==='loss'?[392,330]:[440];
 notes.forEach((hz,i)=>{try{const t=context.currentTime+i*.10,o=context.createOscillator(),g=context.createGain();o.type='triangle';o.frequency.value=hz;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(Math.min(.12,volume*.12),t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.19);o.connect(g);g.connect(context.destination);o.start(t);o.stop(t+.21);o.onended=()=>{o.disconnect();g.disconnect();};}catch{}});
}
