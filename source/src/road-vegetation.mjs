import * as THREE from './vendor/three.module.js';
import {landscapePoint} from './road-landscape.mjs';
import {sceneryPlan} from './road-scenery.mjs';
import {infrastructure} from './route-upgrades.mjs';

export function treeGeometry(){
 const crown=new THREE.IcosahedronGeometry(1,0);
 const distant=new THREE.OctahedronGeometry(1,0);
 distant.setAttribute('color',new THREE.Float32BufferAttribute(
  Array.from(distant.attributes.position.array,(_,i)=>.72+.2*distant.attributes.position.getY(Math.floor(i/3))),3));
 const {position}=crown.attributes,shades=new Float32Array(position.count*3);
 for(let i=0;i<position.count;i++){
  const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
  const lobe=1+.12*Math.sin(7*x+5*y-2*z);
  position.setXYZ(i,x*lobe,y+.08*Math.sin(7*z+3*x),z*lobe);
  shades.fill(.72+.28*y,i*3,i*3+3);
 }
 crown.setAttribute('color',new THREE.BufferAttribute(shades,3));crown.computeVertexNormals();
 return {crown,distant,trunk:new THREE.CylinderGeometry(.17,.32,1,5,1,true)};
}

export function plantSector(root,route,mats,geometry,start,end,random,quality){
 const region=route.baseId||route.id,eco=quality==='eco';
 const density={ipes:34,porto:22,vale:31,circuito:27}[region];
 const trees=Math.round(density*(eco?.58:1)*(end-start)/240);
 const landmarks=sceneryPlan(route),features=infrastructure(route);
 const clear=(s,x)=>landmarks.every(p=>Math.abs(s-p.s)>p.halfLength+12||Math.abs(x-p.x)>25)
  &&features.every(p=>{
   const d=Math.abs(s-p.s);
   if(p.kind==='bridge')return d>p.length/2+18;
   if(p.kind==='tunnel')return d>p.length/2+10||Math.abs(x)>32;
   if(p.kind==='viaduct')return d>p.length/2+12||Math.abs(x)>19;
   const side=p.kind==='shop'?-1:1;
   const nearSign=Math.abs(s-(p.s-60))<11&&Math.abs(x-side*14)<10;
   return !nearSign&&(d>26||Math.abs(x-side*33)>23);
  })
  &&(route.id!=='porto'||s<1016||s>2270||Math.abs(x)>62||Math.abs(x)<17)
  &&(route.profile||Math.abs(s+35)>20||Math.abs(x+19)>15);
 const crowns=[],trunks=[],shrubs=[],dummy=new THREE.Object3D(),base=new THREE.Color(route.leaf);
 function place(target,s,x,y,w,h,d,angle,tint){
  dummy.position.fromArray(landscapePoint(route,s,x,y));
  dummy.rotation.set(0,angle,0);dummy.scale.set(w,h,d);dummy.updateMatrix();
  target.push({matrix:dummy.matrix.clone(),tint});
 }
 for(let i=0;i<trees;i++){
  const s=start+random()*(end-start),side=random()<.5?-1:1;
  const x=side*(14+random()*53),h=4+random()*9,angle=random()*Math.PI*2;
  if(!clear(s,x))continue;
  const radius=h*(.28+.105*random()),tint=base.clone().multiplyScalar(.75+random()*.97);
  // Flowering ipês cluster along the rural roads.
  if(region==='ipes'&&random()<.24)tint.set(random()<.75?'#e5ab32':'#c674a1');
  const scale=.52+h*.05;
  if(mats.land)trunks.push({position:landscapePoint(route,s,x,-.35),scale,height:h*.56});
  else place(trunks,s,x,h*.24-.18,scale,h*.54,scale,angle);
  place(crowns,s,x,h*.7,radius,h*.36,radius*.92,angle,tint);
  if(!eco&&h>7.5){
   place(shrubs,s,x+radius*.62,h*.6,radius*.69,h*.23,radius*.78,-angle,tint.clone().multiplyScalar(.88));
  }
 }
 if(!eco){
  for(let s=start+5;s<end;s+=14){
   const x=(random()<.5?-1:1)*(11.7+random()*3.9);
   if(!clear(s,x))continue;
   const size=.45+random()*.7;
   place(shrubs,s,x,size*.35,size*1.35,size*.74,size,random()*6,base.clone().multiplyScalar(1+random()*.72));
  }
 }
 function batch(name,geo,material,items){
  if(!items.length)return;
  const mesh=new THREE.InstancedMesh(geo,material,items.length);
  mesh.name=name;
  mesh.userData.nearDetail=name==='shrubs';
  items.forEach(({matrix,tint},i)=>{mesh.setMatrixAt(i,matrix);if(tint&&mats.land)mesh.setColorAt(i,tint);});
  mesh.computeBoundingSphere();root.add(mesh);return mesh;
 }
 if(mats.land){
  // The instance buffer ends with near-only foliage. Change the submitted
  // count on sector transitions instead of issuing another draw per sector.
  const foliage=batch('crowns',geometry.crown,mats.leaf,crowns.concat(shrubs));
  if(foliage)foliage.userData.distantCount=crowns.length;
 }else{
  batch('crowns',geometry.crown,mats.leaf,crowns);
  batch('shrubs',geometry.crown,mats.leaf,shrubs);
  batch('trunks',geometry.trunk,mats.bark,trunks);
 }
 return trunks;
}
