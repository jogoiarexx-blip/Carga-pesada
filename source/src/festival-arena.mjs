// Small standalone stage using the existing renderer and truck assets.
import * as THREE from './vendor/three.module.js';
import {VEHICLES} from './fleet.mjs';
import {buildTruck,animateTruck,disposeTruck} from './truck-model.mjs';
import {decorateTruck,animateDecoration,clearDecoration} from './truck-decoration.mjs';
import {normalizeDecoration} from './decoration.mjs';
import {releaseTrees} from './truck-geometry.mjs';
export const SHOW_RIVALS=Object.freeze([
 {name:'Coiote',vehicleId:'estradeiro',color:'#b64f37',palette:'amber',pattern:'pulse',art:'raios',parts:['visor','bumper','exhaust','wheelCovers','sideLights','cabSign']},
 {name:'Nara',vehicleId:'rochedo',color:'#397fb0',palette:'cyan',pattern:'steady',art:'aguia',parts:['visor','trim','roofSpots','mirrorCovers','rearPillars','sideLights']},
 {name:'Dante',vehicleId:'falcao',color:'#332d40',palette:'festival',pattern:'chase',art:'serra',parts:['visor','frontGarnish','cabTopper','rearLampDeck','sideLights','roofRim','bumper']}
]);
export function rivalDecoration(name,night=true){
 const p=SHOW_RIVALS.find(r=>r.name===name)||SHOW_RIVALS[0];
 return normalizeDecoration({left:p.art,right:p.art,lights:night,palette:p.palette,pattern:p.pattern,signText:p.name.toUpperCase(),accessories:Object.fromEntries(p.parts.map(k=>[k,true])),variants:Object.fromEntries(p.parts.map(k=>[k,2]))});
}
export const VENUES=Object.freeze({inox:{name:'Praça dos Ipês',night:false,color:'#8a9d83',accent:'#c39a55'},arte:{name:'Pátio Salgueiro',night:false,color:'#9baeb2',accent:'#498f97'},luzes:{name:'Festival da Serra',night:true,color:'#101f36',accent:'#dc73bb'},duel:{name:'Arena Santa Brava',night:true,color:'#101f36',accent:'#d7ad54'}});
export function showLayout(kind,quality='balanced',rivalName){
 const venue=VENUES[kind]||VENUES.luzes;
 const rivals=kind==='duel'?[SHOW_RIVALS.find(r=>r.name===rivalName)||SHOW_RIVALS[0]]:quality==='eco'?[SHOW_RIVALS[0]]:SHOW_RIVALS.slice(0,2);
 return {venue,rivals,crowd:quality==='eco'?24:64,lights:quality==='eco'?12:24};
}
export function createFestivalArena({kind='luzes',quality='balanced',vehicle,truck,rivalName,night,environment,decorate=decorateTruck}){
 const plan=showLayout(kind,quality,rivalName),isNight=night??plan.venue.night,scene=new THREE.Scene(),root=new THREE.Group(),models=[];
 scene.background=new THREE.Color(isNight?'#091626':plan.venue.color);scene.fog=new THREE.FogExp2(scene.background,.008);scene.environment=environment||null;scene.add(root);
 scene.add(new THREE.HemisphereLight(isNight?'#a8cbff':'#fff2ce','#414b51',isNight?1.2:2.2));
 const key=new THREE.DirectionalLight(isNight?'#ffcc9b':'#fff3dd',isNight?1.6:2.5);key.position.set(-20,25,18);scene.add(key);
 const mats=new Map(),geo=new THREE.BoxGeometry(1,1,1);
 function mat(color,emissive=false){const k=color+emissive;if(!mats.has(k))mats.set(k,emissive?new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color,roughness:.78}));return mats.get(k);}
 function box(x,y,z,w,h,d,color,emissive=false){const m=new THREE.Mesh(geo,mat(color,emissive));m.position.set(x,y,z);m.scale.set(w,h,d);root.add(m);return m;}
 box(0,-.27,0,76,.5,100,'#303e40');box(0,-.03,0,38,.1,58,'#596663');
 for(const x of [-19,19]){box(x,.07,0,.25,.16,58,'#d7b16a',true);box(x*1.3,1.1,-9,7,2.2,38,'#394b50');box(x*1.3,2.5,-9,5.5,.6,38,'#536366');}
 for(let i=0;i<9;i++)box(0,.045,-26+i*6,.14,.02,3,'#e4d6b5',true);
 box(0,3.5,-27,35,.45,1.1,plan.venue.accent,true);
 for(const x of [-17,17]){box(x,1.8,-27,.5,3.6,.5,'#94a4aa');box(x,3.8,-27,1.8,.45,1.3,'#f2dfb1',true);}
 // Two instanced batches for low-poly spectators, no skeletons or per-person animation.
 const dummy=new THREE.Object3D(),colors=['#ab755d','#65899c','#d0ba70','#6c9278'];
 for(const [height,y,scale] of [[.9,3.25,[.45,.9,.35]],[.32,3.86,[.3,.32,.3]]]){
  const batch=new THREE.InstancedMesh(geo,mat('#ffffff'),plan.crowd);
  for(let i=0;i<plan.crowd;i++){const side=i%2?1:-1,j=Math.floor(i/2);dummy.position.set(side*(23+j%2*2),y,-25+Math.floor(j/2)*2.1);dummy.scale.set(...scale);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);batch.setColorAt(i,new THREE.Color(height>.5?colors[j%4]:'#d2ad8b'));}
  batch.instanceMatrix.needsUpdate=true;batch.instanceColor.needsUpdate=true;batch.computeBoundingSphere();root.add(batch);
 }
 const lamps=new THREE.InstancedMesh(geo,mat(plan.venue.accent,true),plan.lights);
 for(let i=0;i<plan.lights;i++){dummy.position.set(i%2?17.8:-17.8,1.2,-27+Math.floor(i/2)*54/Math.max(1,plan.lights/2-1));dummy.scale.set(.34,.34,.34);dummy.updateMatrix();lamps.setMatrixAt(i,dummy.matrix);}
 lamps.instanceMatrix.needsUpdate=true;lamps.computeBoundingSphere();root.add(lamps);
 const podium=box(0,.08,0,9,.16,20,plan.venue.accent);podium.visible=false;
 function addModel(base,color,body,settings,x){const m=buildTruck(base,color,body,quality);m.position.set(x,.04,0);scene.add(m);models.push(m);decorate(m,settings);}
 addModel(vehicle,truck.color||vehicle.color,truck.body,truck.decoration,0);
 plan.rivals.forEach((r,i)=>addModel(VEHICLES.find(v=>v.id===r.vehicleId),r.color,undefined,rivalDecoration(r.name,isNight),i===0?-12:12));
 let elapsed=0,disposed=false,view=0,parade=false,award=false;
 const camera=new THREE.PerspectiveCamera(48,1,.3,180);
 function update(dt,reduced=false){
  if(disposed)return;elapsed+=Math.max(0,Math.min(dt,.1));
  for(let i=0;i<models.length;i++){const m=models[i];const z=parade&&!reduced?Math.sin(elapsed*.19+i*.7)*8:0;const delta=z-m.position.z;m.position.z=z;m.position.y=i===0&&award?.2:.04;m.rotation.y=0;if(dt>0)animateTruck(m,0,-delta/dt,dt,0);animateDecoration(m,elapsed,isNight);}
  podium.visible=award;const angle=[.62,2.48,-1.48][view]+(!reduced&&parade?Math.sin(elapsed*.12)*.16:0);
  const distance=award?31:46;camera.position.set(Math.sin(angle)*distance,award?8:15,Math.cos(angle)*distance);camera.lookAt(award?0:-1.5,2.6,0);
 }
 update(0,true);
 return {scene,camera,models,plan,isNight,get parade(){return parade;},get disposed(){return disposed;},update,
  nextView(){view=(view+1)%3;},toggleParade(){parade=!parade;elapsed=0;return parade;},award(){award=true;parade=false;view=1;},
  dispose(){if(disposed)return;disposed=true;for(const m of models){clearDecoration(m);m.removeFromParent();disposeTruck(m);}releaseTrees([root]);root.removeFromParent();models.length=0;scene.clear();}
 };
}
