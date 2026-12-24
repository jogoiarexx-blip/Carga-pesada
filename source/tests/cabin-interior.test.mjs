import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {VEHICLES} from '../src/fleet.mjs';
import {createCockpit,cockpitLayout} from '../src/cockpit.mjs';
import {WIDTH,HEIGHT,digitDisplay,tiles} from '../src/cabin-atlas.mjs';
import {createCabinMirrors} from '../src/cabin-mirrors.mjs';
import {onGlass,wiperAngle} from '../src/drive-weather.mjs';
import {truckSurface} from '../src/truck-surfaces.mjs';

test('all six interiors keep moving parts independent within the mesh budget',()=>{
 const variants=new Set();
 for(const truck of VEHICLES){
  const rig=createCockpit(truck),layout=cockpitLayout(truck);
  variants.add(layout.badge);
  let count=0,triangles=0;
  rig.root.traverse(o=>{
   if(!o.isMesh)return;
   count++;triangles+=(o.geometry.index||o.geometry.attributes.position).count/3;
   assert.equal(o.castShadow,false);
   assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
  });
  assert.ok(count<=36&&triangles<=1400,truck.id);
  assert.ok(rig.root.getObjectByName('velocidade e marcha').userData.dynamic);
  assert.ok(rig.root.getObjectByName('rádio da cabine'));
  assert.ok(rig.root.getObjectByName('nível de combustível').userData.dynamic);
  rig.dispose();
 }
 assert.equal(variants.size,6);
});

test('all regions fit a single sub-MiB sheet and have no overlap',()=>{
 assert.ok(WIDTH*HEIGHT*4<1024**2);
 const rects=Object.values(tiles).filter(Array.isArray);
 for(let i=0;i<6;i++)rects.push(tiles.badge(i));
 for(const c of '0123456789NR')rects.push(tiles.digit(c));
 for(const [index,[x,y,w,h]] of rects.entries()){
  assert.ok(x>=0&&y>=0&&x+w<=WIDTH&&y+h<=HEIGHT);
  for(const [a,b,c,d] of rects.slice(index+1))assert.ok(x+w<=a||a+c<=x||y+h<=b||b+d<=y);
 }
});

test('digital speed and gear use stable buffers and only update UVs when the readout changes',()=>{
 const display=digitDisplay(new THREE.MeshBasicMaterial());
 const {position,uv}=display.mesh.geometry.attributes,version=uv.version;
 const vertices=position.array.slice(),coords=uv.array;
 display.set(.3,'N');assert.equal(uv.version,version);
 display.set(119.8,'6');assert.equal(uv.version,version+1);
 function expectGlyph(i,c){assert.equal(Math.round(uv.getX(i*4)*WIDTH),tiles.digit(c)[0]+1);}
 expectGlyph(0,'1');expectGlyph(1,'2');expectGlyph(2,'0');expectGlyph(3,'6');
 display.set(120.2,'6');assert.equal(uv.version,version+1);
 display.set(-8,'R');expectGlyph(2,'8');expectGlyph(3,'R');
 assert.equal(uv.array,coords);assert.deepEqual(position.array,vertices);
 display.mesh.geometry.dispose();display.mesh.material.dispose();
});

test('fuel bar and warnings track real values, low fuel and headlamps independently',()=>{
 const c=createCockpit(VEHICLES[2]),p=new THREE.Group(),camera=new THREE.PerspectiveCamera();
 const level=c.root.getObjectByName('nível de combustível');
 const lamps=c.root.getObjectByName('indicador dos faróis'),alert=c.root.getObjectByName('indicador avaria');
 c.update(p,camera,{speed:0,fuel:8,health:100},100,{lights:true});
 assert.equal(level.scale.x,.08);assert.ok(alert.visible&&lamps.visible);
 c.update(p,camera,{speed:10,fuel:95,health:99});
 assert.equal(level.scale.x,.95);assert.ok(!alert.visible&&!lamps.visible);
 c.dispose();
});

test('mirrors stay in frame, reflect horizontally and mask rain across aspect ratios',()=>{
 const rig=createCockpit(VEHICLES[3]),p=new THREE.Group(),camera=new THREE.PerspectiveCamera();
 assert.ok(Math.abs(wiperAngle(0,false))>1.4);
 for(const aspect of [360/800,390/844,1,4/3,16/9,21/9]){
  camera.aspect=aspect;rig.update(p,camera,{speed:0});
  camera.updateProjectionMatrix();camera.updateMatrixWorld();rig.root.updateMatrixWorld();
  for(const [side,face] of rig.mirrorFaces.entries()){
   const {position,uv}=face.geometry.attributes;
   assert.ok(uv.getX(0)>uv.getX(1));
   for(let i=0;i<position.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(position,i).applyMatrix4(face.matrixWorld).project(camera);
    assert.ok(Math.abs(v.x)<1&&Math.abs(v.y)<1);
    assert.ok(side?v.x>0:v.x<0);
    assert.ok(!onGlass(v.x*aspect/2,-v.y/2,aspect));
   }
  }
 }
 rig.dispose();
});

test('mirrors alternate, reuse their buffers and restore the renderer even after a failed pass',()=>{
 const rig=createCockpit(VEHICLES[0]),truck=new THREE.Group(),scene=new THREE.Scene();
 rig.root.visible=true;truck.visible=false;
 const targets=new Set();let draws=0,target=null,scissor=true,fail=false,disposed=0;
 const renderer={
  isWebGLRenderer:true,shadowMap:{autoUpdate:true},
  setRenderTarget(t){target=t;},getRenderTarget(){return target;},
  getViewport(){},setViewport(){},getScissor(){},setScissor(){},
  getScissorTest(){return scissor;},setScissorTest(v){scissor=v;},clear(){},
  render(){
   assert.ok(!rig.root.visible&&truck.visible&&!this.shadowMap.autoUpdate);
   if(!targets.has(target))target.addEventListener('dispose',()=>disposed++);
   targets.add(target);draws++;
   if(fail)throw Error('interrupted render');
  }
 };
 const mirrors=createCabinMirrors(renderer,rig.mirrorFaces);
 const tick=t=>mirrors.update(scene,truck,rig.root,t,'balanced',true);
 tick(0);tick(.01);assert.equal(draws,1);
 assert.equal(rig.mirrorFaces[1].material.map,truckSurface('glass'));
 tick(.10);tick(.20);assert.equal(draws,3);assert.equal(targets.size,2);
 fail=true;assert.throws(()=>tick(.30),/interrupted render/);
 assert.equal(target,null);assert.ok(scissor&&renderer.shadowMap.autoUpdate&&rig.root.visible&&!truck.visible);
 mirrors.configure('eco',true);assert.equal(mirrors.count,0);assert.equal(disposed,2);
 mirrors.dispose();mirrors.configure('high',true);assert.equal(mirrors.count,0);
 rig.dispose();
});
