import * as THREE from './vendor/three.module.js';
import {wiperAngle,WIPER_X,WIPER_DELAY,CABIN_FOV} from './drive-weather.mjs';
import {shiftAnimation} from './drive-feel.mjs';
import {truckFit} from './truck-fit.mjs';
import {releaseTrees} from './truck-geometry.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const CABIN_STYLES=Object.freeze({aurora:{trim:'#55534a',insert:'#8c7b5c',vents:2},estradeiro:{trim:'#3c5851',insert:'#71978a',vents:3},rochedo:{trim:'#4f554d',insert:'#8c9287',vents:4},peregrino:{trim:'#74523a',insert:'#a88050',vents:3},falcao:{trim:'#354655',insert:'#7491a5',vents:4},imperador:{trim:'#303c42',insert:'#b2a284',vents:5}});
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
export function createCockpit(spec){
 const layout=cockpitLayout(spec),root=new THREE.Group();root.name='functional-cockpit';root.visible=false;root.userData.eye=layout.eye;
 const mat=(color,basic=false)=>basic?new THREE.MeshBasicMaterial({color}):new THREE.MeshStandardMaterial({color,roughness:.85});
 const trim=mat(layout.trim),dark=mat('#20292b'),rubber=mat('#151b1b'),glass=mat('#809b9d'),dial=mat('#111d22',true),needleMat=mat('#ffc16c',true),ink=mat('#b4d5c5',true),red=mat('#ef6b5b',true);
 const w=layout.width;
 function box(p,name,x,y,z,a,b,c,m){const o=new THREE.Mesh(new THREE.BoxGeometry(a,b,c),m);o.name=name;o.position.set(x,y,z);p.add(o);return o;}
 box(root,'painel moldado',.43,-.61,-.91,w,.27,.72,trim);
 box(root,'painel superior',.43,-.45,-1.01,w,.12,.54,dark);
 box(root,'console central',.86,-.87,-.78,.49,.44,.55,trim);
 for(const x of [.68,.94,1.20])box(root,'botão console',x,-.56,-.76,.12,.065,.10,ink);
 for(const x of [-.69,1.55]){const p=box(root,'coluna do para-brisa',x,.02,-1.05,.115,1.65,.16,trim);p.rotation.z=x<0?-.10:.10;box(root,'moldura da porta',x,-.48,-.14,.12,.17,1.25,trim);}
 box(root,'forro teto',.43,.60,-.45,w,.11,1.4,trim);
 box(root,'retrovisor interno',.50,.41,-1.06,.38,.13,.08,glass);
 const insert=mat(layout.insert),mirrorFaces=[];
 box(root,'friso personalizado da cabine',.43,-.51,-.73,w-.18,.055,.025,insert);
 for(let i=0;i<layout.vents;i++){const x=.55+i*.15;box(root,'difusor de ar',x,-.45,-.75,.11,.065,.035,dark);for(const y of [-.016,.016])box(root,'aleta do difusor',x,-.45+y,-.724,.10,.009,.015,insert);}
 box(root,'rádio da cabine',.76,-.64,-.65,.37,.14,.08,dark);box(root,'display rádio',.76,-.61,-.60,.25,.045,.012,ink);
 const lever=new THREE.Group();lever.position.set(.45,-.85,-.43);root.add(lever);box(lever,'alavanca de câmbio',0,.13,0,.045,.27,.05,dark);box(lever,'manopla de câmbio',0,.27,0,.10,.065,.09,insert);const shift={gear:null,shift:0};
 const wiperPivots=[];for(const x of WIPER_X){const pivot=new THREE.Group();pivot.position.set(x,-.40,-1.04);root.add(pivot);box(pivot,'braço do limpador',0,.15,0,.026,.31,.022,rubber);box(pivot,'palheta do limpador',0,.33,0,.045,.29,.027,dark);wiperPivots.push(pivot);}
 for(const [i,x] of [-.60,.82].entries()){
  box(root,'carcaça de retrovisor lateral',x,.16,-1.20,.38,.26,.07,dark);
  const material=new THREE.MeshBasicMaterial({color:'#627d80',toneMapped:false}),face=new THREE.Mesh(new THREE.PlaneGeometry(.34,.215),material);face.position.set(x,.16,-1.155);face.name='retrovisor lateral '+i;root.add(face);mirrorFaces.push(face);
 }

 const wheel=new THREE.Group();wheel.position.set(0,-.52,-.52);wheel.rotation.x=-.18;root.add(wheel);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.245,.027,6,24),rubber);wheel.add(ring);
 box(wheel,'raio volante',0,0,0,.42,.055,.04,dark);box(wheel,'raio volante inferior',0,-.1,0,.055,.22,.045,dark);box(wheel,'cubo volante',0,0,.028,.16,.12,.06,trim);
 const needles=[];
 for(const [i,x] of [-.21,.04,.29].entries()){
  const p=new THREE.Group();p.position.set(x,-.43,-.98);p.rotation.x=-.20;root.add(p);
  const face=new THREE.Mesh(new THREE.CircleGeometry(.109,24),dial);p.add(face);
  for(let j=0;j<7;j++){const angle=-2.35+j*4.7/6;const m=box(p,'marcador instrumento',Math.sin(angle)*.087,Math.cos(angle)*.087,.005,.008,.021,.007,ink);m.rotation.z=-angle;}
  const pivot=new THREE.Group();pivot.position.z=.016;p.add(pivot);box(pivot,'ponteiro',0,.043,0,.009,.086,.01,needleMat);needles.push(pivot);
 }
 const warning=box(root,'indicador avaria',.40,-.42,-.96,.035,.035,.02,red);
 const eye=new THREE.Vector3(...layout.eye),direction=new THREE.Vector3(),up=new THREE.Vector3(),look=new THREE.Vector3();
 function update(player,camera,run,top,options={}){
  root.position.copy(eye).applyQuaternion(player.quaternion).add(player.position);root.quaternion.copy(player.quaternion);
  direction.set(0,-.035,-1).applyQuaternion(root.quaternion);up.set(0,1,0).applyQuaternion(root.quaternion);
  camera.position.copy(root.position);camera.up.copy(up);camera.lookAt(look.copy(root.position).add(direction));camera.fov=CABIN_FOV;
  wheel.rotation.z=clamp(-(run.steering||0)*5,-1.05,1.05);
  const t=cabinTelemetry(run,top);[t.speed/160,t.rpm/3000,t.fuel/100].forEach((n,i)=>needles[i].rotation.z=2.35-clamp(n,0,1)*4.7);
  warning.visible=t.health<35||t.fuel<15;lever.rotation.x=shiftAnimation(shift,t.gear,options.dt||0);wiperPivots.forEach((p,i)=>p.rotation.z=wiperAngle((options.time||0)+i*WIPER_DELAY,!!options.wipers));return t;
 }
 return {root,mirrorFaces,update,dispose(){root.removeFromParent();releaseTrees([root]);root.clear();}};
}
