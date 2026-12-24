import * as THREE from './vendor/three.module.js';
import {fleetTexture} from './texture-manager.mjs';

// One immutable sheet for all trucks. Digit changes move UVs on a tiny mesh.
// Nothing on this canvas gets repainted while driving.
export const WIDTH=768,HEIGHT=320;
const glyphs='0123456789NR';
const badges=['AURORA','ESTRADEIRO','ROCHEDO','PEREGRINO','FALCÃO','IMPERADOR'];
export const tiles={
 speed:[0,0,176,176],rpm:[176,0,176,176],lcd:[352,0,184,136],
 radio:[540,0,224,100],vent:[540,104,110,72],switch:[654,104,110,72],
 badge:n=>[n%3*148,226+Math.floor(n/3)*44,144,40],
 digit:c=>[Math.max(0,glyphs.indexOf(c))*26,180,26,42],
 leather:[452,182,312,84],wood:[452,268,312,48],warning:[366,164,64,52]
};

function paint(ctx){
 const ink='#f0f7e8',teal='#8be8d8',gold='#ffca73';
 function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
 function label(str,x,y,size,color=ink){
  ctx.font='bold '+size+'px Arial, sans-serif';ctx.textAlign='center';
  ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(str,x,y);
 }
 function disc(x,y,r,c){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=c;ctx.fill();
 }
 function gradient(y,h,a,b){
  const g=ctx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);g.addColorStop(1,b);return g;
 }
 rect(0,0,WIDTH,HEIGHT,'#0b1418');
 for(const [i,offset] of [0,176].entries()){
  ctx.save();ctx.translate(offset+88,88);
  disc(0,0,88,gradient(-88,176,'#a9b8ba','#3a454c'));
  disc(0,0,84,'#071219');disc(0,0,80,gradient(-80,160,'#243337','#0b171e'));
  const steps=i?30:32;
  for(let j=0;j<=steps;j++){
   const t=j/steps,a=t*4.7-2.35,major=j%(i?5:4)===0;
   const color=i&&j>=25?'#ff7456':major?ink:'#95b9b9';
   ctx.save();ctx.rotate(a);rect(major?-1.85:-.9,-78,major?3.7:1.8,major?12:6,color);ctx.restore();
   if(major)label(i?j/10:j*5,Math.sin(a)*52,-Math.cos(a)*52,14,color);
  }
  label(i?'×1000':'km/h',0,-22,13,i?gold:teal);
  label(i?'RPM':'CP',0,43,14,i?gold:teal);ctx.restore();
 }
 rect(352,0,184,136,'#425557');rect(355,3,178,130,gradient(0,136,'#10242c','#07171a'));
 label('KM/H',412,78,17,teal);label('M',502,78,17,gold);
 rect(361,91,166,2,'#3c5857');
 label('E',370,111,16);label('F',518,111,16);rect(383,105,122,12,'#36474b');
 for(const [i,c] of [...glyphs].entries())label(c,13+26*i,201,36);
 // Metal register with separately shaded slats.
 rect(540,104,110,72,'#36444a');rect(543,107,104,66,'#090f12');
 for(let i=0;i<5;i++)rect(547,111+12*i,96,6,gradient(111+12*i,6,'#667579','#1a242a'));
 rect(586,119,16,43,'#172222');rect(585,134,18,9,'#99a8a5');
 rect(654,104,110,72,'#101a20');
 for(let i=0;i<3;i++){
  rect(658+i*35,109,31,62,gradient(109,60,'#465159','#19242a'));
  rect(665+i*35,121,15,4,i===1?'#ff7748':'#7fada9');
  rect(665+i*35,153,15,2,'#81918f');
 }
 rect(540,0,224,100,'#283438');rect(544,4,216,92,'#0b171d');
 rect(583,10,138,47,'#1a3739');label('FAIXA  17',652,34,22,teal);
 for(const x of [564,741]){
  disc(x,33,16,'#97a5a1');disc(x,33,13,'#1f292d');rect(x-1,20,2,8,gold);
 }
 for(let i=0;i<6;i++){
  rect(552+i*34,64,30,25,'#26353a');label(String(i+1),567+i*34,77,13);
 }
 for(const [i,name] of badges.entries()){
  const [x,y]=tiles.badge(i);
  rect(x,y,144,40,gradient(y,40,'#414f51','#10181a'));
  rect(x+3,y+3,138,34,'#101c20');
  label(name,x+72,y+21,name.length>8?18:21);
 }
 ctx.beginPath();ctx.moveTo(398,166);ctx.lineTo(428,214);ctx.lineTo(368,214);
 ctx.fillStyle='#ff7948';ctx.fill();label('!',398,198,32,'#19181b');
 // A small, seeded grain texture, shared between the dash and the steering rim.
 let seed=5161;
 const grain=ctx.createImageData(312,134);
 for(let y=0,i=0;y<134;y++)for(let x=0;x<312;x++,i+=4){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const streak=Math.sin(.032*x+.17*y)+Math.sin(x*.015);
  const v=y<86?211+(seed>>>27):206+23*Math.sin(2*y+streak)+13*Math.cos(.53*y+streak)+(seed>>>28);
  grain.data[i]=grain.data[i+1]=grain.data[i+2]=v;grain.data[i+3]=255;
 }
 ctx.putImageData(grain,452,182);
}

export function cabinAtlas(){
 // Headless simulation uses geometry only.
 if(typeof document==='undefined')return null;
 return fleetTexture('cab/instruments',()=>{
  const sheet=document.createElement('canvas');sheet.width=WIDTH;sheet.height=HEIGHT;
  paint(sheet.getContext('2d'));
  const map=new THREE.CanvasTexture(sheet);
  map.name='cab/instruments';map.colorSpace=THREE.SRGBColorSpace;
  map.generateMipmaps=false;map.minFilter=THREE.LinearFilter;map.magFilter=THREE.LinearFilter;
  return map;
 });
}

export function mapTile(geometry,[x,y,w,h]){
 const uv=geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,
  (x+1+uv.getX(i)*(w-2))/WIDTH,1-(y+1+(1-uv.getY(i))*(h-2))/HEIGHT);
 return geometry;
}

// Four fixed digit quads. Leading zeroes are blank and the gear also supports N/R.
export function digitDisplay(material){
 const geo=new THREE.BufferGeometry(),p=[],index=[];
 for(let i=0;i<4;i++){
  const x=i===3?.044:-.039+.019*i,y=.018;
  p.push(x-.009,y+.015,0,x-.009,y-.015,0,x+.009,y+.015,0,x+.009,y-.015,0);
  const k=i*4;index.push(k,k+1,k+2,k+1,k+3,k+2);
 }
 const uv=new THREE.BufferAttribute(new Float32Array(32),2);
 geo.setIndex(index);geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geo.setAttribute('uv',uv);
 const mesh=new THREE.Mesh(geo,material);mesh.name='velocidade e marcha';mesh.userData.dynamic=true;
 let speed=-1,gear=null;
 function set(value,g){
  const kmh=Math.min(999,Math.round(Math.abs(value)));
  if(kmh===speed&&gear===g)return;
  speed=kmh;gear=g;
  const chars=String(speed).padStart(3,' ')+gear;
  for(let i=0;i<4;i++){
   const [x,y,w,h]=chars[i]===' '?[320,180,20,42]:tiles.digit(chars[i]);
   for(let j=0;j<4;j++)uv.setXY(i*4+j,(x+(j<2?1:w-1))/WIDTH,1-(y+(j%2?h-1:1))/HEIGHT);
  }
  uv.needsUpdate=true;
 }
 set(0,'N');return {mesh,set};
}
