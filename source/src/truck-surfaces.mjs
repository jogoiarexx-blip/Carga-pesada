import * as THREE from './vendor/three.module.js';
import {fleetTexture} from './texture-manager.mjs';

const wave=t=>Math.cos(t*Math.PI*2);
const fract=t=>t-Math.floor(t);
const band=(x,center,width)=>Math.max(0,1-Math.abs(x-center)/width);
const edge=(x,width)=>Math.min(1,Math.max(0,x/width));

// Linear monochrome masks multiply the model's own colour. UVs run bottom to
// top. A single tile is enough for every truck, regardless of wheel count.
const surfaces={
 chrome:[8,64,(u,v)=>.72+.22*band(v,.62,.21)+.20*band(v,.15,.08)-.32*band(v,.37,.075)],
 paint:[64,64,(u,v,grain)=>.88+.10*grain+.02*wave(4*u+2*v)],
 brushed:[128,64,(u,v,grain)=>.83+.06*wave(19*v)+.035*wave(27*v+u)+.06*grain],
 glass:[128,128,(u,v)=>{
  const horizon=.41+.04*u+.025*wave(u);
  const reflection=band(u-.44*v,.34,.085)+.55*band(u-.44*v,.46,.018);
  return (.24+.55*edge(v-horizon,.08)+.14*band(v,horizon+.12,.15)
   -.43*edge(v-.62,.36)+.25*reflection)*(.7+.3*edge(Math.min(u,1-u,v,1-v),.055));
 }],
 lens:[64,32,(u,v)=>.71+.11*wave(12*u)+.07*wave(6*v)+.15*band(v,.62,.3)
  -.29*Math.pow(Math.max(Math.abs(2*u-1),Math.abs(2*v-1)),4)],
 radiator:[64,64,(u,v)=>{
  const row=Math.floor(v*8);
  const x=Math.abs(fract(u*8+row*.5)-.5),y=Math.abs(fract(v*8)-.5);
  const hex=Math.max(x,.5*x+.8*y);
  return .14+.57*edge(hex-.33,.06)+.28*band(hex,.4,.06);
 }],
 tire:[256,128,(u,v,grain)=>{
  // The upper and lower thirds of the lathed profile are the sidewalls.
  const d=Math.abs(v-.5);
  if(d>.19)return .70+.06*grain+.24*band(d,.27,.018)+.2*band(d,.43,.012)
   -.23*band(d,.3,.012);
  const groove=band(d,.047,.013)+band(d,.125,.014);
  const sipe=band(fract(32*u+2.9*d),.5,.10);
  return .94+.04*grain-.68*groove-.52*sipe;
 }],
 panel:[128,128,(u,v,grain)=>{
  const seam=Math.min(u,1-u);
  const rivet=Math.hypot((seam-.04)*2,fract(v*10)-.5);
  const stain=(1-edge(v,.17))*(.19+.04*wave(5*u)+.02*grain);
  return .94+.012*grain+.025*wave(4*u)-.32*band(seam,0,.012)
   +.065*band(seam,.018,.012)-.35*band(rivet,0,.042)-stain;
 }],
 tarp:[128,128,(u,v,grain)=>{
  const fold=u+.032*wave(v)+.013*wave(2*v+u);
  return .76+.13*wave(fold)+.055*wave(3*fold)+.035*grain+.02*wave(28*v);
 }]
};

export function truckSurface(kind){
 const [width,height,sample]=surfaces[kind];
 return fleetTexture('truck/'+kind,()=>{
  const data=new Uint8Array(width*height*4);
  let seed=157;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   const intensity=sample((x+.5)/width,(y+.5)/height,seed/2147483648-1);
   const i=4*(y*width+x),value=Math.round(255*Math.min(1,Math.max(0,intensity)));
   data[i]=data[i+1]=data[i+2]=value;data[i+3]=255;
  }
  const texture=new THREE.DataTexture(data,width,height);
  texture.name='truck/'+kind;
  texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  if(kind!=='glass'&&kind!=='lens')texture.wrapS=THREE.RepeatWrapping;
  if(kind!=='glass'&&kind!=='lens'&&kind!=='panel')texture.wrapT=THREE.RepeatWrapping;
  texture.needsUpdate=true;
  return texture;
 });
}

// Extruded bevels use world coordinates by default. Project the box faces
// before batching so a window gets one horizon and each door gets one panel.
export function mapTruckBox(geometry,role,w,h,d){
 if(!['chrome','glass','light','cargo','doors','radiator'].includes(role))return;
 const {position,normal,uv}=geometry.attributes;
 for(let i=0;i<position.count;i++){
  const side=Math.abs(normal.getX(i))>.7,top=Math.abs(normal.getY(i))>.7;
  const width=side?d:w;
  const u=.5+(side?position.getZ(i):position.getX(i))/width;
  const v=.5+(top?position.getZ(i)/d:position.getY(i)/h);
  if(role==='radiator')uv.setXY(i,u*width*2,v*h*2);
  else if(role==='cargo')uv.setXY(i,u*Math.max(1,Math.round(width/1.2)),v);
  else uv.setXY(i,u,v);
 }
}

// Add a mild lower-body shadow to the existing paint batch, keeping the
// user-selected pigment on the material. Three normalized bytes per vertex.
export function shadeCab(geometry){
 geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox;
 const position=geometry.attributes.position;
 const shades=new Uint8Array(position.count*3);
 for(let i=0;i<position.count;i++){
  const height=(position.getY(i)-min.y)/Math.max(.001,max.y-min.y);
  const light=.62+.38*edge(height,.78);
  shades.fill(Math.round(255*light),3*i,3*i+3);
 }
 geometry.setAttribute('color',new THREE.BufferAttribute(shades,3,true));
}

const maps={cargo:'panel',doors:'panel',tarp:'tarp',chrome:'chrome',brushed:'brushed',
 glass:'glass',light:'lens',radiator:'radiator',rubber:'tire'};
export function applySurface(material,role){
 if(role==='paint'){
  material.roughnessMap=truckSurface('paint');
  material.vertexColors=true;
 }else if(maps[role]){
  material.map=truckSurface(maps[role]);
 }
}

// High quality reuses the colour masks as height maps. No new image, mesh or pass.
const relief={rubber:.009,radiator:.004,cargo:.008,doors:.008,tarp:.018,light:.002};
export function setTruckDetail(model,quality){
 const finishes=model?.userData.materials;
 if(!finishes)return;
 for(const material of finishes.values()){
  const strength=relief[material.userData.truckRole];
  if(!strength||!material.map)continue;
  const bump=quality==='high'?material.map:null;
  if(material.bumpMap===bump)continue;
  material.bumpMap=bump;
  material.bumpScale=strength;
  material.needsUpdate=true;
 }
}
