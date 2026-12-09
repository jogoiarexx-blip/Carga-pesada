// Optional paid stops. Keep the mission clock, traffic physics and campaign independent.
import {sceneryPlan} from './road-scenery.mjs';
import {infrastructure} from './route-upgrades.mjs';
import {routeFor} from './routes.mjs';
import {commitGarageMutation} from './garage-transaction.mjs';
export const STOP_RANGE=24, STOP_SPEED=1.1;
const idOf=p=>p.kind+'-'+p.s;
export function servicePoints(route,contract){
 if(contract.race)return [];
 return [...sceneryPlan(route),...infrastructure(route)].filter(p=>['station','shop'].includes(p.kind)&&p.s>35&&p.s<contract.length-30).map(p=>({...p,id:idOf(p),side:p.side??(p.kind==='station'?1:-1),services:p.kind==='station'?['fuel','repair']:['supplies','repair']})).sort((a,b)=>a.s-b.s);
}
export function availableStop(session){
 if(session.status!=='running'||session.contract.race)return null;
 const {run,contract}=session;
 if(Math.abs(run.speed)>STOP_SPEED||Math.abs(run.x)<7.5)return null;
 return servicePoints(routeFor(contract),contract).find(p=>Math.abs(run.s-p.s)<=STOP_RANGE&&Math.sign(run.x)===p.side)||null;
}
export function quoteStop(session,service){
 const p=availableStop(session),r=session.run;
 if(!p||!p.services.includes(service))return null;
 const fuel=Math.min(100-r.fuel,service==='fuel'?25:service==='supplies'?8:0);
 // Only recover damage taken on this run. Never increase the initial condition or create negative settlement costs.
 const repair=Math.min(Math.max(0,r.initialHealth-r.health),service==='repair'?20:service==='supplies'?5:0);
 const cost=Math.ceil(fuel*10+repair*11),seconds=service==='repair'?12:service==='fuel'?8:6;
 if(cost<=0||r.elapsed+seconds>=session.contract.time)return null;
 return {service,point:p.id,fuel,repair,cost,seconds};
}
export function purchaseStop(session,save,service,storage){
 const q=quoteStop(session,service);
 if(!q||save.money<q.cost)return {ok:false,save,reason:'unavailable'};
 const tx=commitGarageMutation(save,draft=>{draft.money-=q.cost;return true;},storage);
 if(!tx.ok)return tx;
 const r=session.run;r.fuel=Math.min(100,r.fuel+q.fuel);r.health=Math.min(r.initialHealth,r.health+q.repair);r.elapsed+=q.seconds;
 // Account for prepaid fuel/repairs separately; settlement charges only the unrefilled portion.
 session.roadServices??={count:0,cost:0,time:0,fuel:0,repair:0};
 const stats=session.roadServices;stats.count++;stats.cost+=q.cost;stats.time+=q.seconds;stats.fuel+=q.fuel;stats.repair+=q.repair;
 return {...tx,quote:q};
}
