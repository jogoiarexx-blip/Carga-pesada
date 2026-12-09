import {curveAdvice} from './routes.mjs';
import {sceneryPlan} from './road-scenery.mjs';
import {servicePoints} from './road-services.mjs';
import {upcomingInfrastructure,infrastructure} from './route-upgrades.mjs';
export function gpsState(run,contract,route,braking=5){
 const remaining=Math.max(0,contract.length-run.s),speed=Math.max(0,run.speed),eta=speed>2?Math.ceil(remaining/speed):null;
 const poi=[...sceneryPlan(route),...infrastructure(route)].filter(p=>p.s>=run.s&&p.s<=contract.length).sort((a,b)=>a.s-b.s);
 const next=poi[0],station=poi.find(p=>p.kind==='station'),curve=curveAdvice(run.s,run.speed,route,braking);
 return {remaining,eta,next:next?{...next,distance:Math.ceil(next.s-run.s)}:null,station:station?{...station,distance:Math.ceil(station.s-run.s)}:null,curve,progress:Math.max(0,Math.min(1,run.s/contract.length)),infra:upcomingInfrastructure(run.s,route,contract.length)};
}
export function gpsMarkers(route,contract){return [...sceneryPlan(route),...infrastructure(route)].filter(p=>p.s<=contract.length);}

export function gpsDestinations(run,contract,route){return [{id:'finish',kind:'finish',label:'Chegada',s:contract.length,side:0},...servicePoints(route,contract).filter(p=>p.s>=run.s-24)].map(p=>({...p,distance:Math.max(0,Math.round(p.s-run.s))}));}
export function gpsDestination(run,contract,route,id='finish'){const points=gpsDestinations(run,contract,route);return points.find(p=>p.id===id)||points[0];}
