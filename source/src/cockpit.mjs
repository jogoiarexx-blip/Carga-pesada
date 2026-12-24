import {cabinAtlas,digitDisplay,mapTile,tiles} from './cabin-atlas.mjs';
import {mergeStatic} from './truck-model.mjs';
import {truckSurface} from './truck-surfaces.mjs';
import * as THREE from './vendor/three.module.js';
import {wiperAngle,WIPER_X,WIPER_DELAY,CABIN_FOV,mirrorScale,mirrorOffset} from './drive-weather.mjs';
import {shiftAnimation} from './drive-feel.mjs';
import {truckFit} from './truck-fit.mjs';
import {releaseTrees} from './truck-geometry.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const CABIN_STYLES=Object.freeze({
 aurora:{trim:'#795137',insert:'#e49d54',vents:2,badge:0,spokes:3,round:true},
 estradeiro:{trim:'#30584f',insert:'#83ceae',vents:3,badge:1,spokes:4,round:false},
 rochedo:{trim:'#535849',insert:'#e4b154',vents:4,badge:2,spokes:4,round:false},
 peregrino:{trim:'#783f27',insert:'#e5b168',vents:3,badge:3,spokes:3,round:true},
 falcao:{trim:'#29445d',insert:'#69ccdf',vents:4,badge:4,spokes:3,round:false},
 imperador:{trim:'#34404c',insert:'#dbbf87',vents:5,badge:5,spokes:4,round:true}
});
export function cockpitLayout(spec){
 const {cab,layout}=truckFit(spec),american=['classic','aero'].includes(spec.cab);
 return {eye:[-.43,cab.roof-.38,layout.front+(american?cab.roofZ-.16:.88)],width:cab.width,american,...(CABIN_STYLES[spec.id]||CABIN_STYLES.aurora)};
}
// Presentation-only: rpm and gear approximate the existing arcade drivetrain, not a new transmission.
export function cabinTelemetry(run,top=110){
 const speed=Math.abs(run.speed)*3.6,gear=run.speed<-.1?'R':speed<1?'N':String(clamp(Math.ceil(speed/Math.max(12,top/6)),1,6));
 const rpm=gear==='N'?700:gear==='R'?1100+speed*60:850+Math.min(1900,(speed%Math.max(12,top/6))*95+Math.max(0,run.acceleration||0)*90);
 return {speed,gear,rpm:Math.round(rpm),fuel:clamp(run.fuel??100,0,100),health:clamp(run.health??100,0,100)};
}
export function createCockpit(spec,{software=false}={}){
 const layout=cockpitLayout(spec),root=new THREE.Group();
 root.name='functional-cockpit';root.visible=false;root.userData.eye=layout.eye;
 const sheet=cabinAtlas();
 const finish=(color,roughness=.75,metalness=0,map=null)=>new THREE.MeshStandardMaterial({color,roughness,metalness,map});
 const lit=color=>new THREE.MeshBasicMaterial({color,toneMapped:false});
 const classic=layout.badge===0||layout.badge===3;
 const surface=software?null:sheet;
 const trim=finish(layout.trim,classic?.47:.68,0,surface),dark=finish('#283136'),rubber=finish('#242729',.86,0,surface);
 const brushed=software?null:truckSurface('brushed');
 const metal=finish('#c6c8c5',.39,.46,brushed),insert=finish(layout.insert,.43,.25,brushed);
 const ink=lit('#ffffff');ink.map=sheet;
 const needleMat=lit(layout.badge===4?'#6eeaff':'#ff804a'),fuelMat=lit('#73e2bd');
 function part(p,name,g,m,x,y,z){
  const obj=new THREE.Mesh(g,m);obj.name=name;obj.position.set(x,y,z);p.add(obj);return obj;
 }
 function box(p,name,x,y,z,a,b,c,m){
  const g=new THREE.BoxGeometry(a,b,c);
  if(m===trim||m===rubber)mapTile(g,m===trim&&classic?tiles.wood:tiles.leather);
  return part(p,name,g,m,x,y,z);
 }
 function panel(p,name,x,y,z,w,h,tile){
  return part(p,name,mapTile(new THREE.PlaneGeometry(w,h),tile),ink,x,y,z);
 }
 function dynamic(p,x,y,z){
  const g=new THREE.Group();g.userData.dynamic=true;g.position.set(x,y,z);p.add(g);return g;
 }
 // The dash sits behind the instruments, leaving the entire gauge sweep visible.
 const w=layout.width;
 box(root,'painel moldado',.33,-.54,-1.04,w,.56,.28,trim);
 box(root,'topo acolchoado',.33,-.304,-.985,w,.052,.19,rubber);
 box(root,'moldura escovada',.33,-.42,-.89,w,.034,.019,insert);
 box(root,'acabamento inferior',.33,-.55,-.87,w,.18,.13,dark);
 box(root,'friso da cabine',.33,-.458,-.878,w,.009,.012,metal);
 for(const side of [-1,1]){
  // Recessed demisters and dashboard seams share the existing material batches.
  const x=side*.516;
  box(root,'grelha do desembaçador',x,-.259,-1.08,.272,.004,.08,rubber);
  for(let j=-1;j<=1;j++)box(root,'aleta',x,-.255,-1.08+j*.022,.248,.004,.009,dark);
  box(root,'junta do painel',side*.628,-.334,-.892,.006,.138,.012,dark);
 }
 box(root,'forro teto',.30,.58,-.57,w,.12,1.14,dark);
 box(root,'quebra-sol',.27,.55,-1.15,1.98,.068,.07,rubber);
 for(const x of [-.86,1.09]){
  const p=box(root,'coluna do para-brisa',x,.02,-1.06,.078,1.62,.16,trim);
  p.rotation.z=x<0?-.10:.10;
  const seal=box(root,'vedação',x+.064*Math.sign(-x),.02,-1.055,.028,1.62,.17,dark);
  seal.rotation.z=p.rotation.z;
  box(root,'moldura da porta',x,-.47,-.32,.14,.32,1.45,trim);
 }
 // Layout and materials follow the cab. Vents, radio and badge share one draw.
 const ventWidth=layout.vents>3?.092:.107;
 for(let i=0;i<layout.vents;i++){
  const x=i===0?-.361:.36+(i-1)*(ventWidth+.016);
  panel(root,'difusor de ar',x,-.349,-.883,ventWidth,.076,tiles.vent);
 }
 panel(root,'rádio da cabine',.458,-.507,-.793,.19,.085,tiles.radio);
 panel(root,'interruptores',.628,-.508,-.793,.105,.07,tiles.switch);
 panel(root,'marca no painel',.59,-.416,-.875,.114,.03,tiles.badge(layout.badge));
 const lever=dynamic(root,.277,-.49,-.607),shift={gear:null,shift:0};
 box(lever,'alavanca de câmbio',0,.056,0,.019,.13,.018,metal);
 box(lever,'manopla de câmbio',0,.129,0,.049,.05,.057,rubber);
 box(lever,'anel de câmbio',0,.103,0,.045,.01,.045,insert);

 const cluster=dynamic(root,0,-.33,-.855);
 cluster.rotation.x=-.115;
 box(cluster,'capela dos instrumentos',0,-.015,-.008,.561,.217,.05,rubber);
 box(cluster,'borda da capela',0,.09,.009,.544,.009,.022,insert);
 const needles=[];
 for(const [i,x] of [-.149,.149].entries()){
  const tile=i===0?tiles.speed:tiles.rpm;
  if(layout.round){
   part(cluster,'aro externo',new THREE.CircleGeometry(.085,36),metal,x,0,.020);
  }else box(cluster,'moldura do instrumento',x,0,.019,.172,.172,.004,dark);
  part(cluster,i?'conta-giros':'velocímetro',mapTile(new THREE.CircleGeometry(.080,40),tile),ink,x,0,.024);
  const pivot=dynamic(cluster,x,0,.028);
  box(pivot,'ponteiro',0,.027,0,.004,.077,.003,needleMat);needles.push(pivot);
  part(cluster,'eixo do ponteiro',new THREE.CircleGeometry(.010,12),metal,x,0,.033);
  part(cluster,'tampa do ponteiro',new THREE.CircleGeometry(.006,12),dark,x,0,.035);
 }
 panel(cluster,'computador de bordo',0,0,.023,.128,.096,tiles.lcd);
 const display=digitDisplay(ink);display.mesh.position.z=.025;cluster.add(display.mesh);
 const fuel=part(cluster,'nível de combustível',new THREE.PlaneGeometry(.083,.007).translate(.0415,0,0),fuelMat,-.0415,-.030,.026);
 fuel.userData.dynamic=true;
 const warning=panel(cluster,'indicador avaria',0,.067,.024,.035,.028,tiles.warning);
 warning.userData.dynamic=true;
 const lamps=box(cluster,'indicador dos faróis',0,-.061,.024,.035,.004,.002,lit('#76eaff'));
 lamps.userData.dynamic=true;
 const wheel=dynamic(root,0,-.344,-.54);wheel.rotation.x=-.095;
 const torus=mapTile(new THREE.TorusGeometry(.239,.018,software?5:6,software?28:40),tiles.leather);
 part(wheel,'aro do volante',torus,rubber,0,0,0);
 const spokeY=layout.spokes===4?.027:.008;
 for(const sign of [-1,1]){
  const spoke=box(wheel,'raio volante',sign*.151,spokeY*.36,.001,.172,.035,.024,dark);
  spoke.rotation.z=sign*spokeY*5.5;
  const stripe=box(wheel,'inserto do volante',sign*.144,spokeY*.36,.015,.129,.009,.004,insert);
  stripe.rotation.z=spoke.rotation.z;
  box(wheel,'empunhadura',sign*.236,0,0,.041,.078,.042,rubber);
 }
 if(layout.spokes===3)box(wheel,'raio inferior',0,-.121,0,.05,.157,.035,dark);
 else for(const sign of [-1,1])box(wheel,'raio inferior',sign*.085,-.116,0,.038,.172,.03,dark).rotation.z=sign*.61;
 box(wheel,'cubo volante',0,0,.012,.164,.099,.042,rubber);
 for(const side of [-1,1]){
  box(wheel,'comando lateral',side*.101,.003,.016,.034,.036,.009,dark);
  box(wheel,'tecla iluminada',side*.101,.010,.022,.019,.004,.003,insert);
  box(wheel,'tecla inferior',side*.101,-.001,.022,.019,.004,.003,metal);
 }
 panel(wheel,'emblema do volante',0,.015,.036,.104,.029,tiles.badge(layout.badge));
 box(wheel,'marca de centro',0,.239,.017,.018,.031,.003,insert);

 const wiperPivots=[];
 for(const x of WIPER_X){
  const p=dynamic(root,x,-.40,-1.04);
  box(p,'braço do limpador',0,.15,0,.014,.31,.016,dark);
  box(p,'palheta do limpador',0,.33,0,.023,.29,.021,dark);wiperPivots.push(p);
 }
 const mirrorFaces=[],mounts=[];
 for(const [i,sign] of [-1,1].entries()){
  const mount=dynamic(root,sign*.62,.132,-.855);mounts.push(mount);
  box(mount,'carcaça do retrovisor',0,0,0,.376,.25,.05,rubber);
  box(mount,'haste do retrovisor',sign*.202,-.043,-.031,.085,.028,.036,metal);
  box(mount,'friso do espelho',0,-.118,.026,.325,.005,.006,insert);
  const face=part(mount,'retrovisor lateral '+i,new THREE.PlaneGeometry(.344,.212),lit('#627d80'),0,0,.028);
  face.userData.dynamic=true;
  // A rear-facing camera inverts lateral position. Flip the UVs for a mirror.
  const uv=face.geometry.attributes.uv;
  for(let n=0;n<uv.count;n++)uv.setX(n,1-uv.getX(n));
  mirrorFaces.push(face);
 }
 // Static parts are grouped by material inside each independent pivot.
 for(const parent of [root,cluster,wheel,lever,...mounts,...wiperPivots])mergeStatic(parent,true);
 root.traverse(o=>{o.castShadow=false;o.receiveShadow=false;});
 const eye=new THREE.Vector3(...layout.eye),direction=new THREE.Vector3(),up=new THREE.Vector3(),look=new THREE.Vector3();
 function update(player,camera,run,top,options={}){
  root.position.copy(eye).applyQuaternion(player.quaternion).add(player.position);root.quaternion.copy(player.quaternion);
  direction.set(0,-.035,-1).applyQuaternion(root.quaternion);up.set(0,1,0).applyQuaternion(root.quaternion);
  camera.position.copy(root.position);camera.up.copy(up);camera.lookAt(look.copy(root.position).add(direction));camera.fov=CABIN_FOV;
  const aspect=camera.aspect;
  for(let i=0;i<2;i++){
   mounts[i].scale.setScalar(mirrorScale(aspect));
   mounts[i].position.x=(i?1:-1)*mirrorOffset(aspect);
  }
  wheel.rotation.z=clamp(-(run.steering||0)*5,-1.05,1.05);
  const t=cabinTelemetry(run,top);
  needles[0].rotation.z=2.35-clamp(t.speed/160,0,1)*4.7;
  needles[1].rotation.z=2.35-clamp(t.rpm/3000,0,1)*4.7;
  display.set(t.speed,t.gear);fuel.scale.x=t.fuel/100;
  fuel.material.color.set(t.fuel<15?'#ff774b':'#73e2bd');
  warning.visible=t.health<35||t.fuel<15;lamps.visible=!!options.lights;
  lever.rotation.x=shiftAnimation(shift,t.gear,options.dt||0);
  wiperPivots.forEach((p,i)=>p.rotation.z=wiperAngle((options.time||0)+i*WIPER_DELAY,!!options.wipers));
  return t;
 }
 return {root,mirrorFaces,update,dispose(){root.removeFromParent();releaseTrees([root]);root.clear();}};
}
