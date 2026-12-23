// Resident sectors are bounded. The two road families use the same corridor.
import * as THREE from './vendor/three.module.js';
import {roadCenter,roadElevation,roadSlope,roadGrade} from './routes.mjs';
import {buildScenery,LANDMARKS} from './road-scenery.mjs';
import {sectorWindow,sectorExtent,SECTOR_LENGTH} from './santa-brava.mjs';
import {buildLandscape} from './road-landscape.mjs';
import {treeGeometry,plantSector} from './road-vegetation.mjs';
import {infrastructure} from './route-upgrades.mjs';

const STEP=12;
function rng(seed){let n=seed>>>0;return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);}
export function pitchAt(s,route){return Math.atan2(roadGrade(s,route),Math.hypot(1,roadSlope(s,route)));}
export function createRoadStream(environment,route,mats,textSign,onEvict=()=>{},quality='balanced'){
 const resident=new Map(),shared=new Set(Object.values(mats)),features=infrastructure(route);
 const point=s=>new THREE.Vector3(roadCenter(s,route),roadElevation(s,route),-s);
 const geometry={...treeGeometry(),unit:new THREE.BoxGeometry(1,1,1)};
 const reusable=new Set(Object.values(geometry));
 const detail=quality!=='eco'&&!!mats.land;
 function build(index){
  const root=new THREE.Group();root.name='sb-sector-'+index;
  const [start,end]=sectorExtent(index,route.length),random=rng(route.seed+index*7919);
  const groups=new Map(),dummy=new THREE.Object3D();
  function add(material,p,w,h,d,yaw,pitch,layer,tint){
   const key=layer+':'+material.uuid;
   if(!groups.has(key))groups.set(key,{material,layer,items:[]});
   dummy.position.copy(p);dummy.rotation.set(pitch,yaw,0,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix();
   groups.get(key).items.push({matrix:dummy.matrix.clone(),tint});
  }
  const trunks=plantSector(root,route,mats,geometry,start,end,random,quality);
  if(mats.land)buildLandscape(root,route,mats,start,end,quality,trunks);
  else for(let s=start;s<end;s+=STEP){
   const marker=Math.round(s/STEP)%6===0;
   const a=point(s),b=point(s+STEP),mid=a.clone().add(b).multiplyScalar(.5),dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y;
   const yaw=-Math.atan2(dx,-dz),pitch=Math.atan2(dy,Math.hypot(dx,dz)),len=a.distanceTo(b)+.65;
   const normal=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
   const up=new THREE.Vector3(0,1,0).applyEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));
   function part(material,offset,height,w,h,d,layer,tint){
    add(material,mid.clone().addScaledVector(normal,offset).addScaledVector(up,height),w,h,d,yaw,pitch,layer,tint);
   }
   // The software renderer projects the top quad directly and avoids textured terrain.
   if(route.profile)part(mats.grass,0,mid.y*-.5-.62,150,mid.y+1,len,-1);
   part(mats.shoulder,0,0,19,.1,len,0);part(mats.road,0,.035,14,.12,len,1);
   for(const offset of [-6.7,6.7])part(mats.stripe,offset,.11,.16,.02,len,2);
   part(mats.stripe,0,.11,.19,.02,4,2);
   if(marker&&!features.some(p=>p.length&&Math.abs(s+6-p.s)<=p.length/2+4))for(const side of [-1,1]){
    part(mats.stripe,side*8.5,.5,.2,1.1,.2,3);
    part(mats.lamp,side*8.5,.9,.23,.15,.24,3);
   }
  }
  if(route.id==='circuito'){
   for(let s=50;s<route.length;s+=65)if(s>=start&&s<end){
    const yaw=-Math.atan(roadSlope(s,route));
    for(const side of [-1,1]){
     const p=point(s).add(new THREE.Vector3(side*9.4*Math.cos(yaw),.35,-side*9.4*Math.sin(yaw)));
     add(mats.stripe,p,.4,.7,5,yaw,0,3,s%130?'#ebd7b0':'#ad4334');
    }
   }
  }
  for(const {material,layer,items} of groups.values()){
   const batch=new THREE.InstancedMesh(geometry.unit,material,items.length);
   items.forEach(({matrix,tint},i)=>{batch.setMatrixAt(i,matrix);if(tint)batch.setColorAt(i,new THREE.Color(tint));});
   batch.computeBoundingSphere();batch.receiveShadow=true;batch.userData.ground=layer<3;
   batch.userData.groundLayer=layer;if(layer===3)batch.name='delineators';root.add(batch);
  }
  const landmarks=(route.landmarks||LANDMARKS[route.id]||[]).filter(p=>p[1]>=start&&p[1]<end);
  if(landmarks.length)root.add(buildScenery({...route,landmarks},textSign,mats.land?geometry.unit:null));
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
  root.traverse(o=>{
   if(o.geometry&&!reusable.has(o.geometry))geometries.add(o.geometry);
   for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[]){
    if(!shared.has(m)){materials.add(m);if(m.map)textures.add(m.map);}
   }
   if(o.isInstancedMesh)o.dispose();
  });
  environment.remove(root);
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
  resident.delete(index);onEvict();
 }
 let previous=-Infinity;
 return {
  update(s){
   const current=Math.floor(s/SECTOR_LENGTH);
   if(current===previous)return;
   previous=current;
   const wanted=new Set(sectorWindow(s,route.length));
   for(const i of resident.keys())if(!wanted.has(i))evict(i);
   for(const i of wanted)if(!resident.has(i))resident.set(i,build(i));
   for(const [i,root] of resident)for(const o of root.children){
    const range=Math.abs(i-current);
    if(o.userData.nearDetail){o.visible=range<=1;o.castShadow=detail&&range<=1;}
    if(o.name==='crowns'){
     if(mats.land)o.count=range<=1?o.instanceMatrix.count:o.userData.distantCount;
     o.castShadow=detail&&range<=1;
     o.geometry=range<=1?geometry.crown:geometry.distant;
    }
    if(o.name==='delineators'||o.name==='markings')o.visible=range<=2;
    if(o.name==='trunks'||o.name==='crowns')o.visible=range<=3;
    if(o.name==='terrain'||o.name==='asphalt')o.visible=range<=3;
   }
  },
  dispose(){
   for(const i of [...resident.keys()])evict(i);
   reusable.forEach(g=>g.dispose());reusable.clear();previous=-Infinity;
  },
  get size(){return resident.size;}
 };
}
