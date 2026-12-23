import {SRGBColorSpace,LinearFilter} from './vendor/three.module.js';
// Limit retained decoded images. Evicted bitmaps may still be in use by a pending preview.
export function imageCache(decode, limit=4){
 const entries=new Map();
 function remember(id,promise){
  entries.delete(id);
  entries.set(id,promise);
  if(entries.size>limit)entries.delete(entries.keys().next().value);
  return promise;
 }
 return {
  put:(id,image)=>remember(id,Promise.resolve(image)),
  get(id){
   if(entries.has(id))return remember(id,entries.get(id));
   const pending=Promise.resolve().then(()=>decode(id)).catch(error=>{
    if(entries.get(id)===pending)entries.delete(id);
    throw error;
   });
   return remember(id,pending);
  }
 };
}

// Each layer owns its maps. releaseTrees disposes each unique texture once.
export function panelCache(create){
 const maps=new Map();
 return (id,image,width,height,fit)=>{
  const key=JSON.stringify([id,width,height,fit]);
  if(!maps.has(key))maps.set(key,create(image,width,height,fit));
  return maps.get(key);
 };
}

export function skyKey(region,night){
 return (region==='porto'?'porto':'ipes')+'-'+(night?'noite':'dia');
}

export function skyManager(loader,scene,base){
 let current,aspect=1600/700;
 function fit(viewAspect){
  aspect=viewAspect;
  if(!current?.texture.repeat)return;
  // Preserve the sky artwork's aspect ratio, including the sun and the stars.
  const ratio=aspect/(1600/700),w=Math.min(1,ratio),h=Math.min(1,1/ratio);
  current.texture.repeat.set(w,h);
  current.texture.offset.set((1-w)*.72,1-h);
 }
 function clear(){
  if(!current)return;
  if(scene.background===current.texture)scene.background=null;
  current.texture.dispose();
  current=null;
 }
 function show(region,night,fallback){
  const key=skyKey(region,night);
  if(current?.key!==key){
   clear();
   const texture=loader.load(new URL('assets/fundo-'+key+'.svg',base).href,undefined,undefined,()=>{
    if(current?.texture!==texture)return;
    const active=scene.background===texture;
    clear();
    if(active)scene.background=fallback;
   });
   // The background fills the viewport. Avoid the extra mip chain for its SVG.
   texture.colorSpace=SRGBColorSpace;
   texture.generateMipmaps=false;
   texture.minFilter=LinearFilter;
   current={key,texture};fit(aspect);
  }
  scene.background=current.texture;
 }
 return {show,clear,fit};
}

// Only fixed, immutable fleet surfaces belong here. Paint colours, user artwork
// and material instances have shorter lifetimes and never enter this pool.
const fleetMaps=new Map();
const sharedMaps=new WeakSet();
export function fleetTexture(key,create){
 if(!fleetMaps.has(key)){
  const texture=create();
  fleetMaps.set(key,texture);
  sharedMaps.add(texture);
 }
 return fleetMaps.get(key);
}
export function isFleetTexture(texture){return sharedMaps.has(texture);}
export function disposeFleetTextures(){
 for(const texture of fleetMaps.values())texture.dispose();
 fleetMaps.clear();
}
