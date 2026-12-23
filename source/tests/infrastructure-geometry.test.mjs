import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {ROUTES,roadElevation,roadCenter} from '../src/routes.mjs';
import {EXPANSION_ROUTES} from '../src/santa-brava.mjs';
import {infrastructure,createInfrastructureStream,tunnelCamera,tunnelShade} from '../src/route-upgrades.mjs';
import {createRoadStream} from '../src/road-stream.mjs';
import {prepareLandscape,disposeLandscape} from '../src/road-landscape.mjs';
import {clipStructure} from '../src/compat.js';

const routes=[...Object.values(ROUTES),...Object.values(EXPANSION_ROUTES)];
const sign=(_label,w,h)=>new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:new THREE.Texture()}));

test('as duas câmeras externas permanecem sob os seis túneis, inclusive nas curvas e na ré',()=>{
 let visited=0;
 for(const route of routes){
  const tunnel=infrastructure(route).find(p=>p.kind==='tunnel');
  if(!tunnel){
   const pose={x:15,y:12,z:-22};assert.deepEqual(tunnelCamera({...pose},route),pose);continue;
  }
  visited++;
  const a=tunnel.s-tunnel.length/2,b=a+tunnel.length;
  for(const direction of [1,-1])for(const height of [7,12])for(const shift of [-12,3,19]){
   let previous;
   for(let step=-50;step<=tunnel.length+50;step++){
    const s=direction>0?a+step:b-step,x=roadCenter(s,route),y=roadElevation(s,route);
    const pose=tunnelCamera({x:x+shift,y:y+height,z:-s},route);
    assert.equal(pose.z,-s);
    if(previous)assert.ok(Math.abs(previous.y-pose.y)<.4);
    previous=pose;
    if(s>=a&&s<=b){
     assert.ok(pose.y-y<=5.851);
     assert.ok(Math.abs(pose.x-x)<7.201);
    }
    if(s<=a-48||s>=b+48)assert.equal(pose.y,y+height);
   }
  }
  const p={x:roadCenter(a,route),y:roadElevation(a,route)+3.25,z:-a};
  assert.deepEqual(tunnelCamera({...p},route),p);
  assert.deepEqual([a-2,a,a+7.5,a+15,b-15,b-7.5,b,b+2].map(s=>tunnelShade(s,route)),[0,0,.5,1,1,.5,0,0]);
 }
 assert.equal(visited,6);
});

test('24 estruturas usam dois lotes cada, texturas emprestadas e uma placa por nome',()=>{
 const mask=new THREE.Texture();
 let maskDrops=0,visited=0;
 mask.addEventListener('dispose',()=>maskDrops++);
 for(const route of routes){
  const scene=new THREE.Group();
  const stream=createInfrastructureStream(scene,route,'balanced',sign,mask);
  const materials=new Set();let mapDrops=0,materialDrops=0;
  for(const p of infrastructure(route)){
   stream.update(p.s);
   const root=scene.getObjectByName('infra-'+p.kind+'-'+p.s);
   const plates=root.children.filter(o=>o.name==='feature-sign');
   assert.equal(plates.length,p.kind==='tunnel'?2:1);
   assert.equal(new Set(plates.map(o=>o.material.map)).size,1);
   plates[0].material.map.addEventListener('dispose',()=>mapDrops++);
   if(!p.length)assert.ok(Math.abs(plates[0].position.z-60)<6);
   const body=root.children.filter(o=>o.name!=='feature-sign');
   assert.equal(body.length,2);
   assert.equal(root.getObjectByName('structure').material.map,mask);
   assert.ok(root.getObjectByName('reflectors').material.isMeshBasicMaterial);
   for(const mesh of body){
    const {geometry,material}=mesh;
    materials.add(material);
    assert.ok(geometry.boundingSphere.radius<180);
    for(const attr of Object.values(geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
    assert.equal(geometry.attributes.color.count,geometry.attributes.position.count);
    assert.ok(geometry.index.array.every(i=>i<geometry.attributes.position.count));
   }
   visited++;
  }
  assert.equal(materials.size,2);
  for(const m of materials)m.addEventListener('dispose',()=>materialDrops++);
  stream.dispose();stream.dispose();
  assert.equal(scene.children.length,0);
  assert.equal(materialDrops,2);
  assert.equal(mapDrops,3);
 }
 assert.equal(visited,24);assert.equal(maskDrops,0);mask.dispose();
});

test('os quatro rios têm margens livres de vegetação, incluindo a troca de setores',()=>{
 let visited=0;
 for(const route of routes){
  const bridge=infrastructure(route).find(p=>p.kind==='bridge');
  if(!bridge)continue;
  const scene=new THREE.Group(),mats=Object.fromEntries(['road','stripe','grass','shoulder','lamp','bark','leaf','metal'].map(k=>[k,new THREE.MeshStandardMaterial()]));
  prepareLandscape(mats);
  const stream=createRoadStream(scene,route,mats,sign);
  for(const s of [bridge.s-120,bridge.s,bridge.s+100]){
   stream.update(s);
   scene.traverse(o=>{
    if(o.name!=='crowns')return;
    for(let i=0;i<o.count;i++){
     const m=new THREE.Matrix4();o.getMatrixAt(i,m);
     assert.ok(Math.abs(-m.elements[14]-bridge.s)>bridge.length/2,'árvore no rio '+route.id);
    }
   });
  }
  stream.dispose();disposeLandscape(mats);visited++;
 }
 assert.equal(visited,4);
});

test('Canvas recorta faces do teto que atravessam a câmera e conserva as partes visíveis',()=>{
 const projection=new THREE.PerspectiveCamera(52,1.6,.3,650).projectionMatrix;
 for(const [depths,count] of [[[-2,-3,1],4],[[-1,1,2],3],[[1,2,3],0]]){
  const world=depths.map((z,i)=>new THREE.Vector3(i-1,.4,z));
  const points=depths.map(z=>[0,0,z,0]);
  const clipped=clipStructure(points,world,projection,640,400);
  assert.equal(clipped.length,count);
  assert.ok(clipped.every(p=>p.every(Number.isFinite)&&p[2]<=-.3));
 }
});
