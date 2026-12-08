// v0.50: new geometry built on validated legacy mounts. No additional light sources.
import * as THREE from './vendor/three.module.js';
import {planDekotoraFit} from './dekotora-fit-rev31.mjs';
import {planSideSkirts} from './side-skirts.mjs';
import {variantOf,LEGACY_VARIANT_COUNT} from './parts-catalog.mjs';
export function addPremiumArtTruck({root,group,config,fit,box,bar,rod,materials,setCategory}){
 const {cab:c,body:b,layout:l,offset}=fit,{chrome,dark,edge,glow,lamp}=materials;
 const enabled=k=>config.accessories[k]&&variantOf(config,k)>LEGACY_VARIANT_COUNT(k);
 const plan=planDekotoraFit(fit,config.accessories);
 function shape(parent,name,pts,depth,mat,x,y,z){
  const s=new THREE.Shape();s.moveTo(...pts[0]);for(const p of pts.slice(1))s.lineTo(...p);s.closePath();
  const m=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth,steps:1,bevelEnabled:false}),mat);m.name=name;m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;
 }
 const put=(parent,name,w,h,d,m,x,y,z)=>box(parent,name,w,h,d,m,x,y,z,false);
 if(enabled('bumper')){
  setCategory('bumper');const w=c.width+.34,z=l.front-.71;
  for(const side of [-1,1]){
   shape(root,'asa imperial frontal',[[0,-.12],[side*.28,-.08],[side*.56,.11],[side*.61,-.02],[side*.44,-.24],[side*.12,-.25]],.06,chrome,side*(w*.22),.68,z);
   put(root,'lente âmbar imperial',.24,.055,.035,lamp,side*w*.36,.66,z-.02);
  }
  put(root,'divisor imperial frontal',.12,.20,.10,edge,0,.69,z);
 }
 if(enabled('frontGarnish')){
  setCategory('frontGarnish');const z=l.front-.72;
  for(const side of [-1,1]){
   for(let i=0;i<3;i++){const fin=put(root,'aleta diagonal dragão',.38,.065,.04,chrome,side*(.42+i*.19),1.57+i*.085,z);fin.rotation.z=side*.42;}
   shape(root,'moldura dragão da grade',[[0,-.08],[side*.38,.12],[side*.53,.12],[side*.35,-.12]],.04,edge,side*.20,1.74,z);
  }
 }
 if(enabled('cabTopper')){
  setCategory('cabTopper');const {topperY:y,topperZ:z}=plan.roof,w=c.width-.13;
  // Low crown crest stays within the existing roof envelope.
  shape(root,'coroa imperial tripla',[[-w*.42,-.08],[-w*.28,.15],[-w*.16,.01],[0,.20],[w*.16,.01],[w*.28,.15],[w*.42,-.08]],.045,chrome,0,y+.52,z-.34);
  for(const i of [-1,0,1])put(root,'joia da coroa imperial',.10,.08,.03,glow,i*w*.26,y+.58+(i===0?.07:0),z-.37);
 }
 if(enabled('exhaust')){
  setCategory('exhaust');for(const side of [-1,1]){
   const x=side*(c.width/2+.13),z=l.front+c.back-.13,y=c.roof;
   bar(root,'bocal inclinado dragão',[x,y-.03,z],[x+side*.08,y+.12,z+.14],.09,chrome);
   const cap=rod(root,'terminal escuro dragão',.065,.018,dark,x+side*.08,y+.12,z+.14,Math.PI/4);
   for(let i=0;i<3;i++)put(root,'escudo térmico dragão',.22,.05,.19,edge,x,y-.85+i*.14,z);
  }
 }
 if(enabled('skirts')){
  setCategory('skirts');const p=planSideSkirts(fit);
  for(const side of [-1,1])for(const span of p.panels){
   const w=span.end-span.start,z=(span.start+span.end)/2-offset,y=(p.top+p.bottom)/2,x=side*(b.width/2+.145);
   if(w<.18)continue;
   for(const i of [-1,1]){const rail=put(group,'chevron imperial lateral',.028,.045,Math.min(w*.43,.42),chrome,x,y+i*.045,z+i*w*.22);rail.rotation.x=i*.38;}
  }
 }
 if(enabled('rearLampDeck')){
  setCategory('rearLampDeck');const {z,y}= {z:plan.rear.z+.15,y:plan.rear.rackY};
  // All details below the art panel and inside the existing rear rack.
  for(const side of [-1,1])for(let i=0;i<3;i++){const lens=put(group,'lente diagonal imperial traseira',.22,.045,.025,glow,side*(.32+i*.27),y+.075,z);lens.rotation.z=side*.35;}
  put(group,'emblema imperial traseiro',.14,.13,.04,edge,0,y,z+.015);
 }
}
