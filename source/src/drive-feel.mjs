// Bounded presentation dynamics: no changes to longitudinal driving or collisions.
import {roadSlope} from './routes.mjs';
import {handlingFor,bodyRoll,suspensionPitch} from './arcade-driving.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(v,target,rate,dt)=>v+(target-v)*(1-Math.exp(-rate*dt));
export function createSuspension(){return {heave:0,velocity:0,pitch:0,roll:0,trailerPitch:0,trailerRoll:0};}
export function updateSuspension(state,run,vehicle,dt,reduced=false){
 const speed=Math.abs(run.speed||0),s=run.s||0,shoulder=Math.abs(run.x||0)>7.5;
 const travel=Math.min(.1,Math.max(0,dt)),profile=handlingFor(vehicle);
 const ripple=reduced?0:Math.min(1,speed/15)*(Math.sin(s*.37)*.012+Math.sin(s*1.12)*.005)*(shoulder?2.3:1)*profile.roll;
 // Substep a damped spring even on a slow display; avoid unstable large dt.
 let left=travel;while(left>1e-8){const step=Math.min(left,1/120);state.velocity+=(ripple-state.heave)*110*step-state.velocity*15*step;state.heave=clamp(state.heave+state.velocity*step,-.045,.045);left-=step;}
 state.pitch=damp(state.pitch,reduced?0:suspensionPitch(run.acceleration||0),7,travel);
 state.roll=damp(state.roll,reduced?0:bodyRoll(vehicle,run.lateral||0,speed),5,travel);
 state.trailerPitch=damp(state.trailerPitch,state.pitch*.38,3,travel);
 state.trailerRoll=damp(state.trailerRoll,state.roll*.56,3,travel);return state;
}
export function trailerTarget(run,vehicle,route){
 const lookback=Math.max(5,Math.min(13,(vehicle.length||16)*.58)),s=run.s||0;
 const bend=Math.atan(roadSlope(s,route))-Math.atan(roadSlope(Math.max(0,s-lookback),route));
 const steer=run.steering||0;return clamp(bend+steer*(run.speed<-.15?-.65:1),-.40,.40);
}
export function stepTrailer(run,vehicle,route,dt){
 const speed=Math.abs(run.speed||0),target=trailerTarget(run,vehicle,route),response=speed<.1?0:Math.min(4,Math.max(.35,speed/6));
 return clamp(damp(run.trailerYaw||0,target,response,dt),-.40,.40);
}
export function shiftAnimation(state,gear,dt){
 if(state.gear!==gear){if(state.gear!==null)state.shift=1;state.gear=gear;}
 state.shift=Math.max(0,(state.shift||0)-Math.max(0,dt)*3.4);return Math.sin(state.shift*Math.PI)*.26;
}
