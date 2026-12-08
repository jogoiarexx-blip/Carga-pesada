import test from 'node:test';import assert from 'node:assert/strict';
import {EXPANSION_ROUTES,expandedContract,expansionRecordKey,sectorWindow,sectorExtent,regionAt} from '../src/santa-brava.mjs';
import {ROUTES,routeFor,roadCenter,roadElevation,roadGrade} from '../src/routes.mjs';
import {CONTRACTS,freshSave,loadSave,completeContract} from '../src/core.mjs';
import {makeBackup,parseBackup} from '../src/career-backup.mjs';
import {createRoadStream} from '../src/road-stream.mjs';
import * as THREE from '../src/vendor/three.module.js';
test('30 originais preservados e 30 km de corredores, incluindo duelo',()=>{
 assert.equal(CONTRACTS.length,30);assert.equal(Object.keys(ROUTES).length,4);
 assert.ok([...Object.values(ROUTES),...Object.values(EXPANSION_ROUTES)].reduce((s,r)=>s+r.length,0)>=30000);
 for(const c of CONTRACTS){const old=JSON.stringify(c),alt=expandedContract(c);assert.ok(alt);assert.equal(alt.id,c.id);assert.equal(alt.race,c.race);assert.ok(alt.length<=routeFor(alt).length);assert.equal(JSON.stringify(c),old);assert.equal(expandedContract(alt),null);}
});
test('relevo contínuo e janela limitada, inclusive em marcha a ré',()=>{
 for(const r of Object.values(ROUTES))assert.equal(roadElevation(900,r),0);
 for(const r of Object.values(EXPANSION_ROUTES))for(let s=0;s<r.length;s+=23){
  assert.ok(Number.isFinite(roadCenter(s,r)));assert.ok(Math.abs(roadGrade(s,r))<.08);
  assert.ok(Math.abs(roadElevation(s+.01,r)-roadElevation(s,r))<.001);
  const ids=sectorWindow(s,r.length);assert.ok(ids.length<=6);assert.ok(ids.some(i=>{const [a,b]=sectorExtent(i,r.length);return s>=a&&s<b;}));assert.ok(regionAt(s,r));
 }
});
test('recordes separados, bônus de história único e backup compatível',()=>{
 const s=freshSave(),c=CONTRACTS[0],alt=expandedContract(c),stats={cargo:100,healthLost:0,elapsed:90,fuelUsed:1};
 const first=completeContract(s,c,stats);assert.ok(first.success);const medal=s.medals.m01;
 const next=completeContract(s,alt,{...stats,elapsed:250});assert.ok(next.success);assert.equal(next.bonus,0);assert.equal(s.best.m01,90);assert.equal(s.medals.m01,medal);
 const key=expansionRecordKey(alt);assert.equal(s.expansionBest[key],250);
 assert.equal(loadSave(JSON.stringify(s)).expansionBest[key],250);assert.equal(parseBackup(JSON.stringify(makeBackup(s,{}))).save.expansionBest[key],250);
});
test('stream cria, descarta e recria setores sem destruir material compartilhado',()=>{
 const scene=new THREE.Group(),mats=Object.fromEntries(['grass','shoulder','road','stripe','lamp','leaf','bark','metal'].map(k=>[k,new THREE.MeshStandardMaterial()]));let disposed=0;mats.road.addEventListener('dispose',()=>disposed++);
 const r=EXPANSION_ROUTES.sb_ipes,stream=createRoadStream(scene,r,mats,()=>new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial()));
 for(const s of [0,240,1440,3500,4480,300,0]){stream.update(s);assert.ok(stream.size<=6);assert.equal(scene.children.length,stream.size);scene.traverse(o=>{if(o.isInstancedMesh)assert.ok(Number.isFinite(o.boundingSphere.radius));});}
 stream.dispose();assert.equal(scene.children.length,0);assert.equal(disposed,0);
});
