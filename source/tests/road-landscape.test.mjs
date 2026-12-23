import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {ROUTES,roadCenter,roadElevation} from '../src/routes.mjs';
import {EXPANSION_ROUTES,SECTOR_LENGTH,sectorExtent} from '../src/santa-brava.mjs';
import {buildLandscape,prepareLandscape,disposeLandscape} from '../src/road-landscape.mjs';
import {createRoadStream} from '../src/road-stream.mjs';
import {sceneryPlan} from '../src/road-scenery.mjs';
import {skyManager} from '../src/texture-manager.mjs';

const routes=[...Object.values(ROUTES),...Object.values(EXPANSION_ROUTES)];
const materials=()=>Object.fromEntries(['road','stripe','grass','shoulder','lamp','bark','leaf','metal'].map(k=>[k,new THREE.MeshStandardMaterial()]));
const sign=()=>new THREE.Mesh(new THREE.PlaneGeometry(7,2),new THREE.MeshBasicMaterial({map:new THREE.Texture()}));
const point=(attribute,i)=>new THREE.Vector3().fromBufferAttribute(attribute,i);

test('pista de 14 m, terreno e UVs sem degraus entre setores das oito rotas',()=>{
 const mats=materials();prepareLandscape(mats);
 for(const route of routes){
  let last;
  for(let i=-1;i*SECTOR_LENGTH<route.length+150;i++){
   const group=new THREE.Group(),[start,end]=sectorExtent(i,route.length);
   buildLandscape(group,route,mats,start,end,'balanced');
   const asphalt=group.getObjectByName('asphalt').geometry.attributes;
   const rows=(end-start)/12+1;
   assert.equal(asphalt.position.count,rows*2);
   for(let row=0;row<rows;row++){
    const a=point(asphalt.position,2*row),b=point(asphalt.position,2*row+1),s=start+row*12;
    assert.ok(Math.abs(a.distanceTo(b)-14)<.0005);
    const center=a.lerp(b,.5);
    assert.ok(Math.abs(center.x-roadCenter(s,route))<.0001);
    assert.ok(Math.abs(center.y-roadElevation(s,route)-.095)<.0001);
    assert.ok(Math.abs(center.z+s)<.0005);
   }
   const next={};
   for(const name of ['asphalt','terrain']){
    const geo=group.getObjectByName(name).geometry;
    for(const [key,attr] of Object.entries(geo.attributes)){
     assert.ok(attr.array.every(Number.isFinite));
     if(key==='normal')continue;
     const n=attr.array.length/rows;
     if(last)assert.deepEqual(attr.array.slice(0,n),last[name+key]);
     next[name+key]=attr.array.slice(-n);
    }
   }
   last=next;group.children.forEach(m=>m.geometry.dispose());
  }
 }
 disposeLandscape(mats);
});

test('as oito rotas reutilizam duas texturas, preservam pontos de referência e liberam os setores',()=>{
 const mats=materials();prepareLandscape(mats);
 const maps=[mats.road.map,mats.land.map];
 let freed=0;
 for(const texture of maps){
  texture.addEventListener('dispose',()=>freed++);
  assert.equal(texture.generateMipmaps,true);
  assert.equal(texture.wrapS,THREE.RepeatWrapping);
 }
 assert.equal(maps.reduce((n,t)=>n+t.image.data.byteLength,0),128*1024);
 for(const route of routes){
  prepareLandscape(mats);
  const scene=new THREE.Group(),stream=createRoadStream(scene,route,mats,sign);
  const visited=new Set();
  let released=0;
  stream.update(0);
  const first=scene.getObjectByName('sb-sector-0');
  const canopy=first.getObjectByName('crowns');
  canopy.geometry.addEventListener('dispose',()=>released++);
  const initial=canopy.instanceMatrix.array.slice();
  for(let s=0;s<route.length;s+=SECTOR_LENGTH){
   stream.update(s);
   assert.ok(stream.size<=6);
   assert.equal(stream.size,scene.children.length);
   scene.traverse(o=>{
    if(o.userData.landmark)visited.add(o.userData.landmark.label);
    if(o.name==='crowns'||o.name==='terrain')assert.equal(o.material.map,maps[1]);
    if(o.name==='asphalt')assert.equal(o.material.map,maps[0]);
    if(o.isInstancedMesh)assert.ok(Number.isFinite(o.boundingSphere.radius));
   });
  }
  assert.equal(first.parent,null);
  assert.deepEqual(visited,new Set(sceneryPlan(route).map(p=>p.label)));
  stream.update(0);
  assert.deepEqual(scene.getObjectByName('sb-sector-0').getObjectByName('crowns').instanceMatrix.array,initial);
  assert.equal(released,0);
  stream.dispose();
  assert.equal(released,1);assert.equal(freed,0);assert.equal(scene.children.length,0);
 }
 disposeLandscape(mats);disposeLandscape(mats);
 assert.equal(freed,2);
});

test('WebGL reduz detalhes distantes e restaura a vegetação sem recarregar instâncias',()=>{
 const mats=materials();prepareLandscape(mats);
 for(const quality of ['balanced','eco']){
  const root=new THREE.Group(),stream=createRoadStream(root,ROUTES.ipes,mats,sign,()=>{},quality);
  stream.update(0);
  const crown=root.getObjectByName('sb-sector-2').getObjectByName('crowns');
  const small=crown.geometry.attributes.position.count,buffer=crown.instanceMatrix,far=crown.count;
  stream.update(260);
  assert.equal(crown.instanceMatrix,buffer);
  assert.equal(crown.count,buffer.count);
  assert.equal(crown.count>far,quality!=='eco');
  assert.equal(crown.castShadow,quality!=='eco');
  assert.ok(small<crown.geometry.attributes.position.count);
  stream.update(0);
  assert.equal(crown.count,far);assert.equal(crown.castShadow,false);
  stream.dispose();
 }
 disposeLandscape(mats);
});

test('margens deixam a superfície da água visível nas pontes',()=>{
 const mats=materials();prepareLandscape(mats);
 const group=new THREE.Group();
 buildLandscape(group,ROUTES.ipes,mats,600,624,'balanced');
 const pos=group.getObjectByName('terrain').geometry.attributes.position;
 const low=[];
 for(let i=0;i<pos.count;i++)if(pos.getY(i)<-.13)low.push(pos.getX(i)-roadCenter(612,ROUTES.ipes));
 assert.ok(low.some(x=>x>10)&&low.some(x=>x< -10));
 disposeLandscape(mats);
});

test('céu preserva proporções e dispensa cópias reduzidas ao redimensionar',()=>{
 const scene={},texture=new THREE.Texture(),manager=skyManager({load:()=>texture},scene,'https://example.com/');
 manager.show('ipes',false,null);
 assert.equal(texture.generateMipmaps,false);assert.equal(texture.colorSpace,THREE.SRGBColorSpace);
 for(const aspect of [16/9,9/16,3]){
  manager.fit(aspect);
  assert.ok(Math.abs(texture.repeat.x/texture.repeat.y*(1600/700)-aspect)<1e-7);
  assert.equal(scene.background,texture);
 }
 manager.clear();
});
