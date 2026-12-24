import {truckSurface} from './truck-surfaces.mjs';
import * as THREE from './vendor/three.module.js';
export const MIRROR_PROFILES=Object.freeze({eco:{width:0,height:0,hz:0},balanced:{width:128,height:80,hz:6},high:{width:192,height:120,hz:10}});
export function mirrorProfile(quality,enabled=true){return enabled?(MIRROR_PROFILES[quality]||MIRROR_PROFILES.balanced):MIRROR_PROFILES.eco;}
// Render only one side per interval, with no additional shadow-map update.
export function createCabinMirrors(renderer,faces){
 let profile=null,targets=[],next=0,side=0,disposed=false;
 const camera=new THREE.PerspectiveCamera(52,1.6,.3,145),pos=new THREE.Vector3(),aim=new THREE.Vector3(),up=new THREE.Vector3(),viewport=new THREE.Vector4(),scissor=new THREE.Vector4();
 function release(){faces.forEach(face=>{face.material.map=null;face.material.color.set('#627d80');face.material.needsUpdate=true;});targets.forEach(t=>t.dispose());targets=[];}
 function configure(quality,enabled){
  const p=mirrorProfile(quality,enabled&&!!renderer.isWebGLRenderer);
  if(disposed||p===profile)return;release();profile=p;next=0;side=0;
  // Unpowered mirrors retain tinted glass. Never sample an uninitialised target.
  if(renderer.isWebGLRenderer)for(const face of faces)face.material.map=truckSurface('glass');
  if(!p.hz)return;
  targets=faces.map(()=>{const target=new THREE.WebGLRenderTarget(p.width,p.height,{depthBuffer:true,stencilBuffer:false});target.texture.colorSpace=THREE.LinearSRGBColorSpace;return target;});
 }
 function update(scene,player,root,now,quality,enabled){
  if(disposed)return;configure(quality,enabled);
  if(!targets.length||now<next)return;next=now+1/(profile.hz*2);
  const i=side;side=(side+1)%targets.length;
  // Outside the cab sides, rear-facing and slightly outward to see the lane alongside the trailer.
  const sign=i===0?-1:1;
  pos.set(sign*1.64,root.userData.eye[1]-.08,root.userData.eye[2]-.16).applyQuaternion(player.quaternion).add(player.position);
  aim.set(sign*.38,-.10,1).applyQuaternion(player.quaternion);up.set(0,1,0).applyQuaternion(player.quaternion);
  camera.position.copy(pos);camera.up.copy(up);camera.lookAt(aim.add(pos));camera.aspect=profile.width/profile.height;camera.updateProjectionMatrix();
  const target=renderer.getRenderTarget(),scissorTest=renderer.getScissorTest(),shadow=renderer.shadowMap.autoUpdate,wasRoot=root.visible,wasPlayer=player.visible;
  renderer.getViewport(viewport);renderer.getScissor(scissor);
  try{root.visible=false;player.visible=true;renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(targets[i]);renderer.setScissorTest(false);renderer.clear();renderer.render(scene,camera);
   faces[i].material.map=targets[i].texture;faces[i].material.color.set('#ffffff');
  }
  finally{renderer.setRenderTarget(target);renderer.setViewport(viewport);renderer.setScissor(scissor);renderer.setScissorTest(scissorTest);renderer.shadowMap.autoUpdate=shadow;root.visible=wasRoot;player.visible=wasPlayer;}
 }
 return {update,configure,dispose(){if(disposed)return;disposed=true;release();},get count(){return targets.length;}};
}
