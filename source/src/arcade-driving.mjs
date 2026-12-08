// Art Truck Battle-inspired response. No extra physics bodies or render passes.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const HANDLING=Object.freeze({
 aurora:Object.freeze({response:4.6,steer:1.03,torque:1.05,roll:.83,label:'ÁGIL'}),
 estradeiro:Object.freeze({response:3.6,steer:1.04,torque:1.07,roll:1.02,label:'ESPORTIVO'}),
 rochedo:Object.freeze({response:4.0,steer:.99,torque:1.09,roll:1.12,label:'TORQUE'}),
 peregrino:Object.freeze({response:2.85,steer:.83,torque:1.10,roll:1.15,label:'CLÁSSICO'}),
 falcao:Object.freeze({response:3.1,steer:.86,torque:1.08,roll:.92,label:'AERODINÂMICO'}),
 imperador:Object.freeze({response:3.25,steer:.88,torque:1.09,roll:1.00,label:'EQUILIBRADO'})
});
export const handlingFor=v=>HANDLING[v?.id]||HANDLING.aurora;
export function pedal(value){return typeof value==='boolean'?Number(value):clamp(Number.isFinite(value)?value:0,0,1);}
export function torqueFactor(vehicle,speed,top){const p=handlingFor(vehicle),fraction=clamp(Math.abs(speed)/Math.max(1,top),0,1);return 1+(p.torque-1)*(1-fraction);}
export const SLIP_SECONDS=2,BOOST_SECONDS=3,BOOST_COOLDOWN=12;
export function slipstreamState(run,rival){
 if(run.boost>0)return {state:'boost',fraction:clamp(run.boost/BOOST_SECONDS,0,1),label:'IMPULSO ATIVO'};
 if(run.boostCooldown>0)return {state:'cooldown',fraction:clamp(1-run.boostCooldown/BOOST_COOLDOWN,0,1),label:'RECARREGANDO'};
 const gap=rival.s-run.s,eligible=gap>12&&gap<40&&Math.abs(run.x-rival.x)<1.8&&run.speed>8&&rival.speed>8;
 return {state:eligible?'draft':'ready',fraction:clamp(run.slip/SLIP_SECONDS,0,1),label:eligible?'VÁCUO · MANTENHA POSIÇÃO':'VÁCUO · SIGA O RIVAL'};
}
export function updateSlipstream(run,rival,dt,blocked=false){
 run.boostCooldown=Math.max(0,run.boostCooldown-dt);
 const status=slipstreamState(run,rival);
 run.slip=blocked?0:status.state==='draft'?Math.min(SLIP_SECONDS,run.slip+dt):Math.max(0,run.slip-dt);
 if(run.slip+1e-9<SLIP_SECONDS)return false;
 run.boost=BOOST_SECONDS;run.boostCooldown=BOOST_COOLDOWN;run.slip=0;return true;
}
export function chaseFov(speed,boost,mode,reduced=false){return reduced||mode!==0?48:48+8*clamp(Math.abs(speed)/38,0,1)+(boost>0?3:0);}
export function bodyRoll(vehicle,lateral,speed){return clamp(-lateral*speed*.0008*handlingFor(vehicle).roll,-.075,.075);}
export function suspensionPitch(acceleration){return clamp(acceleration*.004,-.035,.025);}
