import * as THREE from './vendor/three.module.js';
import {TRAFFIC_TYPES,trafficLod} from './traffic-life.mjs';
import {mergeStatic} from './truck-model.mjs';
import {roadCenter,roadElevation,roadSlope} from './routes.mjs';
const COLORS=['#b5bd9d','#bf7358','#3e6a65','#dcba73','#7b94ad','#a8a4ad'];
// Geometry and material prototypes are shared across all vehicles in a session.
export function createTrafficFactory(){
 const templates=new Map(),materials=new Map(),geometries=new Set();
 function mat(color,lit=false){const key=color+lit;if(!materials.has(key))materials.set(key,lit?new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color,roughness:.76}));return materials.get(key);}
 const glass=mat('#4a676a'),rubber=mat('#202628'),metal=mat('#889a96'),head=mat('#f3d8a0',true),tail=mat('#a33c32'),brake=mat('#ff583c',true),blue=mat('#51aaff',true),amber=mat('#ffbf4f',true),red=mat('#ff5757',true),off=mat('#344b50');
 const wheelGeo=new THREE.CylinderGeometry(1,1,1,10);geometries.add(wheelGeo);
 function box(parent,w,h,d,m,x,y,z){const g=new THREE.BoxGeometry(w,h,d);geometries.add(g);const o=new THREE.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;}
 function template(type,color,lod){
  const key=type+color+lod;if(templates.has(key))return templates.get(key);
  const p=TRAFFIC_TYPES[type]||TRAFFIC_TYPES.sedan,L=p.length,W=p.width,H=p.height,large=['bus','truck','van','ambulance'].includes(type),root=new THREE.Group(),paint=mat(color);
  box(root,W,large?.76:.52,L,paint,0,large?.95:.80,0);
  if(type==='bus'){box(root,W-.05,H-1.1,L-.12,paint,0,(H+1.1)/2,0);box(root,W+.012,.66,L*.83,glass,0,H-1.02,0);}
  else if(type==='truck'){box(root,W-.08,H-1.1,L*.62,mat('#c3c4aa'),0,(H+1.1)/2,L*.16);box(root,W-.03,1.65,L*.32,paint,0,1.94,-L*.33);box(root,W+.01,.55,.05,glass,0,2.51,-L*.492);}
  else if(large){box(root,W-.06,H-1.15,L-.13,paint,0,(H+1.15)/2,0);box(root,W+.01,.55,L*.32,glass,0,H-.63,-L*.30);}
  else{box(root,W-.12,.48,type==='pickup'?L*.40:L*.49,glass,0,1.31,type==='pickup'?-L*.17:0);box(root,W-.06,.12,type==='pickup'?L*.40:L*.49,paint,0,1.61,type==='pickup'?-L*.17:0);}
  if(lod==='near'){
   box(root,W*.98,.13,.12,metal,0,.53,-L/2);box(root,W*.98,.13,.12,metal,0,.53,L/2);
   for(const x of [-W*.34,W*.34])box(root,.30,.15,.05,head,x,large?1.05:.83,-L/2-.025);
   if(type==='ambulance'||type==='patrol'){box(root,W+.015,.20,L*.65,mat(type==='ambulance'?'#b54a48':'#415e82'),0,large?1.55:1.06,.1);}
  }
  if(lod==='far'){
   const axles=type==='bus'||type==='truck'?[-.34,.29,.40]:[-.32,.32],radius=['bus','truck'].includes(type)?.48:.36;
   for(const z of axles)for(const x of [-W/2,W/2]){const g=wheelGeo.clone();geometries.add(g);const wheel=new THREE.Mesh(g,rubber);wheel.position.set(x,radius+.03,z*L);wheel.rotation.z=Math.PI/2;wheel.scale.set(radius,.22,radius);root.add(wheel);}
  }
  // Collect only the merged results; mergeStatic disposes its source box geometry.
  const original=new Set();root.traverse(o=>{if(o.geometry)original.add(o.geometry)});mergeStatic(root);for(const g of original)geometries.delete(g);root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);o.castShadow=false;});
  templates.set(key,root);return root;
 }
 function create(car,i){
  const type=car.type||'sedan',p=TRAFFIC_TYPES[type],color=type==='ambulance'?'#e9ece2':type==='patrol'?'#dbe3dd':COLORS[i%COLORS.length],root=new THREE.Group(),near=template(type,color,'near').clone(true),far=template(type,color,'far').clone(true),detail=new THREE.Group(),wheels=[],rear=[],signals=[],beacons=[];
  root.name='traffic-'+type;root.add(near,far,detail);
  const axles=type==='bus'||type==='truck'?[-.34,.29,.40]:[-.32,.32],radius=['bus','truck'].includes(type)?.48:.36;
  for(const z of axles)for(const x of [-p.width/2,p.width/2]){const pivot=new THREE.Group();pivot.position.set(x,radius+.03,z*p.length);const wheel=new THREE.Mesh(wheelGeo,rubber);wheel.rotation.z=Math.PI/2;wheel.scale.set(radius,.22,radius);pivot.add(wheel);detail.add(pivot);wheels.push(pivot);}
  // Far wheels are included in the shared merged template.
  for(const x of [-p.width*.34,p.width*.34]){rear.push(box(detail,.28,.15,.045,tail,x,p.height>2?1.03:.84,p.length/2+.03));signals.push(box(detail,.10,.12,.05,off,x+(x<0?-.18:.18),p.height>2?1.03:.84,p.length/2+.04));}
  if(['ambulance','patrol'].includes(type))for(const x of [-.43,.43])beacons.push(box(detail,.45,.12,.27,off,x,p.height+.065,0));
  let last='';return {mesh:root,update(car,distance,quality,slow,night,dt,time){
   const lod=trafficLod(distance,quality,slow);root.visible=lod!=='hidden';if(lod!==last){near.visible=detail.visible=lod==='near';far.visible=lod==='far';last=lod;}if(lod!=='near')return;
   for(const w of wheels)w.rotation.x-=Math.abs(car.speed)*dt/radius;
   for(const lamp of rear)lamp.material=car.braking?brake:night?red:tail;
   const flash=Math.floor(time*3)%2===0;signals.forEach((m,j)=>m.material=flash&&car.indicator===(j===0?-1:1)?amber:off);
   beacons.forEach((m,j)=>m.material=Math.floor(time*6+j)%2?blue:red);
  }};
 }
 return {create,dispose(){for(const g of geometries)g.dispose();for(const m of materials.values())m.dispose();geometries.clear();materials.clear();templates.clear();},get templateCount(){return templates.size;}};
}
export function createIncidentScene(parent,incident,route){
 if(!incident)return null;const root=new THREE.Group(),geometry=new THREE.BoxGeometry(1,1,1),materials=new Map(),batches=new Map(),dummy=new THREE.Object3D();
 root.name='road-incident-'+incident.kind;root.visible=false;
 function part(s,x,y,w,h,d,color,lit=false){const key=color+lit;let m=materials.get(key);if(!m){m=lit?new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color,roughness:.85});materials.set(key,m);batches.set(m,[]);}
 dummy.position.set(roadCenter(s,route)+x,roadElevation(s,route)+y,-s);dummy.rotation.set(0,-Math.atan(roadSlope(s,route)),0);dummy.scale.set(w,h,d);dummy.updateMatrix();batches.get(m).push(dummy.matrix.clone());}
 const side=incident.side,s=incident.s;
 // Shoulder only: main lanes remain physically clear.
 for(let j=-3;j<=3;j++){const d=s+j*6;part(d,side*8.8,.19,.42,.38,.42,'#e69343');part(d,side*8.8,.44,.24,.14,.24,'#f6e8cc',true);}
 part(s,side*11,.92,2.1,1.25,5.7,incident.kind==='works'?'#c6a457':'#d3d2c3');part(s-1.4,side*11,1.81,1.95,.76,2.2,'#57777b');part(s,side*11,2.28,1.1,.15,.3,'#f0ac44',true);
 if(incident.kind==='breakdown'){part(s+10,side*11,.82,1.9,.68,4.2,'#58748a');part(s+10,side*11,1.4,1.68,.48,2.2,'#405558');}
 else for(let i=0;i<4;i++)part(s+10+i*2.6,side*10.8,.44,2.2,.88,1.15,'#909b94');
 for(const [m,list] of batches){const o=new THREE.InstancedMesh(geometry,m,list.length);list.forEach((matrix,i)=>o.setMatrixAt(i,matrix));o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();root.add(o);}
 parent.add(root);return {root,update(){root.visible=incident.active;},dispose(){root.removeFromParent();root.traverse(o=>{if(o.isInstancedMesh)o.dispose()});geometry.dispose();materials.forEach(m=>m.dispose());}};
}
