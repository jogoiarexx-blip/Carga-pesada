// Lightweight, deterministic race tactics. Never teleport, change the race clock or scale to the player's upgrades.
import {planRivalTraffic} from './boss-traffic.mjs';
import {updateSlipstream} from './arcade-driving.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const RIVAL_STYLES=Object.freeze({
 Coiote:Object.freeze({label:'AGRESSIVO',reaction:.24,lock:.9,defend:52,draft:64,boost:1.06,error:.86,steer:3.9}),
 Nara:Object.freeze({label:'TÉCNICA',reaction:.16,lock:1.25,defend:43,draft:52,boost:1.04,error:.94,steer:3.7}),
 Dante:Object.freeze({label:'ESTRATEGISTA',reaction:.12,lock:1.05,defend:62,draft:72,boost:1.08,error:.91,steer:4.0})
});
export const rivalStyle=name=>RIVAL_STYLES[name]||RIVAL_STYLES.Coiote;
export function createRivalBrain(contract){
 const n=Number(contract.id.slice(1))||4;
 return {think:0,laneLock:0,tactic:'pace',slip:0,boost:0,boostCooldown:0,boosts:0,passes:0,defenses:0,mistakes:0,seed:n,nextMistake:18+n*.31,mistakeTime:0};
}
const laneOf=x=>x<0?-3.4:3.4;
// A lane change reserves space both ahead and behind, including a closing player.
export function laneClear(lane,rival,player,cars){
 const length=rival.length||8;
 const blocked=(o,margin)=>{
  if(Math.abs(o.x-lane)>2.35)return false;
  const gap=o.s-rival.s,relative=(o.speed||0)-(rival.speed||0);
  const projected=gap+relative*1.15;
  return Math.min(gap,projected)<margin&&Math.max(gap,projected)>-margin;
 };
 return !blocked(player,Math.max(27,(length+(player.length||8))/2+9))&&!cars.some(c=>blocked(c,Math.max(19,length/2+9)));
}
export function rivalDecision(rival,player,cars,targetSpeed,style,brain,curve){
 const original=planRivalTraffic(rival,player,cars,targetSpeed);
 let desired=original.desired,speed=original.targetSpeed,tactic='pace';
 const current=rival.laneTarget??laneOf(rival.x);
 const gap=player.s-rival.s,playerLane=laneOf(player.x),aligned=Math.abs(player.x-playerLane)<=1.65;
 if(desired!==current){
  if(laneClear(desired,rival,player,cars)&&brain.laneLock<=0)tactic='traffic-pass';
  else {
   desired=current;
   const ahead=cars.filter(c=>c.direction>0&&Math.abs(c.x-current)<2.35&&c.s>=rival.s-6&&c.s<rival.s+85).sort((a,b)=>a.s-b.s)[0];
   if(ahead)speed=Math.min(speed,Math.max(0,ahead.speed+(ahead.s-rival.s-13)*.18));
   tactic='brake';
  }
 }else if(speed<targetSpeed-.5)tactic='brake';
 // Do not chase across the centre line, force contact or interrupt a traffic avoidance.
 if(tactic==='pace'&&brain.laneLock<=0&&Math.abs(rival.x-current)<.4&&rival.speed>9&&aligned&&Math.abs(curve)<.003){
  if(gap>42&&gap<style.draft&&brain.boostCooldown<=0&&playerLane!==current&&laneClear(playerLane,rival,player,cars)){
   desired=playerLane;tactic='draft';
  }else if(gap>18&&gap<40&&playerLane===current&&brain.boostCooldown<=0){tactic='draft';}
  else if(gap<-36&&gap>-style.defend&&playerLane!==current&&player.speed>rival.speed+1&&laneClear(playerLane,rival,player,cars)){
   desired=playerLane;tactic='defend';
  }else if(gap>0&&gap<55&&playerLane===current&&rival.speed>player.speed+1&&brain.boostCooldown>0&&laneClear(-current,rival,player,cars)){
   desired=-current;tactic='attack';
  }
 }
 // A following rival should brake instead of intentionally ramming the player.
 if(gap>0&&gap<16&&Math.abs(player.x-rival.x)<2.35){
  speed=Math.min(speed,Math.max(0,player.speed+(gap-10)*.2));tactic='brake';
 }
 return {desired,targetSpeed:speed,tactic};
}
export function stepRivalBrain(rival,player,cars,baseTarget,contract,curve,elapsed,dt,events){
 const b=rival.brain,style=rivalStyle(contract.rival);
 b.laneLock=Math.max(0,b.laneLock-dt);b.think-=dt;b.boost=Math.max(0,b.boost-dt);
 // Refresh decisions at a bounded frequency; ordinary traffic safety remains evaluated every fixed step.
 const traffic=planRivalTraffic(rival,player,cars,baseTarget);
 if(b.think<=1e-9||traffic.desired!==rival.laneTarget){
  const plan=rivalDecision(rival,player,cars,baseTarget,style,b,curve);
  if(plan.desired!==rival.laneTarget){rival.laneTarget=plan.desired;b.laneLock=style.lock;if(plan.tactic==='defend')b.defenses++;else if(plan.tactic==='attack'||plan.tactic==='traffic-pass')b.passes++;}
  b.tactic=plan.tactic;b.think=style.reaction;
 }
 // Brief predictable mistakes only in fast corners, with a seeded interval, never scripted victory/defeat.
 if(elapsed>=b.nextMistake){
  b.seed=(Math.imul(b.seed,1664525)+1013904223)>>>0;
  b.nextMistake=elapsed+20+(b.seed%110)/10;
  if(Math.abs(curve)>.0018&&rival.speed>19){b.mistakeTime=.65;b.mistakes++;events.push({type:'rival-mistake'});}
 }
 b.mistakeTime=Math.max(0,b.mistakeTime-dt);
 // Shared vácuo timings, using a mirrored view of the two trucks.
 b.s=rival.s;b.x=rival.x;b.speed=rival.speed;
 if(updateSlipstream(b,player,dt,rival.hitCooldown>0)){b.boosts++;events.push({type:'rival-boost'});}
 let target=baseTarget;
 // Recompute braking for current/target lane even during the reaction interval.
 const ahead=cars.filter(c=>c.direction>0&&Math.abs(c.x-rival.laneTarget)<2.35&&c.s>=rival.s-6&&c.s<rival.s+55).sort((a,c)=>a.s-c.s)[0];
 if(ahead)target=Math.min(target,Math.max(0,ahead.speed+(ahead.s-rival.s-13)*.18));
 const gap=player.s-rival.s;
 if(gap>0&&gap<16&&Math.abs(player.x-rival.x)<2.35)target=Math.min(target,Math.max(0,player.speed+(gap-10)*.2));
 // Modest boost only on straights and never through an obstacle or tight curve.
 if(b.boost>0&&!ahead&&Math.abs(curve)<.0007&&!(gap>0&&gap<24&&Math.abs(player.x-rival.x)<2.35))target=Math.min(baseTarget*style.boost,baseTarget+2.2);
 if(b.mistakeTime>0)target*=style.error;
 return {targetSpeed:Math.max(0,target),steer:style.steer,tactic:b.tactic};
}
export function rivalStatus(rival){
 const b=rival.brain;if(!b)return '';
 if(b.mistakeTime>0)return 'RIVAL PERDEU RITMO';
 if(b.boost>0)return 'RIVAL NO IMPULSO';
 return ({draft:'RIVAL BUSCA VÁCUO',defend:'RIVAL DEFENDE POSIÇÃO',attack:'RIVAL ATACA', 'traffic-pass':'RIVAL ULTRAPASSA',brake:'RIVAL FREIA'})[b.tactic]||'';
}
