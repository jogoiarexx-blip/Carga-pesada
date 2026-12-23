import * as THREE from './vendor/three.module.js';
import {roadCenter,roadSlope,roadElevation,roadGrade} from './routes.mjs';
import {releaseTrees} from './truck-geometry.mjs';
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
export function tunnelAt(s,route){return infrastructure(route).some(p=>p.kind==='tunnel'&&Math.abs(s-p.s)<p.length/2);}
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
export function createInfrastructureStream(parent,route,quality='balanced',textSign=null){
 const nodes=new Map(),features=infrastructure(route);
 const span=quality==='eco'?330:540;
 function build(p){
  const root=new THREE.Group();root.name='infra-'+p.kind+'-'+p.s;const geo=new THREE.BoxGeometry(1,1,1),groups=new Map(),dummy=new THREE.Object3D(),mats=new Map();
  const mat=(color,lit)=>{const k=color+lit;if(!mats.has(k))mats.set(k,lit?new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color,roughness:.87}));return mats.get(k);};
  function part(s,x,y,w,h,d,color,lit=false){
   const m=mat(color,lit);if(!groups.has(m))groups.set(m,[]);
   const yaw=-Math.atan(roadSlope(s,route));dummy.position.set(roadCenter(s,route)+x*Math.cos(yaw),roadElevation(s,route)+y,-s-x*Math.sin(yaw));dummy.rotation.set(Math.atan(roadGrade(s,route)),yaw,0,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix();groups.get(m).push(dummy.matrix.clone());
  }
  if(p.length){
   for(let s=p.s-p.length/2;s<p.s+p.length/2;s+=12){
    if(p.kind==='tunnel'){
     for(const x of [-10.4,10.4]){part(s,x,3.6,.8,7.2,12.5,'#727e7b');part(s,x*.94,.85,.14,.14,4,'#e2c486',true);}
     part(s,0,7.15,21.5,.5,12.5,'#59615f');part(s,0,6.82,2.4,.13,.65,'#ffe5a6',true);
    }else{
     for(const x of [-8.8,8.8]){part(s,x,.72,.32,1.25,12.5,'#b2b8ab');part(s,x,1.42,.42,.14,12.5,'#82949b');part(s,x,.94,.44,.10,.8,'#e6c881',true);}
     if(p.kind==='viaduct'&&Math.round((s-(p.s-p.length/2))/12)%3===0)for(const x of [-11.5,11.5])part(s,x,-1.5,1.2,4.5,1.2,'#8e9994');
     if(p.kind==='bridge')for(const x of [-13,13])part(s,x,-.13,7,.12,12.5,'#386d83');
    }
   }
   if(p.kind==='tunnel')for(const s of [p.s-p.length/2,p.s+p.length/2]){for(const x of [-10.4,10.4])part(s,x,3.8,1.5,7.6,1.5,'#b6b5a5');part(s,0,7.45,23,.85,1.6,'#b6b5a5');}
  }else{
   const side=p.kind==='station'?1:-1,x=side*33;
   part(p.s,x,.05,24,.1,29,'#9da395');part(p.s,x,2.1,19,4.2,10,'#a9b4a5');part(p.s,x,4.4,22,.55,12,'#41605d');part(p.s,x,2.6,15,1.35,.24,'#f1d2a0',true);
   part(p.s,side*10.7,.12,2.6,.04,24,'#b2a56e');part(p.s,side*11.85,.18,.13,.10,24,'#f4d695',true);
   if(p.kind==='station'){part(p.s-13,x,5.15,21,.6,10,'#c9a65d');for(const dx of [-8,8])part(p.s-13,x+dx,2.5,.35,5,.35,'#a4ac9f');for(const dx of [-5,0,5])part(p.s-13,x+dx,.9,1.1,1.8,.8,'#d6b56c');}
   else for(const dx of [-6,6])part(p.s-8,x+dx,.75,1.1,1.5,1.1,'#657b57');
  }
  for(const [material,items] of groups){const mesh=new THREE.InstancedMesh(geo,material,items.length);items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.receiveShadow=true;root.add(mesh);}
  if(textSign){const side=p.kind==='station'?1:p.kind==='shop'?-1:1,s=p.length?p.s-p.length/2-18:p.s;const sign=textSign(p.label.toUpperCase(),8,1.4);sign.position.set(roadCenter(s,route)+side*(p.length?12:26),roadElevation(s,route)+3,-s);sign.rotation.y=-Math.atan(roadSlope(s,route));root.add(sign);}
  parent.add(root);return root;
 }
 function drop(p){const root=nodes.get(p);if(!root)return;root.traverse(o=>{if(o.isInstancedMesh)o.dispose()});root.removeFromParent();releaseTrees([root]);nodes.delete(p);}
 return {update(s){for(const p of features){const near=Math.abs(s-p.s)<span+p.length/2;if(near&&!nodes.has(p))nodes.set(p,build(p));else if(!near&&nodes.has(p))drop(p);}},dispose(){for(const p of [...nodes.keys()])drop(p);},get size(){return nodes.size;}};
}
