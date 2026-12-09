// Traffic identity and lane decisions are deterministic and independent of graphics.
import {roadCurvature} from './routes.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const TRAFFIC_TYPES=Object.freeze({
 sedan:{length:3.8,width:1.88,height:1.63},hatch:{length:3.8,width:1.83,height:1.66},pickup:{length:4.8,width:2.02,height:1.89},
 van:{length:5.2,width:2.04,height:2.55},bus:{length:9.6,width:2.45,height:3.2},truck:{length:7.4,width:2.36,height:3.5},
 ambulance:{length:5.2,width:2.04,height:2.7},patrol:{length:3.8,width:1.88,height:1.74}
});
export const DRIVER_STYLES=Object.freeze({cautious:{label:'CAUTELOSO',pace:.94,accel:1.3,brake:4.5,pass:false},normal:{label:'REGULAR',pace:1,accel:1.8,brake:4,pass:false},quick:{label:'ÁGIL',pace:1.10,accel:2.1,brake:4.6,pass:true},professional:{label:'PROFISSIONAL',pace:.98,accel:1.45,brake:4.8,pass:false},emergency:{label:'EMERGÊNCIA',pace:1.12,accel:2.2,brake:5,pass:true}});
const TYPES=['sedan','hatch','pickup','van','sedan','truck','hatch','bus','pickup','ambulance','sedan','patrol'];
export function identifyTraffic(car,i,contract){
 const n=Number(String(contract.id).slice(1))||0,type=contract.race?['sedan','hatch','sedan'][i%3]:TYPES[(i+n)%TYPES.length],driver=contract.race?'normal':['bus','truck','van'].includes(type)?'professional':['ambulance','patrol'].includes(type)?'emergency':['normal','cautious','quick'][i%3];
 return {...car,id:car.id||'road-'+i,type,driver,length:TRAFFIC_TYPES[type].length,width:TRAFFIC_TYPES[type].width,homeLane:car.x,laneTarget:car.x,passing:false,passId:null,braking:false,indicator:0};
}
export function trafficDimensions(car,race=false){return race?TRAFFIC_TYPES.sedan:TRAFFIC_TYPES[car.type]||TRAFFIC_TYPES.sedan;}
export function laneFree(car,lane,peers,player,seconds=4.8){
 const clear=(other,length,width)=>{if(Math.abs(other.x-lane)>width||other.id===car.id&&other!==player)return true;const gap=other.s-car.s,relative=(other.speed||0)-car.speed,end=gap+relative*seconds;const margin=(car.length+length)/2+10;return Math.min(gap,end)>margin||Math.max(gap,end)<-margin;};
 return peers.every(o=>clear(o,o.length||3.8,2.5))&&(!player||clear(player,player.length||12,3.1));
}
export function planDriver(car,peers,player,route,incident=null){
 const p=DRIVER_STYLES[car.driver]||DRIVER_STYLES.normal,home=car.homeLane??-3.4,opposite=-home;
 let target=home,passing=!!car.passing,passId=car.passId??null,cruise=car.cruise*p.pace;
 const ahead=peers.filter(o=>o.id!==car.id&&o.direction>0&&Math.abs(o.x-home)<2.4&&o.s>car.s&&o.s-car.s<75).sort((a,b)=>a.s-b.s)[0];
 const nearIncident=incident&&Math.abs(car.s-incident.s)<130;
 const straight=Math.abs(roadCurvature(car.s+25,route))<.0011&&Math.abs(roadCurvature(car.s+100,route))<.0011;
 if(car.direction<0){const safe=Math.sqrt(1.8/Math.max(.0001,Math.abs(roadCurvature(car.s-35,route))));return {target:home,passing:false,passId:null,speed:-Math.min(cruise,safe,nearIncident?10.5:Infinity)};}
 if(passing){
  const passed=peers.find(o=>o.id===passId),done=!passed||car.s>passed.s+(car.length+(passed.length||3.8))/2+12;
  const danger=!laneFree(car,opposite,peers.filter(o=>o.direction<0),player,3.5);
  if((done||danger||nearIncident||!straight)&&laneFree(car,home,peers,player,1.3)){passing=false;passId=null;target=home;}
  else{target=opposite;cruise=Math.max(cruise,Math.min(19,(passed?.speed||cruise)+3.2));if(danger)cruise=Math.min(cruise,Math.max(3,car.speed-3));}
 }else if(p.pass&&ahead&&straight&&!nearIncident&&car.s>130&&ahead.speed+2<cruise&&ahead.s-car.s>14&&laneFree(car,opposite,peers,player,5.8)&&(!player||Math.abs(player.s-car.s)>75)){
  passing=true;passId=ahead.id;target=opposite;
 }
 if(!passing&&ahead){const gap=ahead.s-car.s-(car.length+(ahead.length||3.8))/2;cruise=Math.min(cruise,Math.max(0,ahead.speed+(gap-8-car.speed*.65)*.28));}
 if(nearIncident)cruise=Math.min(cruise,10.5);
 const safe=Math.sqrt(1.8/Math.max(.0001,Math.abs(roadCurvature(car.s+35,route))));
 return {target,passing,passId,speed:Math.min(cruise,safe)};
}
export function driverSpeedStep(car,target,dt,enhanced){const p=enhanced?(DRIVER_STYLES[car.driver]||DRIVER_STYLES.normal):DRIVER_STYLES.normal,direction=car.direction<0?-1:1,delta=(target-car.speed)*direction;return car.speed+direction*clamp(delta,-p.brake*dt,p.accel*dt);}
export function recycleDriver(car){car.x=car.homeLane??(car.direction<0?3.4:-3.4);car.laneTarget=car.x;car.passing=false;car.passId=null;car.indicator=0;car.braking=false;}
export function incidentPlan(contract,route){
 if(contract.race||contract.length<950)return null;
 const n=Number(String(contract.id).slice(1))||0;
 // Events appear only on expanded freight, or as scenery in late classic freight.
 if(!contract.expansion&&n<12)return null;
 const type=n%2?'works':'breakdown',s=Math.round(contract.length*.54/12)*12;
 return {id:'incident-'+n,kind:type,s,side:n%3===0?-1:1,label:type==='works'?'OBRAS NO ACOSTAMENTO':'ATENDIMENTO NA RODOVIA',length:48,active:false,announced:false};
}
export function updateIncident(incident,run,events){
 if(!incident)return;const gap=incident.s-run.s;incident.active=Math.abs(gap)<420;
 if(gap>=0&&gap<260&&!incident.announced){incident.announced=true;events.push({type:'road-incident',label:incident.label});}
}
export function trafficLod(distance,quality='balanced',slow=false){
 const eco=quality==='eco'||slow,near=eco?52:quality==='high'?125:88,far=eco?240:quality==='high'?510:380;
 return distance>far?'hidden':distance>near?'far':'near';
}
