// Resident sectors are bounded; road batches share materials, never a global mesh.
import * as THREE from './vendor/three.module.js';
import {roadCenter,roadElevation,roadSlope,roadGrade} from './routes.mjs';
import {buildScenery,sceneryClearance} from './road-scenery.mjs';
import {sectorWindow,sectorExtent,SECTOR_LENGTH} from './santa-brava.mjs';
const STEP=12;
function rng(seed){let n=seed>>>0;return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);}
export function pitchAt(s,route){return Math.atan2(roadGrade(s,route),Math.hypot(1,roadSlope(s,route)));}
export function createRoadStream(environment,route,mats,textSign,onEvict=()=>{},quality='balanced'){
 const resident=new Map(),shared=new Set(Object.values(mats)),point=s=>new THREE.Vector3(roadCenter(s,route),roadElevation(s,route),-s);
 function build(index){
  const root=new THREE.Group();root.name='sb-sector-'+index;
  const [start,end]=sectorExtent(index,route.length),random=rng(route.seed+index*7919),groups=new Map(),dummy=new THREE.Object3D();
  function add(material,p,w,h,d,yaw,pitch,layer){
   const key=layer+':'+material.uuid;let batch=groups.get(key);
   if(!batch){batch={material,layer,matrices:[]};groups.set(key,batch);}
   dummy.position.copy(p);dummy.rotation.set(pitch,yaw,0,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix();batch.matrices.push(dummy.matrix.clone());
  }
  for(let s=start;s<end;s+=STEP){
   const a=point(s),b=point(s+STEP),mid=a.clone().add(b).multiplyScalar(.5),dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
   const yaw=-Math.atan2(dx,-dz),pitch=Math.atan2(dy,Math.hypot(dx,dz)),len=a.distanceTo(b)+.65;
   const normal=new THREE.Vector3(1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
   const up=new THREE.Vector3(0,1,0).applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));
   function part(material,offset,height,w,h,d,layer){add(material,mid.clone().addScaledVector(normal,offset).addScaledVector(up,height),w,h,d,yaw,pitch,layer);}
   const bank=Math.max(1,mid.y+1);
   part(mats.grass,0,-.12-bank/2,150,bank,len,-1);
   part(mats.shoulder,0,0,19,.1,len,0);part(mats.road,0,.035,14,.12,len,1);
   for(const offset of [-6.7,6.7])part(mats.stripe,offset,.11,.14,.02,len,2);
   part(mats.stripe,0,.11,.14,.02,4,2);
   if(Math.round(s/STEP)%6===0)for(const side of [-1,1]){
    part(mats.stripe,side*8.5,.5,.2,1.1,.2,3);part(mats.lamp,side*8.5,.9,.23,.15,.24,3);
   }
  }
  const unit=new THREE.BoxGeometry(1,1,1);
  for(const {material,layer,matrices} of groups.values()){
   const batch=new THREE.InstancedMesh(unit,material,matrices.length);matrices.forEach((m,i)=>batch.setMatrixAt(i,m));
   batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();batch.receiveShadow=true;batch.userData.ground=layer<3;batch.userData.groundLayer=layer;root.add(batch);
  }
  const trees=[];
  for(let i=0;i<(quality==='eco'?20:32);i++){const s=start+random()*(end-start),offset=(random()<.5?-1:1)*(15+random()*53),h=4+random()*8;if(sceneryClearance(s,offset,route))trees.push({s,offset,h,angle:random()*6.28});}
  for(const [geo,material,trunk] of [[new THREE.ConeGeometry(1,1,6),mats.leaf,false],[new THREE.CylinderGeometry(.18,.3,1,5),mats.bark,true]]){
   const batch=new THREE.InstancedMesh(geo,material,trees.length);
   trees.forEach(({s,offset,h,angle},i)=>{dummy.position.set(roadCenter(s,route)+offset,roadElevation(s,route)+(trunk?h*.18:h*.63),-s);dummy.rotation.set(0,angle,0);dummy.scale.set(trunk?1:h*.35,trunk?h*.5:h,trunk?1:h*.35);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);});
   batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();root.add(batch);
  }
  // Farther crowns share a low-poly batch; foliage variation uses per-instance tint.
  const crowns=root.children.find(o=>o.isInstancedMesh&&o.material===mats.leaf);if(crowns){const tint=new THREE.Color();trees.forEach((_,i)=>crowns.setColorAt(i,tint.setHSL(.19+(i%5)*.016,.20,.78+(i%3)*.08)));if(crowns.instanceColor)crowns.instanceColor.needsUpdate=true;}
  // Small foreground shrubs are visible only in nearby sectors, and omitted in Eco.
  if(quality!=='eco'){
   const geo=new THREE.IcosahedronGeometry(1,0),batch=new THREE.InstancedMesh(geo,mats.leaf,12);
   for(let i=0;i<12;i++){const s=start+(i+.5)*(end-start)/12,offset=(i%2?1:-1)*(12+random()*5);dummy.position.set(roadCenter(s,route)+offset,roadElevation(s,route)+.55,-s);dummy.rotation.set(0,random()*6.28,0);dummy.scale.set(.8,.65,.85);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);}
   batch.instanceMatrix.needsUpdate=true;batch.computeBoundingSphere();batch.userData.nearDetail=true;root.add(batch);
  }
  const landmarks=route.landmarks.filter(p=>p[1]>=start&&p[1]<end);
  if(landmarks.length)root.add(buildScenery({...route,landmarks},textSign));
  for(const [s,label] of route.signs.filter(p=>p[0]>=start&&p[0]<end)){
   const sign=new THREE.Group();sign.position.copy(point(s));sign.position.x+=11;sign.rotation.y=-Math.atan(roadSlope(s,route));
   const post=new THREE.Mesh(new THREE.BoxGeometry(.22,4,.22),mats.metal);post.position.y=2;sign.add(post);
   const face=textSign(label);face.position.y=4.1;sign.add(face);root.add(sign);
  }
  environment.add(root);return root;
 }
 function evict(index){
  const root=resident.get(index);if(!root)return;
  const geometries=new Set(),materials=new Set(),textures=new Set();
  root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])if(!shared.has(m)){materials.add(m);if(m.map)textures.add(m.map);}if(o.isInstancedMesh)o.dispose();});
  environment.remove(root);geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());resident.delete(index);onEvict();
 }
 let previous=-Infinity;
 return {update(s){const current=Math.floor(s/SECTOR_LENGTH);if(current===previous)return;previous=current;const wanted=new Set(sectorWindow(s,route.length));for(const i of resident.keys())if(!wanted.has(i))evict(i);for(const i of wanted)if(!resident.has(i))resident.set(i,build(i));for(const [i,root] of resident)for(const o of root.children)if(o.userData.nearDetail)o.visible=Math.abs(i-current)<=1;},dispose(){for(const i of [...resident.keys()])evict(i);previous=-Infinity;},get size(){return resident.size;}};
}
