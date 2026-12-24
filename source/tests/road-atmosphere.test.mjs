import {buildTruck,disposeTruck,updateRearLights} from '../src/truck-model.mjs';
import {VEHICLES} from '../src/fleet.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../src/vendor/three.module.js';
import {createRoadAtmosphere,sunset,automaticLights} from '../src/road-atmosphere.mjs';
import {weatherVisual,createWeatherOverlay,onGlass,wiped,wiperAngle} from '../src/drive-weather.mjs';
import {workshopLighting} from '../src/workshop-finish.mjs';

function setup(webgl=true){
 const scene=new THREE.Scene(),renderer={isWebGLRenderer:webgl},road=new THREE.MeshStandardMaterial();
 const hemi=new THREE.HemisphereLight(),sun=new THREE.DirectionalLight();
 scene.fog=new THREE.FogExp2();
 const sky=createRoadAtmosphere(scene,renderer,road,hemi,sun);
 function show(kind='clear',night=false){
  sky.show(kind,night,'#a6bbb0',workshopLighting('drive','balanced',night),weatherVisual(kind,night));
 }
 const tick=(progress,shade=0,low=false,reduced=false,cars=[])=>sky.tick(
  progress,20,shade,low,reduced,{x:-3.4,s:100},5,cars);
 return {scene,renderer,road,sky,sun,hemi,show,tick};
}

test('only clear daytime contracts reach golden hour and switch their lights on at dusk',()=>{
 assert.equal(sunset('clear',false,-1),0);
 assert.equal(sunset('clear',false,1.1),1);
 for(let n=0;n<100;n++)assert.ok(sunset('clear',false,n/100)<=sunset('clear',false,(n+1)/100));
 for(const [kind,night] of [['clear',true],['mist',false],['rain',false],['rain',true]]){
  assert.equal(sunset(kind,night,1),0);
  assert.equal(automaticLights(kind,night,0,0),true);
 }
 const {show,tick,sky,sun}=setup();
 show();assert.equal(tick(0),false);
 const morning=sun.color.clone(),height=sky.direction.y;
 assert.equal(tick(.95),true);
 assert.ok(sun.color.b<morning.b&&sky.direction.y<height);
 sky.dispose();
});

test('tunnel lighting uses absolute outdoor values and recovers after repeated frames',()=>{
 const {show,tick,sky,sun,hemi,scene}=setup();
 show();tick(.5);
 const lights=()=>[sun.intensity,hemi.intensity,scene.fog.density];
 const open=lights();
 assert.equal(tick(.5,.85),true);const shaded=lights();
 for(let n=0;n<100;n++)tick(.5,.85);
 assert.deepEqual(lights(),shaded);
 assert.equal(tick(.5),false);assert.deepEqual(lights(),open);
 sky.dispose();
});

test('rain reuses the sky mask and road shader, limits reflections and resets for dry roads',()=>{
 const {show,tick,scene,sky,road}=setup(),original=road.onBeforeCompile;
 show('rain',true);
 const mesh=scene.getObjectByName('route/sky'),u=mesh.material.uniforms;
 const shader={uniforms:{},fragmentShader:THREE.ShaderLib.standard.fragmentShader};
 road.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/streak\(road,uRear/);
 assert.equal(shader.uniforms.uMask.value,u.uMask.value);
 assert.equal(u.uMask.value.image.data.byteLength,128*1024);
 assert.equal(u.uMask.value.generateMipmaps,false);
 const car={s:118,x:3.5,length:4,width:2,direction:-1};
 tick(.2,0,false,false,[{...car,s:158},car]);
 assert.equal(u.uTraffic.value.y,116);
 assert.ok(u.uTraffic.value.w>0&&u.uRear.value.w<0);
 tick(.2);assert.equal(u.uTraffic.value.w,0);
 tick(.2,1,true,true);
 assert.equal(u.uWet.value,0);assert.equal(u.uDrift.value,0);assert.equal(u.uDetail.value,0);
 show();tick(.3);assert.equal(road.onBeforeCompile,original);
 assert.equal(u.uDetail.value,1);assert.ok(u.uDrift.value>0);
 const mask=u.uMask.value;
 let disposed=0;mask.addEventListener('dispose',()=>disposed++);
 for(let i=0;i<10;i++){sky.hide();show(i%2?'mist':'rain');}
 assert.equal(scene.children.length,1);assert.equal(u.uMask.value,mask);
 sky.dispose();sky.dispose();
 assert.equal(scene.children.length,0);assert.equal(disposed,1);
 assert.equal(road.onBeforeCompile,original);
});

test('Canvas uses a gradient without a WebGL sky or custom road program',()=>{
 const {show,tick,scene,renderer,sky,road}=setup(false),original=road.onBeforeCompile;
 show('rain');tick(.4);
 assert.equal(scene.children.length,0);assert.equal(road.onBeforeCompile,original);
 assert.equal(typeof renderer.drawSky,'function');sky.hide();assert.equal(renderer.drawSky,null);
 sky.dispose();
});

test('glass excludes dashboard and mirrors and follows the blade through its sweep',()=>{
 assert.equal(onGlass(.05,.35),false);assert.equal(onGlass(.5,-.1),false);
 assert.equal(onGlass(-.34,-.13),false);assert.equal(onGlass(.4,-.35),false);
 const a=wiperAngle(.49,true),x=(-.27-.36*Math.sin(a))*.755,y=(.40-.36*Math.cos(a))*.755;
 assert.ok(onGlass(x,y));assert.ok(wiped(x,y,.49));assert.ok(!wiped(x,y,.05));
});

test('rain respects drawing limits, resets after a restart and leaves no tunnel or reduced-motion residue',()=>{
 let clears=0,strokes=0;
 const context={clearRect(){clears++;},beginPath(){},lineTo(){},moveTo(){},arc(){},fill(){},stroke(){strokes++;}};
 const canvas={getContext:()=>context},fx=createWeatherOverlay(canvas);
 const frame={time:115,kind:'rain',width:1920,height:1080,quality:'high',slow:true,run:{speed:18,x:0}};
 fx.draw(frame);assert.equal(canvas.width,360);assert.equal(strokes,2);
 fx.draw({...frame,time:115.01});assert.equal(strokes,2);
 fx.draw({...frame,time:0,cabin:true});assert.equal(strokes,5);
 fx.draw({...frame,tunnel:true});assert.equal(clears,3);
 fx.draw({...frame,tunnel:true,kind:'clear',run:{speed:10,x:10}});
 assert.equal(clears,3);
 fx.draw(frame);fx.draw({...frame,reduced:true});
 assert.equal(clears,5);assert.equal(strokes,7);
});

test('all six trucks light only factory lenses and restore the original colours without extra meshes',()=>{
 for(const spec of VEHICLES){
  const truck=buildTruck(spec,spec.color,spec.defaultBody);
  const group=truck.userData.factoryRearLights;
  const {ranges,colors}=group.userData.lamps;
  const original=colors.array.slice(),lens=ranges[0].first;
  assert.equal(group.children.filter(o=>o.isMesh).length,1);
  updateRearLights(truck,true,false);
  const lit=colors.getX(lens),revision=colors.version;
  assert.ok(lit>original[3*lens]);
  updateRearLights(truck,true,false);assert.equal(colors.version,revision);
  updateRearLights(truck,true,true);assert.ok(colors.getX(lens)>lit);
  for(let i=0;i<colors.count;i++){
   if(!ranges.some(r=>i>=r.first&&i<r.end))assert.equal(colors.getX(i),original[3*i]);
  }
  updateRearLights(truck,false,false);
  assert.deepEqual(colors.array,original);
  disposeTruck(truck);
 }
});
