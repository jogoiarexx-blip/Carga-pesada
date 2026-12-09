import {identifyTraffic,trafficDimensions,planDriver,driverSpeedStep,recycleDriver,incidentPlan,updateIncident} from './traffic-life.mjs';
import {createRivalBrain,stepRivalBrain} from './rival-ai.mjs';
import {updateSlipstream} from './arcade-driving.mjs';
import {stepTrailer} from './drive-feel.mjs';
import {poseOf} from './motion.mjs';
import {entryCheck,rivalProfile} from './progression.mjs';
import {driveStep,clamp,sweptOverlap,trafficSpeed,crossingFraction,settlement,completeContract} from './core.mjs';
import {VEHICLES,configuredVehicle} from './fleet.mjs';
import {routeFor,roadCurvature,roadSlope} from './routes.mjs';
import {createBossTraffic,BOSS_CAR_LENGTH} from './boss-traffic.mjs';
import {missionDifficulty} from './mission-difficulty.mjs';
export const FIXED_STEP=1/60;
export function createSession(contract,vehicle,parts){
 vehicle=configuredVehicle(vehicle,parts.body);
 const run={s:0,x:-3.4,speed:0,lateral:0,steering:0,acceleration:0,elapsed:0,cargo:100,health:parts.health,initialHealth:parts.health,fuel:100,slip:0,boost:0,boostCooldown:0,trailerYaw:0};
 const challenge=missionDifficulty(contract);
 const traffic=(contract.race?createBossTraffic(contract):Array.from({length:challenge.trafficCount},(_,i)=>({
  s:125+i*challenge.trafficSpacing,
  speed:i%3===0?-13:10+i%4*1.2,cruise:i%3===0?13:10+i%4*1.2,
  direction:i%3===0?-1:1,x:i%3===0?3.4:-3.4,cooldown:0
 }))).map((car,i)=>identifyTraffic(car,i,contract));
 return {contract,vehicle,parts:{...parts},run,traffic,rival:contract.race?{s:0,speed:0,x:3.4,length:VEHICLES.find(v=>v.id===rivalProfile(contract).vehicleId).length,laneTarget:3.4,hitCooldown:0,hits:0,brain:createRivalBrain(contract)}:null,status:'running',reason:null,events:[],hitCooldown:0,accumulator:0,hits:0,boosts:0,roadServices:{count:0,cost:0,time:0,fuel:0,repair:0},incident:incidentPlan(contract,routeFor(contract)),trafficThink:0,result:null};
}
function failure(run,contract){
 if(run.health<=0)return 'O caminhão precisa de reparos. Seu Nilo mandou o resgate.';
 if(run.fuel<=0)return 'O combustível acabou. Seu Nilo vai ajudar no resgate.';
 if(run.cargo<contract.min)return 'A carga ficou abaixo da integridade mínima do contrato.';
 return null;
}
function end(session,success,reason=null){session.status=success?'success':'failed';session.reason=reason;session.events.push({type:'finish',success,reason});}
export function stepSession(session,input,dt=FIXED_STEP){
 if(session.status!=='running'||dt<=0)return;
 const {contract,vehicle,parts,run,traffic,rival}=session,route=routeFor(contract);
 const previous={s:run.s,x:run.x},rivalPrevious=rival?{s:rival.s,x:rival.x}:null;
 // Respect the exact deadline; crossing at the deadline still counts.
 const step=Math.min(dt,Math.max(0,contract.time-run.elapsed));
 if(step<=1e-9){end(session,false,'O prazo terminou. Experimente melhorar motor ou freios e escolher a melhor trajetória.');return;}
 driveStep(run,input,vehicle,parts,contract,step);
 if(vehicle.category==='tractor')run.trailerYaw=stepTrailer(run,vehicle,route,step);
 session.hitCooldown=Math.max(0,session.hitCooldown-step);
 if(run.boost>0)run.boost=Math.max(0,run.boost-step);
 updateIncident(session.incident,run,session.events);
 const snapshot=traffic.map(car=>({...car}));
 const enhanced=contract.expansion&&!contract.race;
 session.trafficThink=Math.max(0,(session.trafficThink||0)-step);const think=enhanced&&session.trafficThink<=0;if(think)session.trafficThink=.25;
 const plans=think?snapshot.map(car=>planDriver(car,snapshot,{...run,length:vehicle.length},route,session.incident)):null;
 const carPrevious=traffic.map(car=>({s:car.s,x:car.x}));
 for(let i=0;i<traffic.length;i++){
  const car=traffic[i],before={s:car.s,x:car.x},oldSpeed=car.speed;
  if(plans){const plan=plans[i];car.laneTarget=plan.target;car.passing=plan.passing;car.passId=plan.passId;car.targetSpeed=plan.speed;}
  const target=enhanced&&Number.isFinite(car.targetSpeed)?car.targetSpeed:trafficSpeed(snapshot[i],snapshot,route);
  car.speed=enhanced?driverSpeedStep(car,target,step,true):car.speed+clamp(target-car.speed,-4*step,1.8*step);car.braking=Math.abs(car.speed)<Math.abs(oldSpeed)-.012;
  if(enhanced){const gap=car.laneTarget-car.x;car.indicator=Math.abs(gap)>.12?Math.sign(gap):0;car.x+=clamp(gap,-1.8*step,1.8*step);}
  car.s+=car.speed*step;car.cooldown=Math.max(0,car.cooldown-step);
  let recycled=false;if(car.s<run.s-100){car.s=run.s+700+i*65;recycleDriver(car);car.targetSpeed=undefined;carPrevious[i]={s:car.s,x:car.x};recycled=true;}
  if(!recycled&&car.cooldown===0&&session.hitCooldown===0&&sweptOverlap(previous,run,before,car,(vehicle.length+(enhanced?trafficDimensions(car).length:BOSS_CAR_LENGTH))/2,enhanced?(2.45+trafficDimensions(car).width)/2:2.05)){
   const severity=clamp(Math.abs(run.speed-car.speed)/3,2,14);run.speed*=contract.race?.58:.34;run.health=Math.max(0,run.health-severity);run.cargo=Math.max(0,run.cargo-severity*contract.fragile);car.cooldown=3;session.hitCooldown=1.5;session.hits++;session.events.push({type:contract.race?'boss-traffic-player':'collision'});
  }
 }
 if(rival){
  const curve=Math.abs(roadCurvature(rival.s+35,route)),profile=rivalProfile(contract),baseTarget=Math.min(profile.max/3.6,Math.sqrt(profile.grip/Math.max(.0001,curve)));
  rival.hitCooldown=Math.max(0,(rival.hitCooldown||0)-step);
  for(const car of traffic)car.rivalCooldown=Math.max(0,(car.rivalCooldown||0)-step);
  const plan=stepRivalBrain(rival,run,traffic,baseTarget,contract,curve,run.elapsed,step,session.events);
  rival.x+=clamp(rival.laneTarget-rival.x,-plan.steer*step,plan.steer*step);
  rival.speed+=clamp(plan.targetSpeed-rival.speed,-4*step,profile.accel*step);rival.s+=rival.speed*step;
  for(let i=0;i<traffic.length;i++){
   const car=traffic[i];
   if(rival.hitCooldown>0||car.rivalCooldown>0)continue;
   if(sweptOverlap(rivalPrevious,rival,carPrevious[i],car,(rival.length+BOSS_CAR_LENGTH)/2,2.05)){
    const severity=clamp(Math.abs(rival.speed-car.speed)/3,2,14);
    rival.speed=Math.max(0,rival.speed*.54);rival.hitCooldown=1.7;car.rivalCooldown=2.5;rival.hits++;
    session.events.push({type:'boss-traffic-rival',severity,carId:car.id});
   }
  }
  if(session.hitCooldown===0&&sweptOverlap(previous,run,rivalPrevious,rival,(vehicle.length+rival.length)/2,2.3)){
   run.speed*=.55;rival.speed*=.72;run.health=Math.max(0,run.health-5);session.hitCooldown=2;rival.brain.slip=0;session.hits++;session.events.push({type:'collision'});
  }
  if(updateSlipstream(run,rival,step,session.hitCooldown>0)){session.boosts++;session.events.push({type:'boost'});}
 }
 // Resolve damage after every collision, including the final frame.
 const reason=failure(run,contract);if(reason){end(session,false,reason);return;}
 const crossed=crossingFraction(previous,run,contract.length);
 if(rival){const rivalCrossed=crossingFraction(rivalPrevious,rival,contract.length);if(Number.isFinite(crossed)&&crossed<=rivalCrossed){run.won=true;end(session,true);return;}if(Number.isFinite(rivalCrossed)){run.won=false;end(session,false,(contract.rival||'Coiote')+' cruzou a linha primeiro. Treine as curvas e tente a revanche.');return;}}
 else if(Number.isFinite(crossed)){end(session,true);return;}
 if(run.s>contract.length+45){end(session,false,'Você passou ao lado da entrega. Cruze o portal verde por dentro da pista.');return;}
 if(run.elapsed>=contract.time-1e-9)end(session,false,'O prazo terminou. Experimente melhorar motor ou freios e escolher a melhor trajetória.');
}
export function advanceSession(session,input,seconds){
 session.events=[];if(session.status!=='running')return;
 session.accumulator+=Math.max(0,seconds);
 while(session.accumulator+1e-9>=FIXED_STEP&&session.status==='running'){
  session.previousPose=poseOf(session.run);session.previousRival=session.rival?poseOf(session.rival):null;
  stepSession(session,typeof input==='function'?input(session):input,FIXED_STEP);session.accumulator=Math.max(0,session.accumulator-FIXED_STEP);
 }
}
export function resolveSession(session,save){
 if(session.status==='running')return null;if(session.result)return session.result;
 const {run,contract}=session,stats={cargo:run.cargo,fuelUsed:100-run.fuel,healthLost:Math.max(0,run.initialHealth-run.health),elapsed:run.elapsed,won:run.won===true};
 const result=session.status==='success'?completeContract(save,contract,stats):{...settlement(contract,stats),success:false,net:0,bonus:0,first:false,next:null};
 save.fleet[session.vehicle.id].health=result.success?run.initialHealth:Math.max(15,run.health);
 session.result=result;return result;
}
