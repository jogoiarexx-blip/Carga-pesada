import * as THREE from './vendor/three.module.js';
import {roadCenter,roadSlope,roadElevation} from './routes.mjs';

// Local coordinates keep the compatibility renderer's distance culling valid.
// The first batch borrows the road's grain map. The other carries all lamps
// and retroreflectors, with no point lights or new image downloads.
export function structureMaterials(grain){
 return {
  concrete:new THREE.MeshStandardMaterial({map:grain,vertexColors:true,roughness:.87,flatShading:true,side:THREE.DoubleSide}),
  lights:new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false})
 };
}

function faces(material,software){
 const position=[],color=[],uv=[],index=[],tints=software?[]:null;
 const palette=new Map();
 function quad(a,b,c,d,hex){
  if(!palette.has(hex)){
   const rgb=new THREE.Color(hex);
   palette.set(hex,{rgb,srgb:rgb.clone().convertLinearToSRGB().toArray().map(v=>Math.round(255*v))});
  }
  const shade=palette.get(hex),first=position.length/3;
  for(const p of [a,b,c,d]){
   position.push(p.x,p.y,p.z);
   color.push(shade.rgb.r,shade.rgb.g,shade.rgb.b);
  }
  index.push(first,first+1,first+2,first,first+2,first+3);
  if(material.map){
   const w=a.distanceTo(b)/5,h=b.distanceTo(c)/5;
   uv.push(0,0,w,0,w,h,0,h);
  }
  if(tints)tints.push(shade.srgb);
 }
 function finish(root,name){
  if(!index.length)return;
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
  if(uv.length)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(index);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=!material.isMeshBasicMaterial;
  if(tints)mesh.userData.faceTints=tints;
  root.add(mesh);
 }
 return {quad,finish};
}

export function buildStructure(route,feature,materials,quality,textSign){
 const root=new THREE.Group(),{kind,s,length,label}=feature;
 root.name='infra-'+kind+'-'+s;
 root.position.set(roadCenter(s,route),roadElevation(s,route),-s);
 const software=!materials.concrete.map,detail=quality!=='eco'&&!software;
 const solid=faces(materials.concrete,software),light=faces(materials.lights,software);
 const start=s-length/2,end=s+length/2;
 const point=(station,x,y)=>{
  const slope=roadSlope(station,route),d=Math.hypot(1,slope);
  return new THREE.Vector3(roadCenter(station,route)+x/d,roadElevation(station,route)+y,-station+x*slope/d).sub(root.position);
 };
 function panel(a,b,x,y,u,v,color,lit=false){
  (lit?light:solid).quad(point(a,x,y),point(a,u,v),point(b,u,v),point(b,x,y),color);
 }
 function face(at,x,y,w,h,color,lit=false){
  (lit?light:solid).quad(point(at,x-w/2,y-h/2),point(at,x+w/2,y-h/2),
    point(at,x+w/2,y+h/2),point(at,x-w/2,y+h/2),color);
 }
 function box(at,x,y,w,h,d,color,lit=false){
  const a=at-d/2,b=at+d/2,l=x-w/2,r=x+w/2,bottom=y-h/2,top=y+h/2;
  face(a,x,y,w,h,color,lit);face(b,x,y,w,h,color,lit);
  for(const edge of [l,r])panel(a,b,edge,bottom,edge,top,color,lit);
  panel(a,b,l,top,r,top,color,lit);
  if(bottom>.2)panel(a,b,r,bottom,l,bottom,color,lit);
 }
 let labelMesh;
 function sign(at,x,y,w,h){
  if(!textSign)return;
  const mesh=labelMesh?labelMesh.clone():textSign(label.toUpperCase(),w,h,kind);
  labelMesh=mesh;
  mesh.position.copy(point(at,x,y));mesh.rotation.y=-Math.atan(roadSlope(at,route));
  mesh.name='feature-sign';root.add(mesh);
 }
 // Evenly spaced sections end exactly at both portals, including 100 m bridges.
 const count=Math.ceil(length/12),step=length/count;
 const sides=[-1,1];
 if(kind==='tunnel'){
  const lining=[[10.5,-.18],[10.5,1.15],[10.5,1.55],[10.5,6.2],[7.7,8.5],[4.5,9.35],[0,9.35]];
  const shell=[[28,-.25],[18,5.6],[12,9.1],[5,11.9],[0,12.4]];
  const colors=['#4f6269','#d2a44f','#b2b9ae','#85918e','#647477','#506266'];
  for(let i=0;i<count;i++){
   const a=start+i*step,b=start+(i+1)*step,m=(a+b)/2;
   for(const side of sides){
    for(let j=0;j<lining.length-1;j++){
     const [x,y]=lining[j],[u,v]=lining[j+1];
     panel(a,b,x*side,y,u*side,v,colors[j]);
    }
    // Canvas sorts faces by their centres. An outer roof would bleed
    // through the inner lining on this path, so only draw the interior.
    if(!software)for(let j=0;j<shell.length-1;j++){
     const [x,y]=shell[j],[u,v]=shell[j+1];
     panel(a,b,x*side,y,u*side,v,j<2?route.hill:route.grass);
    }
    panel(a+.75,a+4.4,10.43*side,.68,10.43*side,.86,'#ffc567',true);
    panel(m-2.5,m+2.5,side*2.4,9.24,side*3.1,9.24,'#fff1c0',true);
    if(detail){
     panel(a,a+.21,10.45*side,1.55,10.45*side,6.2,'#65777a');
     panel(a,b,10.36*side,5.72,10.36*side,5.89,'#344245');
     panel(a,b,side*2.25,9.3,side*3.25,9.3,'#314446');
    }
   }
  }
  for(const at of [start,end]){
   const front=at===start?at-.08:at+.08;
   for(const side of sides){
    // A stepped stone apron encloses the opening without a face across the road.
    const rim=[[28,-.25],[25,1.505],[24,2.09],[18,5.6],[12,9.1],[5,11.9],[0,12.4]];
    for(let j=0;j<lining.length-1;j++){
     const xy=p=>point(at,p[0]*side,p[1]);
     solid.quad(xy(lining[j]),xy(lining[j+1]),xy(rim[j+1]),xy(rim[j]),j<3?'#79877c':'#b8bdac');
    }
    face(front,side*11.15,3.15,1.26,6.35,'#313e42');
    for(let band=0;band<5;band++){
     const x=side*11.15,y=.24+band*1.22;
     const corner=(dx,dy)=>point(front+(front<at?-.025:.025),x+side*dx,y+dy);
     light.quad(corner(-.61,0),corner(.61,.43),corner(.61,1),corner(-.61,.57),'#f4bb47');
    }
    face(front,side*6.2,9.95,1.2,.23,'#a5ecbf',true);
   }
   sign(front,0,10.68,10.3,1.65);
  }
 }else if(length){
  const bridge=kind==='bridge',steel=bridge?'#296775':'#667783';
  for(let i=0;i<count;i++){
   const a=start+i*step,b=start+(i+1)*step;
   for(const side of sides){
    const x=side*9.15;
    panel(a,b,x,0,x,.87,'#c5c6b5');
    panel(a,b,x,.87,x+side*.53,.87,'#e7e2ca');
    panel(a,b,x+side*.53,.87,x+side*.53,-.55,'#828779');
    panel(a,b,x,1.22,x,1.47,steel);
    panel(a,b,x,1.47,x+.32*side,1.47,'#94a5a3');
    panel(a+.45,a+1.14,side*9.1,.45,side*9.1,.68,'#ffc15c',true);
    for(const p of [a,(a+b)/2])face(p,x+side*.16,1.16,.22,.62,steel);
    if(bridge){
     // Open steel truss. The diagonals alternate directions along the span.
     const h0=i%2?5.18:.9,h1=i%2?.9:5.18,outer=x+side*.38;
     panel(a,b,outer,5.05,outer,5.43,steel);
     panel(a,b,outer,5.43,x+side*.06,5.43,'#82a29e');
     solid.quad(point(a,outer,h0-.21),point(a,outer,h0+.21),point(b,outer,h1+.21),point(b,outer,h1-.21),steel);
     box(a,x+.19*side,3.1,.41,4.64,.38,steel);
     if(i===count-1)box(b,x+.19*side,3.1,.41,4.64,.38,steel);
    }else if(i%3===0){
     box(a,side*9.54,3.73,.17,7.46,.17,steel);
     box(a,side*8.4,7.45,2.46,.15,.32,steel);
     panel(a-.2,a+.2,side*7.22,7.34,side*8.45,7.34,'#fff2cb',true);
    }
    if(detail)panel(a,b,x-.035*side,.19,x-.035*side,.29,'#4e5554');
   }
   if(bridge&&software)for(const side of sides)panel(a,b,side*9.6,-.06,side*37,-.06,'#33768a');
  }
  for(const side of sides)for(const at of [start,end]){
   face(at,side*9.4,.67,.6,1.32,'#414c50');
   for(const h of [.32,.82,1.22])face(at+(at===start?-.04:.04),side*9.4,h,.59,.19,'#efb844',true);
  }
  // Keep the bridge sign clear of route directions around the same station.
  const pos=start-22,side=route.signs.some(([d])=>Math.abs(d-pos)<46)?-1:1;
  sign(pos,side*14,3.5,8.3,1.65);
  for(const dx of [-2.95,2.95])box(pos+.14,side*14+dx,1.6,.17,3.45,.17,'#586d72');
 }else{
  const fuel=kind==='station',side=fuel?1:-1,x=side*33;
  box(s,x,.05,24,.1,29,'#9da395');
  box(s,x,2.1,19,4.2,10,'#a9b4a5');
  box(s,x,4.4,22,.55,12,'#41605d');
  box(s,x,2.6,15,1.35,10.12,'#ffe3ab',true);
  box(s,side*10.7,.12,2.6,.04,24,'#b2a56e');
  box(s,side*11.85,.18,.13,.1,24,'#f4d695',true);
  sign(s-60,side*14,3.55,8.4,1.88);
  for(const dx of [-3,3])box(s-59.86,side*14+dx,1.6,.16,3.45,.16,'#506869');
  panel(s-15,s+15,side*12,.12,side*21,.12,'#848b80');
  if(fuel){
   box(s-13,x,5.15,21,.6,10,'#c9a65d');
   for(const dx of [-8,8])box(s-13,x+dx,2.5,.35,5,.35,'#a4ac9f');
   for(const dx of [-5,0,5]){
    box(s-13,x+dx,.9,1.1,1.8,.8,'#d6b56c');
    face(s-13.43,x+dx,1.25,.77,.46,'#253b3c');
   }
   panel(s-16.8,s-16.2,x-9,4.82,x+9,4.82,'#fff1b6',true);
  }else for(const dx of [-6,6])box(s-8,x+dx,.75,1.1,1.5,1.1,'#657b57');
  face(s-5.15,x,1.68,2.12,3.18,'#345058');
 }
 solid.finish(root,'structure');light.finish(root,'reflectors');
 return root;
}
