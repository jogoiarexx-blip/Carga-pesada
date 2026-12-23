import * as THREE from './vendor/three.module.js';
import {roadCenter,roadElevation} from './routes.mjs';
import {buildStructure,structureMaterials} from './infrastructure-geometry.mjs';
export const INFRA=Object.freeze({
 ipes:[['bridge',620,100,'Ponte dos Ipês'],['station',1250,0,'Posto Boa Esperança'],['shop',1810,0,'Café da Estrada']],
 porto:[['viaduct',780,132,'Viaduto do Cais'],['tunnel',1510,108,'Passagem Salgueiro'],['shop',2220,0,'Mercado do Porto']],
 vale:[['bridge',1080,120,'Ponte Rio Grande'],['tunnel',2200,144,'Túnel da Serra'],['station',3080,0,'Posto Mirante']],
 circuito:[['viaduct',460,96,'Viaduto da Torcida'],['tunnel',1370,120,'Túnel do Coiote'],['shop',2150,0,'Box de apoio']],
 sb_ipes:[['bridge',900,120,'Ponte Boa Esperança'],['viaduct',2050,108,'Viaduto das Fazendas'],['shop',3280,0,'Café dos Ipês']],
 sb_porto:[['viaduct',960,144,'Viaduto Logístico'],['tunnel',1880,144,'Túnel do Cais'],['station',3390,0,'Posto Salgueiro']],
 sb_vale:[['bridge',960,144,'Ponte do Rio Grande'],['tunnel',2060,168,'Túnel do Mirante'],['shop',3650,0,'Parada da Serra']],
 sb_duelo:[['viaduct',570,108,'Viaduto Farol'],['tunnel',1750,144,'Túnel das Luzes'],['shop',2980,0,'Box Dekotora']]
});
const plans=new WeakMap();
export function infrastructure(route){if(!plans.has(route))plans.set(route,Object.freeze((INFRA[route.id]||[]).map(([kind,s,length,label])=>Object.freeze({kind,s,length,label})).filter(p=>p.s+p.length/2<route.length)));return plans.get(route);}
export function upcomingInfrastructure(s,route,length=route.length){return infrastructure(route).find(p=>p.s+p.length/2>=s&&p.s-p.length/2<length)||null;}
const tunnels=new WeakMap();
function tunnelFor(route){
 if(!tunnels.has(route))tunnels.set(route,infrastructure(route).find(p=>p.kind==='tunnel')||null);
 return tunnels.get(route);
}
export function tunnelShade(s,route){
 const tunnel=tunnelFor(route);
 if(!tunnel)return 0;
 const depth=tunnel.length/2-Math.abs(s-tunnel.s);
 const t=Math.max(0,Math.min(1,depth/15));
 return t*t*(3-2*t);
}
export function tunnelAt(s,route){return tunnelShade(s,route)>0;}
export function asphaltPixels(size=128){
 const n=Math.max(16,Math.min(128,Math.floor(size))),data=new Uint8Array(n*n*4);let seed=34851;
 // Across the full 14 m road, not four identical noise tiles per lane.
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const v=y/n*Math.PI*2,offset=Math.abs((x+.5)/n-.5)*14;
  const track=Math.abs(offset-3.5)-1.02+.055*Math.sin(v*2);
  const wear=Math.exp(-track*track*5.5),edge=Math.max(0,offset-6.13);
  const seam=offset<.09||Math.abs(offset-5.74-.09*Math.sin(v*3))<.045;
  const grit=(seed/4294967296-.5)*(edge>.65?79:51);
  const t=Math.round(198+grit-28*wear-19*edge-(seam?30:0)+5*Math.cos(4*v+offset*2));
  const i=(y*n+x)*4;
  data[i]=t;data[i+1]=t+1;data[i+2]=t+5;data[i+3]=255;
 }
 return data;
}
export function createAsphaltTexture(){const t=new THREE.DataTexture(asphaltPixels(),128,128);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.name='route/asphalt';t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=2;t.needsUpdate=true;return t;}
// The vehicle and the chase camera cross a portal at different times.
// Constrain the actual eye as well as the target of the camera interpolation.
export function tunnelCamera(position,route,guardOnly=false){
 const tunnel=tunnelFor(route);
 if(!tunnel)return position;
 const s=-position.z,d=Math.abs(s-tunnel.s)-tunnel.length/2;
 if(d>=48||guardOnly&&d>8)return position;
 const t=Math.min(1,(48-d)/40),mix=t*t*(3-2*t);
 const center=roadCenter(s,route);
 const x=Math.max(-7.2,Math.min(7.2,position.x-center));
 const y=roadElevation(s,route)+5.85;
 position.x+=(center+x-position.x)*mix;
 position.y+=Math.min(0,y-position.y)*mix;
 return position;
}

export function createInfrastructureStream(parent,route,quality='balanced',textSign=null,grain=null){
 const nodes=new Map(),features=infrastructure(route);
 const span=quality==='eco'?330:540;
 const materials=structureMaterials(grain);
 function add(feature){
  const root=buildStructure(route,feature,materials,quality,textSign);
  parent.add(root);nodes.set(feature,root);
 }
 function drop(feature){
  const root=nodes.get(feature);
  root.removeFromParent();
  const geometries=new Set(),signs=new Set();
  root.traverse(o=>{
   if(o.geometry)geometries.add(o.geometry);
   if(o.material&&o.material!==materials.concrete&&o.material!==materials.lights)signs.add(o.material);
  });
  for(const g of geometries)g.dispose();
  for(const m of signs){m.map?.dispose();m.dispose();}
  nodes.delete(feature);
 }
 let disposed=false;
 return {
  update(s){
   if(disposed)return;
   for(const p of features){
    const near=Math.abs(s-p.s)<span+p.length/2;
    if(near&&!nodes.has(p))add(p);
    else if(!near&&nodes.has(p))drop(p);
   }
  },
  dispose(){
   if(disposed)return;
   for(const p of [...nodes.keys()])drop(p);
   // The grain map belongs to prepareLandscape and survives stream changes.
   materials.concrete.dispose();materials.lights.dispose();disposed=true;
  },
  get size(){return nodes.size;}
 };
}
