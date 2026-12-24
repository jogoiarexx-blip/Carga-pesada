import {rearFaceDepth} from './render-depth.mjs';
import {headlightIntensity} from './headlights.mjs';
import * as THREE from './vendor/three.module.js';
// A small software renderer keeps the game playable when WebGL is unavailable.
// The same scene, cameras, controls and simulation are used in both renderers.
// Raw Three.js DataTextures aren't valid drawImage sources. Only convert the
// low-poly window and lamp masks. Complex meshes keep the inexpensive flat path.
const tintedMasks=new WeakMap();
function canvasMap(material,base){
 const map=material.map;
 if(!map?.isDataTexture)return map?.image;
 const role=material.userData.truckRole;
 if(role!=='glass'&&role!=='light')return null;
 if(tintedMasks.has(material))return tintedMasks.get(material);
 const {width,height,data}=map.image;
 const image=document.createElement('canvas');
 image.width=width;image.height=height;
 const ctx=image.getContext('2d'),pixels=ctx.createImageData(width,height);
 for(let i=0;i<data.length;i+=4){
  const shade=Math.sqrt(data[i]/255);
  for(let channel=0;channel<3;channel++)pixels.data[i+channel]=base[channel]*shade;
  pixels.data[i+3]=255;
 }
 ctx.putImageData(pixels,0,0);
 tintedMasks.set(material,image);
 return image;
}
// Clip infrastructure that straddles the near plane (especially the roof
// directly over a chase camera). Projecting only complete faces leaves holes.
export function clipStructure(points,world,projection,w,h){
 const out=[];
 for(let i=0;i<3;i++){
  const next=(i+1)%3,a=points[i],b=points[next];
  if(a[2]<=-.3)out.push(a);
  if((a[2]<=-.3)===(b[2]<=-.3))continue;
  const t=(-.3-a[2])/(b[2]-a[2]);
  const p=world[i].clone().lerp(world[next],t).applyMatrix4(projection);
  out.push([(.5+p.x*.5)*w,(.5-p.y*.5)*h,-.3,p.z]);
 }
 return out;
}
export class CompatibilityRenderer {
 constructor(canvas){this.domElement=canvas;this.ctx=canvas.getContext('2d',{alpha:true});this.shadowMap={};this.info={render:{calls:0,triangles:0}};this.ratio=1;this.frame=0;this.colors=new Map();}
 setRegion(rect){this.region=rect;}
 setPixelRatio(){this.ratio=1;}
 setSize(w,h){this.domElement.width=Math.min(1100,w);this.domElement.height=Math.round(h*this.domElement.width/w);this.domElement.style.width=w+'px';this.domElement.style.height=h+'px';}
 render(scene,camera){const now=performance.now();if(now-(this.lastRender??-Infinity)<1000/30-.5)return;this.lastRender=now;const renderStart=now;scene.updateMatrixWorld();camera.updateMatrixWorld();const ctx=this.ctx,scale=this.domElement.width/innerWidth,rect=this.region,w=rect?rect.width*scale:this.domElement.width,h=rect?rect.height*scale:this.domElement.height;ctx.save();ctx.clearRect(0,0,this.domElement.width,this.domElement.height);if(rect){ctx.translate(rect.x*scale,rect.y*scale);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();}if(this.drawSky){this.drawSky(ctx,w,h);}else if(scene.background){ctx.fillStyle=this.palette?.sky||'#abbdb0';ctx.fillRect(0,0,w,h);const bg=scene.background.image;if(bg?.width){const k=Math.max(w/bg.width,h/bg.height);ctx.drawImage(bg,(w-bg.width*k)/2,(h-bg.height*k)/2,bg.width*k,bg.height*k);}}const matrix=new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),world=new THREE.Matrix4(),im=new THREE.Matrix4(),pos=new THREE.Vector3(),p=new THREE.Vector3(),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),normal=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3(),polys=[],cam=camera.position,frustum=new THREE.Frustum().setFromProjectionMatrix(matrix),sphere=new THREE.Sphere(),lightDirection=new THREE.Vector3(-.5,.8,.4).normalize(),shineDirection=new THREE.Vector3(-.2,.65,.74).normalize(),view=camera.matrixWorldInverse.elements;let calls=0;
 const cabRays=new Map();
 function cabRay(truck){
  if(cabRays.has(truck))return cabRays.get(truck);
  const z=truck.userData.layout.front;
  const matrix=truck.matrixWorld;
  const front=new THREE.Vector3(0,0,-1).transformDirection(matrix);
  const nose=new THREE.Vector3(0,2,z).applyMatrix4(matrix);
  const side=new THREE.Vector3(1,0,0).transformDirection(matrix);
  if(side.dot(cam)<side.dot(nose))side.negate();
  const hood=['classic','aero'].includes(truck.userData.spec.cab)?2:0;
  const door=nose.clone().addScaledVector(side,1.2).addScaledVector(front,-1.2-hood);
  const ray={front,nose,side,door,
   noseDepth:-nose.clone().applyMatrix4(camera.matrixWorldInverse).z,
   doorDepth:-door.clone().applyMatrix4(camera.matrixWorldInverse).z};
  cabRays.set(truck,ray);
  return ray;
 }
 const addMesh=(mesh,m)=>{pos.setFromMatrixPosition(m);const d=pos.distanceTo(cam);if(mesh.geometry.type==='PlaneGeometry'&&mesh.geometry.parameters.width>5000)return;if(d>440&&mesh.geometry.type!=='ConeGeometry'&&mesh.geometry.type!=='SphereGeometry')return;if(d>1000)return;const geom=mesh.geometry;if(!geom.boundingSphere)geom.computeBoundingSphere();sphere.copy(geom.boundingSphere).applyMatrix4(m);if(!frustum.intersectsSphere(sphere))return;const verts=geom.attributes.position,idx=geom.index,material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;if(!verts||!material?.color)return;const n=idx?idx.count:verts.count,color=material.color;let base=mesh.userData?.dynamicPaint?null:this.colors.get(material);if(!base){const srgb=color.clone().convertLinearToSRGB();base=[Math.round(srgb.r*255),Math.round(srgb.g*255),Math.round(srgb.b*255)];this.colors.set(material,base);}// paint changes are reflected without keeping stale cached colors
 if(mesh.userData?.dynamicPaint)this.colors.delete(material);
 let truck=mesh,rotating=false;while(truck&&!truck.userData.spec){rotating=rotating||!!truck.userData.radius;truck=truck.parent;}if(rotating)truck=null;let anchor=truck;if(truck?.userData.trailer){let ancestor=mesh;while(ancestor&&ancestor!==truck){if(ancestor===truck.userData.trailer){anchor=ancestor;break;}ancestor=ancestor.parent;}}const reference=anchor?new THREE.Vector3().setFromMatrixPosition(anchor.matrixWorld):null,rear=anchor?new THREE.Vector3().setFromMatrixColumn(anchor.matrixWorld,2).normalize():null,referenceDepth=reference?-(view[2]*reference.x+view[6]*reference.y+view[10]*reference.z+view[14]):0;// Compare front trim, windows and the cab on the same ray, like rear doors.
 const ray=truck&&anchor===truck&&truck.userData.layout?cabRay(truck):null;
 calls++;if(mesh.userData.ground){const corners=[[-.5,.5,-.5],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5]],q=corners.map(v=>{p.set(...v).applyMatrix4(m);const depth=view[2]*p.x+view[6]*p.y+view[10]*p.z+view[14];const wx=p.x,wz=p.z;p.applyMatrix4(matrix);return [(.5+p.x*.5)*w,(.5-p.y*.5)*h,depth,p.z,wx,wz];});if(q.some(v=>v[2]>-.3))return;const depth=-q.reduce((a,b)=>a+b[2],0)/4,fog=clamp((depth-60)/470,0,.92),beam=this.night?headlightIntensity(pos,this.headlightBeam):0,rgb=base.map((v,k)=>Math.round(v*(this.night?.4+beam*1.15:1)*(1-fog)+(this.night?[7,22,36]:[171,189,176])[k]*fog)),color=`rgb(${rgb.join(',')})`;let gradient=null;if(this.night&&this.headlightBeam?.enabled){const ends=[[q[0],q[3]],[q[1],q[2]]].map(([a,b])=>{const glow=headlightIntensity({x:(a[4]+b[4])/2,z:(a[5]+b[5])/2},this.headlightBeam),fog=clamp((-(a[2]+b[2])/2-60)/470,0,.92),rgb=base.map((v,k)=>Math.round(v*(.4+glow*1.15*[1,.96,.8][k])*(1-fog)+[7,22,36][k]*fog));return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,color:`rgb(${rgb.join(',')})`};});gradient=ends;}polys.push({A:q[0],B:q[1],C:q[2],D:q[3],depth,layer:mesh.userData.groundLayer,color,gradient});return;}const image=canvasMap(material,base),projected=[];for(let j=0;j<verts.count;j++){p.fromBufferAttribute(verts,j).applyMatrix4(m);const depth=view[2]*p.x+view[6]*p.y+view[10]*p.z+view[14];p.applyMatrix4(matrix);projected.push([(.5+p.x*.5)*w,(.5-p.y*.5)*h,depth,p.z]);}
 for(let j=0;j<n;j+=3){const ai=idx?idx.getX(j):j,bi=idx?idx.getX(j+1):j+1,ci=idx?idx.getX(j+2):j+2;
 let A=projected[ai],B=projected[bi],C=projected[ci],D;
 if(A[2]>-.3||B[2]>-.3||C[2]>-.3){
  if(!mesh.userData.faceTints||(A[2]>-.3&&B[2]>-.3&&C[2]>-.3))continue;
  const world=[ai,bi,ci].map(i=>new THREE.Vector3().fromBufferAttribute(verts,i).applyMatrix4(m));
  [A,B,C,D]=clipStructure([A,B,C],world,matrix,w,h);
 }
 if(A[3]>1&&B[3]>1&&C[3]>1)continue;if(!D&&((A[0]<0&&B[0]<0&&C[0]<0)||(A[0]>w&&B[0]>w&&C[0]>w)||(A[1]<0&&B[1]<0&&C[1]<0)||(A[1]>h&&B[1]>h&&C[1]>h)))continue;const cross=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(cross>0&&material.side!==THREE.DoubleSide)continue;a.fromBufferAttribute(verts,ai).applyMatrix4(m);b.fromBufferAttribute(verts,bi).applyMatrix4(m);c.fromBufferAttribute(verts,ci).applyMatrix4(m);normal.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a)).normalize();
 if(mesh.userData.faceTints&&cross>0)normal.negate();
 const light=material.isMeshBasicMaterial?1:(.45+Math.max(0,normal.dot(lightDirection))*.55+Math.pow(Math.max(0,normal.dot(shineDirection)),18)*(material.metalness||0)*.5)*(this.night?.6+headlightIntensity(p.copy(a).add(b).add(c).multiplyScalar(1/3),this.headlightBeam)*.9:1),centroid=-(A[2]+B[2]+C[2])/3,
 depth=ray&&normal.dot(ray.front)>.995&&ray.front.dot(cam)>ray.front.dot(ray.nose)
  ?rearFaceDepth(a,normal,cam,ray.nose,ray.front,ray.noseDepth,centroid)
  :ray&&normal.dot(ray.side)>.995&&ray.side.dot(cam)>ray.side.dot(ray.door)&&Math.abs(ray.front.dot(a)-ray.front.dot(ray.door))<1.65
  ?rearFaceDepth(a,normal,cam,ray.door,ray.side,ray.doorDepth,centroid)
  :rearFaceDepth(a,normal,cam,reference,rear,referenceDepth,centroid),fog=clamp((depth-60)/470,0,.92),rgb=(mesh.userData.faceTints?.[Math.floor(j/6)]||base).map((v,k)=>Math.round(v*light*(1-fog)+(this.night?[7,22,36]:[171,189,176])[k]*fog));const uv=geom.attributes.uv,texture=image&&uv?{image,source:[ai,bi,ci].map(i=>[uv.getX(i)*image.width,(1-uv.getY(i))*image.height])}:null;polys.push({A,B,C,D,structure:!!mesh.userData.faceTints,depth:depth-(mesh.userData.artPanel?.015:0),texture,tint:light,opacity:material.opacity,layer:mesh.userData.contactShadow?2.8:3,color:`rgb(${rgb.join(',')})`});}}
 scene.traverse(o=>{if(!o.isMesh||!o.visible)return;let parent=o.parent;while(parent){if(!parent.visible)return;parent=parent.parent;}if(o.isInstancedMesh){for(let i=0;i<o.count;i++){o.getMatrixAt(i,im);world.multiplyMatrices(o.matrixWorld,im);pos.setFromMatrixPosition(world);if(pos.distanceTo(cam)<320)addMesh(o,world);}}else addMesh(o,o.matrixWorld);});
 // Terrain under the visible road; projected scene geometry adds depth above it.
 if(this.drawSky){this.drawSky(ctx,w,h);}else if(scene.background){ctx.fillStyle=this.palette?.grass||'#7c8f65';const horizon=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,2).multiplyScalar(-10000).add(camera.position);horizon.y=0;horizon.applyMatrix4(matrix);const groundY=clamp((.5-horizon.y*.5)*h,0,h);ctx.fillRect(0,groundY,w,h-groundY);}polys.sort((a,b)=>a.layer-b.layer||b.depth-a.depth);for(const p of polys){ctx.globalAlpha=p.opacity??1;ctx.fillStyle=p.color;if(p.gradient){const [a,b]=p.gradient,g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,a.color);g.addColorStop(1,b.color);ctx.fillStyle=g;}ctx.beginPath();ctx.moveTo(p.A[0],p.A[1]);ctx.lineTo(p.B[0],p.B[1]);ctx.lineTo(p.C[0],p.C[1]);if(p.D)ctx.lineTo(p.D[0],p.D[1]);ctx.closePath();if(p.texture){ctx.save();textureClip(ctx,p);ctx.clip();drawTextureTriangle(ctx,p);ctx.restore();if(p.tint<1){ctx.fillStyle=`rgba(0,8,14,${1-p.tint})`;ctx.fill();}}else{
 ctx.fill();
 if(p.structure){ctx.lineWidth=.65;ctx.strokeStyle=p.color;ctx.stroke();}
 }}this.info.render={calls,triangles:polys.length};this.domElement.dataset.renderMs=(performance.now()-renderStart).toFixed(1);this.domElement.dataset.triangles=String(polys.length);ctx.restore();
 }
}
function clamp(n,a,b){return Math.max(a,Math.min(b,n));}

// Affine UV interpolation for the lightweight Canvas fallback (WebGL stays perspective-correct).
function drawTextureTriangle(ctx,p){const [[u,v],[s,t],[q,r]]=p.texture.source,[A,B,C]=[p.A,p.B,p.C],det=(s-u)*(r-v)-(q-u)*(t-v);if(Math.abs(det)<.000001)return;const a=((B[0]-A[0])*(r-v)-(C[0]-A[0])*(t-v))/det,b=((B[1]-A[1])*(r-v)-(C[1]-A[1])*(t-v))/det,c=((C[0]-A[0])*(s-u)-(B[0]-A[0])*(q-u))/det,d=((C[1]-A[1])*(s-u)-(B[1]-A[1])*(q-u))/det;ctx.transform(a,b,c,d,A[0]-a*u-c*v,A[1]-b*u-d*v);ctx.drawImage(p.texture.image,0,0);}

function textureClip(ctx,p){const points=[p.A,p.B,p.C],cx=points.reduce((s,v)=>s+v[0],0)/3,cy=points.reduce((s,v)=>s+v[1],0)/3;ctx.beginPath();points.forEach(([x,y],i)=>{const length=Math.max(.01,Math.hypot(x-cx,y-cy)),xx=x+(x-cx)/length*.45,yy=y+(y-cy)/length*.45;i?ctx.lineTo(xx,yy):ctx.moveTo(xx,yy);});ctx.closePath();}
