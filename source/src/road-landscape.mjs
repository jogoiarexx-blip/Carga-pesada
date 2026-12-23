import * as THREE from './vendor/three.module.js';
import {roadCenter,roadSlope,roadElevation} from './routes.mjs';
import {createAsphaltTexture,infrastructure} from './route-upgrades.mjs';

// One seamless linear mask. Vertex colours and UV scale distinguish gravel,
// fields, tree crowns and bark without storing an image per region or sector.
function terrainTexture(){
 const size=128,pixels=new Uint8Array(size*size*4);
 let seed=503;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const grid=Float32Array.from({length:size*size},rand);
 function noise(x,y,step){
  const i=Math.floor(x/step)*step,j=Math.floor(y/step)*step;
  const u=(x-i)/step,v=(y-j)/step;
  const sample=(a,b)=>grid[(b%size)*size+a%size];
  return (1-v)*((1-u)*sample(i,j)+u*sample(i+step,j))
    +v*((1-u)*sample(i,j+step)+u*sample(i+step,j+step));
 }
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const n=.39*noise(x,y,32)+.23*noise(x,y,8)+.38*rand();
  const value=Math.round(111+n*144),i=(y*size+x)*4;
  pixels[i]=value;pixels[i+1]=value;pixels[i+2]=value;pixels[i+3]=255;
 }
 const map=new THREE.DataTexture(pixels,size,size);
 map.name='route/ground';map.wrapS=map.wrapT=THREE.RepeatWrapping;
 map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;
 map.generateMipmaps=true;map.needsUpdate=true;
 return map;
}

// Renderer lifetime, including route changes. Canvas needs no pixel buffers.
export function prepareLandscape(mats){
 if(mats.land)return;
 const mask=terrainTexture();
 mats.land=new THREE.MeshStandardMaterial({vertexColors:true,map:mask,roughness:1,flatShading:true});
 mats.lines=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,flatShading:true});
 mats.leaf.map=mask;mats.leaf.vertexColors=true;mats.leaf.color.set(0xffffff);
 mats.road.map=createAsphaltTexture();
}
export function disposeLandscape(mats){
 if(!mats.land)return;
 mats.land.map.dispose();mats.road.map.dispose();
 mats.land.dispose();mats.lines.dispose();
 delete mats.land;delete mats.lines;
 mats.road.map=mats.leaf.map=null;
}

// Cross sections share the exact same endpoints in neighbouring sectors.
// The outer hills gradually return to world Z, even in tight circuit bends.
export function landscapePoint(route,s,x,height=0){
 const slope=roadSlope(s,route),d=Math.hypot(1,slope);
 const weight=Math.max(0,Math.min(1,(130-Math.abs(x))/60));
 return [roadCenter(s,route)+x*(1-weight+weight/d),roadElevation(s,route)+height,-s+x*slope/d*weight];
}

const reflectorGold=new THREE.Color('#ffae2b'),reflectorBlack=new THREE.Color('#202e30');
function surface(root,material,name){
 const positions=[],uv=[],colors=[],indices=[];
 function vertex(pos,u,v,color){
  positions.push(...pos);uv.push(u,v);
  if(color)colors.push(color.r,color.g,color.b);
 }
 function quad(a,b,c,d){indices.push(a,b,c,c,b,d);}
 function join(width){
  const first=positions.length/3-2*width;
  for(let i=first;i<first+width-1;i++)quad(i,i+1,i+width,i+width+1);
 }
 // Four tapered faces. Ground and crown cover trunk ends. Delineators
 // have a cap and a two-tone inset on the face towards approaching traffic.
 function post([x,y,z],radius,height,color,reflector=false){
  const corners=[[-1,1],[1,1],[1,-1],[-1,-1]];
  const taper=reflector?1:.54;
  function point(i,t){
   const [a,b]=corners[i%4],r=radius*(1-t+taper*t);
   return [x+a*r,y+t*height,z+b*r];
  }
  for(let i=0;i<4;i++){
   const levels=reflector&&i===0?[0,.57,.68,.82,.9,1]:[0,1];
   for(let j=1;j<levels.length;j++){
    const tint=levels.length===2||j===1||j===5?color:j===3?reflectorGold:reflectorBlack;
    for(const t of [levels[j-1],levels[j]]){
     vertex(point(i,t),0,t,tint);vertex(point(i+1,t),1,t,tint);
    }
    join(2);
   }
  }
  if(reflector){
   for(const i of [0,1,3,2])vertex(point(i,1),0,0,color);
   join(2);
  }
 }
 function finish(){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  if(material.map)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  if(colors.length)geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;root.add(mesh);
 }
 return {vertex,join,post,finish};
}

export function buildLandscape(root,route,mats,start,end,quality,trunks=[]){
 const asphalt=surface(root,mats.road,'asphalt'),land=surface(root,mats.land,'terrain');
 const lines=surface(root,mats.lines,'markings');
 const spans=infrastructure(route).filter(p=>p.length);
 const bridge=spans.find(p=>p.kind==='bridge');
 // One horizontal waterline through the sloping banks. The same grain map
 // reads as ripples when stretched across the flow. No extra render pass.
 const waterLevel=bridge?Math.min(...[-.5,0,.5].map(t=>roadElevation(bridge.s+t*bridge.length,route)))-.88:0;
 const water=new THREE.Color('#337b92'),shallows=new THREE.Color('#609997');
 const concrete=new THREE.Color('#747d7e');
 const grass=new THREE.Color(route.grass),hill=new THREE.Color(route.hill),sand=new THREE.Color(route.shoulder);
 const region=route.baseId||route.id;
 const height={vale:74,porto:22,ipes:45,circuito:52}[region];
 const white=new THREE.Color('#fff9e6'),amber=new THREE.Color(region==='circuito'?'#fff9e6':'#ffb428');
 const widths=quality==='eco'?[6.9,8,9.5,11,68,145,280]:[6.9,7.3,8,9.5,11,17,36,68,145,215,290];
 const offsets=[...widths.map(x=>-x).reverse(),...widths];
 const tint=new THREE.Color();
 for(let s=start;s<=end;s+=12){
  asphalt.vertex(landscapePoint(route,s,-7,.095),0,s/12);
  asphalt.vertex(landscapePoint(route,s,7,.095),1,s/12);
  if(s>start)asphalt.join(2);
  const span=spans.find(p=>Math.abs(s-p.s)<=p.length/2+3);
  for(const x of offsets){
   const w=Math.abs(x),side=Math.sign(x);
   const phase=s*.031+side*7+route.seed*.03;
   const undulation=Math.sin(phase+x*.04)+.48*Math.sin(phase*2.7+x*.1);
   let y=.04,u=x*.45,v=s/8;
   if(w<=9.5){
    tint.copy(sand).multiplyScalar((w<7.4?.58:w===8?1.09:.86)+.055*undulation);
   }else{
    y=-.065;
    u=side*(9.5*.45+(w-9.5)/10);
    tint.copy(grass).multiplyScalar(.85+.14*undulation);
    if(w===11)tint.lerp(sand,.2);
    if(w>=36&&w<=68&&(region==='ipes'||region==='vale')){
     const crop=.5+.5*Math.sin(.018*s+side*4+route.seed);
     tint.lerp(sand,.42*crop*crop);
    }
    if(bridge&&w<=68){
     const bank=Math.abs(s-bridge.s+Math.sin(x*.081)*w*.14)-bridge.length/2;
     if(bank<=2){
      y=waterLevel-roadElevation(s,route);
      const edge=Math.max(0,1+bank/23);
      tint.copy(water).lerp(shallows,Math.min(1,edge)).multiplyScalar(w===11?.62:1+.06*undulation);
      u=x/38;v=s/4;
     }else if(bank<16)tint.lerp(sand,.64);
    }
    if(w>68){
     const rise=Math.min(1,(w-68)/184);
     y+=rise*height*(.85+.33*Math.sin(.011*s+side*2)+.22*undulation);
     tint.lerp(hill,rise).multiplyScalar(1-.17*rise);
    }
   }
   if(span&&w<=9.5)tint.lerp(concrete,.86);
   land.vertex(landscapePoint(route,s,x,y),u,v,tint);
  }
  if(s>start)land.join(offsets.length);
  if(s===end)break;
  // Follow the chord of the asphalt, including at the ends of each dash.
  function stripe(offset,width,begin,finish,color){
   for(const t of [begin,finish]){
    for(const x of [offset-width/2,offset+width/2]){
     const a=landscapePoint(route,s,x,.115),b=landscapePoint(route,s+12,x,.115);
     lines.vertex(a.map((v,i)=>v+(b[i]-v)*t),0,0,color);
    }
   }
   lines.join(2);
  }
  for(const side of [-1,1])stripe(side*6.68,.16,0,1,white);
  stripe(0,.19,1/3,2/3,amber);
  if(s%72===0&&!spans.some(p=>Math.abs(s+6-p.s)<=p.length/2+4))for(const side of [-1,1]){
   lines.post(landscapePoint(route,s+6,side*8.5),.112,1.08,white,true);
  }
 }
 for(const {position,scale,height} of trunks)land.post(position,.31*scale,height,mats.bark.color);
 asphalt.finish();land.finish();lines.finish();
}
