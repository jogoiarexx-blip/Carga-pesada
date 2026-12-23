import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {VEHICLES} from '../src/fleet.mjs';
import {buildTruck,disposeTruck} from '../src/truck-model.mjs';
import {disposeFleetTextures} from '../src/texture-manager.mjs';
import {setTruckDetail} from '../src/truck-surfaces.mjs';
import {createWorkshopScene,updateWorkshopCameraOcclusion} from '../src/workshop-scene.mjs';

test('seis modelos e todas as carrocerias usam as mesmas máscaras, com UVs válidos',()=>{
 const maps=new Map();
 for(const vehicle of VEHICLES)for(const body of vehicle.bodyOptions){
  const truck=buildTruck(vehicle,vehicle.color,body);
  const seen=new Set();
  truck.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const mat=mesh.material,texture=mat.map||mat.roughnessMap;
   if(!texture)return;
   const {position,uv,color}=mesh.geometry.attributes;
   assert.equal(uv.count,position.count);
   assert.ok(uv.array.every(Number.isFinite));
   if(mat.userData.truckRole==='paint')assert.equal(color.count,position.count);
   assert.equal(texture.generateMipmaps,true);
   if(maps.has(texture.name))assert.equal(maps.get(texture.name),texture);
   maps.set(texture.name,texture);
   seen.add(texture.name);
  });
  for(const part of ['tire','paint','chrome','brushed','glass','radiator','lens','panel']){
   assert.ok(seen.has('truck/'+part),vehicle.name+' / '+part);
  }
  assert.equal(seen.has('truck/tarp'),body==='tarp_trailer');
  disposeTruck(truck);
 }
 const bytes=[...maps.values()].reduce((sum,t)=>sum+t.image.data.byteLength,0);
 assert.ok(bytes<=400*1024,'máscaras acima de 400 KiB antes dos mipmaps');
});

test('sair do festival preserva superfícies da frota e solta mapas particulares',()=>{
 const a=buildTruck(VEHICLES[0],'#122335'),b=buildTruck(VEHICLES[1],'#efac12');
 const paint=a.userData.paint,glass=a.userData.materials.glass.map;
 let shared=0,privateCount=0;
 glass.addEventListener('dispose',()=>shared++);
 const own=new THREE.Texture();
 own.addEventListener('dispose',()=>privateCount++);
 a.add(new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({map:own})));
 paint.color.set('#aa3433');
 assert.equal(b.userData.paint.color.getHexString(),'efac12');
 disposeTruck(a);
 assert.equal(privateCount,1);
 assert.equal(b.userData.materials.glass.map,glass);
 assert.equal(shared,0);
 disposeTruck(b);
 assert.equal(shared,0);
 disposeFleetTextures();disposeFleetTextures();
 assert.equal(shared,1);
});

test('qualidade alta reutiliza imagens para relevo e a econômica o desliga',()=>{
 const v=VEHICLES.find(v=>v.bodyOptions.includes('tarp_trailer'));
 const truck=buildTruck(v,v.color,'tarp_trailer','high');
 const {rubber,cargo,tarp,lamp}=truck.userData.materials;
 for(const m of [rubber,cargo,tarp,lamp]){
  assert.ok(m.map);
  assert.equal(m.bumpMap,m.map);
 }
 setTruckDetail(truck,'eco');
 for(const m of [rubber,cargo,tarp,lamp])assert.equal(m.bumpMap,null);
 setTruckDetail(truck,'high');
 assert.equal(tarp.bumpMap,tarp.map);
 disposeTruck(truck);
});

test('a vista da carreta omite só o poste em primeiro plano e restaura todas as peças',()=>{
 const root=createWorkshopScene();
 const batches=root.userData.postBatches;
 const counts=batches.map(b=>b.mesh.count);
 assert.equal(counts.length,3);
 updateWorkshopCameraOcclusion(root,{x:18,z:-24});
 for(const [i,{mesh}] of batches.entries()){
  assert.equal(mesh.count,counts[i]-1);
  const m=new THREE.Matrix4();
  for(let j=0;j<mesh.count;j++){
   mesh.getMatrixAt(j,m);
   assert.ok(Math.abs(m.elements[12]-10.5)>.6||Math.abs(m.elements[14]+9.2)>.6);
  }
 }
 updateWorkshopCameraOcclusion(root,{x:0,z:-24});
 assert.deepEqual(batches.map(b=>b.mesh.count),counts);
});
