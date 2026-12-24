import * as THREE from './vendor/three.module.js';

function smooth(a,b,x){
 const u=Math.max(0,Math.min(1,(x-a)/(b-a)));
 return u*u*(3-2*u);
}
// The time of day belongs to the journey, independent of frame rate or pauses.
export function sunset(kind,night,progress){
 return !night&&kind==='clear'?smooth(.16,.98,progress):0;
}
export function automaticLights(kind,night,dusk,shade){
 return night||kind!=='clear'||dusk>=.68||shade>0;
}

// A single periodic 128 KiB mask. Red stores cloud mass, green the sunlit rim,
// blue small-scale turbulence (also used by puddles), alpha the star field.
export function skyMask(){
 const w=256,h=128,bytes=new Uint8Array(w*h*4);
 let seed=267;
 function next(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
 const grid=Float32Array.from({length:w*h},next);
 function sample(x,y){return grid[((y+h)%h)*w+(x+w)%w];}
 function noise(x,y,n){
  const a=x-x%n,b=y-y%n,u=smooth(0,n,x-a),v=smooth(0,n,y-b);
  return (1-v)*((1-u)*sample(a,b)+u*sample(a+n,b))
      +v*((1-u)*sample(a,b+n)+u*sample(a+n,b+n));
 }
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
  const detail=.47*noise(x,y,4)+.31*noise(x,y,2)+.22*sample(x,y);
  const mass=.38*noise(x,y,32)+.27*noise(x,y,16)+.16*noise(x,y,8)+.19*detail;
  bytes[k]=Math.round(255*mass);
  bytes[k+2]=Math.round(255*detail);
  bytes[k+3]=next()<.0035?100+155*next():0;
 }
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){
  const neighbour=((y+3)%h*w+(x+2)%w)*4;
  bytes[k+1]=Math.min(255,Math.max(0,120+6*(bytes[k]-bytes[neighbour])));
 }
 const mask=new THREE.DataTexture(bytes,w,h);
 mask.name='route/atmosphere';
 mask.wrapS=mask.wrapT=THREE.RepeatWrapping;
 mask.minFilter=mask.magFilter=THREE.LinearFilter;
 mask.needsUpdate=true;
 return mask;
}

function skyMesh(uniforms){
 // Render at far depth after opaque geometry. Only uncovered sky pixels shade.
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
 const material=new THREE.ShaderMaterial({
  depthWrite:false,toneMapped:false,uniforms,
  vertexShader:`varying vec2 screen;
   void main(){screen=.5+.5*position.xy;gl_Position=vec4(position.xy,1.,1.);}`,
  fragmentShader:`varying vec2 screen;
   uniform sampler2D uMask;
   uniform vec4 uView;
   uniform float uDrift,uDusk,uNight,uStorm,uMist,uDetail;
   void main(){
    vec2 sky=vec2((screen.x-.5)*uView.x-uView.z,screen.y-uView.y);
    float h=max(0.,sky.y);
    float upper=smoothstep(-.05,.34,h);
    float warm=smoothstep(.0,.81,uDusk);
    float late=smoothstep(.55,1.,uDusk);
    vec3 top=mix(vec3(.17,.52,.79),vec3(.32,.28,.51),uDusk);
    vec3 horizon=mix(vec3(.84,.91,.88),vec3(1.,.69,.32),warm);
    vec3 tint=mix(horizon,top,upper);
    tint=mix(tint,vec3(.99,.44,.30),late*(1.-smoothstep(.04,.22,h))*.78);
    tint=mix(tint,mix(vec3(.76,.81,.84),vec3(.22,.33,.44),upper),uStorm);
    tint=mix(tint,vec3(.72,.78,.79),uMist*.83);
    tint=mix(tint,mix(vec3(.16,.28,.39),vec3(.016,.037,.105),upper),uNight);
    vec2 sun=vec2(min(.42,uView.x*.24),.19-.105*uDusk);
    float d=length(sky-sun)+uView.w;
    vec2 uv=vec2(sky.x*.46/(1.+1.75*h)-uDrift,h*2.25+.12);
    vec4 cloud=texture2D(uMask,uv);
    float density=cloud.r;
    if(uDetail>.5){
     density+=.17*(texture2D(uMask,uv*2.7+vec2(uDrift*.7,.2)).b-.5);
    }
    float cover=smoothstep(.46,.60,density+.145*uStorm-.05*uNight);
    float rim=cloud.g*.74+cloud.b*.26;
    vec3 vapor=mix(vec3(.58,.71,.81),vec3(1.,.995,.96),rim);
    vapor=mix(vapor,mix(vec3(.42,.29,.45),vec3(1.,.73,.44),rim),uDusk);
    vapor=mix(vapor,mix(vec3(.21,.32,.41),vec3(.68,.76,.80),rim),uStorm);
    vapor=mix(vapor,vec3(.85,.86,.85),uMist);
    vapor=mix(vapor,mix(vec3(.04,.085,.14),vec3(.17,.24,.30),rim),uNight);
    if(uNight>.5&&uStorm<.5){
     vec2 stars=sky*vec2(1.25,2.5);
     stars.y+=floor(stars.x)*.37;
     tint+=texture2D(uMask,stars).a*upper*.81;
    }
    float glow=1./(1.+42.*d*d);
    vec3 gold=mix(vec3(1.,.86,.54),vec3(.99,.41,.15),uDusk);
    gold=mix(gold,vec3(.42,.68,.93),uNight);
    float shine=(1.-uStorm)*(1.-.89*uMist);
    tint+=gold*glow*(.27-.08*uNight)*shine;
    tint=mix(tint,vapor,cover*smoothstep(.012,.107,h)*(.95-.48*uMist));
    float radius=mix(.037,.026,uNight);
    float disc=1.-smoothstep(radius-.002,radius+.002,d);
    tint+=shine*(1.-cover*.68)*(gold*(.17*glow+.4/(1.+550.*d*d))+disc*vec3(1.,.93,.66));
    gl_FragColor=sRGBTransferEOTF(vec4(min(tint,vec3(1.)),1.));
    #include <colorspace_fragment>
   }`
 });
 const mesh=new THREE.Mesh(geometry,material);
 mesh.name='route/sky';mesh.frustumCulled=false;mesh.renderOrder=100;
 mesh.onBeforeRender=(renderer,scene,camera)=>{
  // Read each camera separately, including the lower-resolution rear mirrors.
  const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements;
  const tilt=m[9]/Math.max(.1,Math.hypot(m[8],m[10]));
  uniforms.uView.value.set(p[5]/p[0],.5+.5*p[5]*tilt,m[8]*.56,m[10]<0?2:0);
 };
 return mesh;
}

// Local reflections, in metres along the strip's continuous road UVs.
// No extra scene capture, light source or per-vehicle mesh.
const wetShader=`
 uniform sampler2D uMask;
 uniform float uNight,uWet,uDetail;
 uniform vec4 uRear,uTraffic;
 vec3 streak(vec2 pos,vec4 lamp,float ripple){
  float lengthwise=lamp.y-pos.y;
  float lateral=abs(abs(pos.x-lamp.x)-lamp.z)+ripple;
  float beam=smoothstep(-.35,.5,lengthwise)*(1.-smoothstep(.6,9.,lengthwise));
  float bright=beam/(1.+lateral*lateral*17.);
  return abs(lamp.w)*bright*(lamp.w<0.?vec3(.86,.043,.013):vec3(.86,.71,.41));
 }
`;
function wetRoad(shader,uniforms){
 Object.assign(shader.uniforms,uniforms);
 shader.fragmentShader=wetShader+shader.fragmentShader.replace('#include <opaque_fragment>',`
  #ifdef USE_MAP
   vec2 road=vec2(14.*vMapUv.x-7.,12.*vMapUv.y);
   vec4 ripple=texture2D(uMask,road*vec2(.041,.08));
   float grit=sampledDiffuseColor.r;
   float pool=smoothstep(.39,.65,ripple.r+.27*(.5-grit));
   float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
   vec3 reflection=mix(vec3(.084,.124,.147),vec3(.015,.030,.057),uNight);
   outgoingLight+=uWet*reflection*(.16+.58*pool)*(.16+grazing*grazing)*(.55+ripple.b);
   if(uDetail>.5){
    float warp=(ripple.b-.5)*.57;
    vec3 glints=streak(road,uRear,warp)+streak(road,uTraffic,warp);
    outgoingLight+=uWet*glints*(.17+pool*.73)*(.6+grit);
   }
  #endif
  #include <opaque_fragment>`);
}

export function createRoadAtmosphere(scene,renderer,road,hemi,sun){
 const uniforms={
  uMask:{value:null},uView:{value:new THREE.Vector4()},uDrift:{value:0},
  uDusk:{value:0},uNight:{value:0},uStorm:{value:0},uMist:{value:0},
  uWet:{value:0},uDetail:{value:0},uRear:{value:new THREE.Vector4()},
  uTraffic:{value:new THREE.Vector4()}
 };
 const direction=new THREE.Vector3();
 const fog=new THREE.Color(),ambient=new THREE.Color(),key=new THREE.Color();
 const warmFog=new THREE.Color('#ed9969'),warmAmbient=new THREE.Color('#ccafd6'),warmKey=new THREE.Color('#ff9147');
 let mesh=null,kind,night,preset,weather,wet=false;
 const originalCompile=road.onBeforeCompile,originalCacheKey=road.customProgramCacheKey;
 function setWet(on){
  if(wet===on)return;
  wet=on;
  road.onBeforeCompile=on?shader=>wetRoad(shader,uniforms):originalCompile;
  road.customProgramCacheKey=on?()=>'wet-asphalt-v1':originalCacheKey;
  road.needsUpdate=true;
 }
 // Canvas fallback uses only a gradient and a disc. It allocates no GPU maps.
 function canvasSky(ctx,w,h){
  const dusk=uniforms.uDusk.value;
  const gradient=ctx.createLinearGradient(0,0,0,h*.36);
  const upper='rgb('+Math.round(68+37*dusk)+','+Math.round(141-56*dusk)+','+Math.round(196-75*dusk)+')';
  gradient.addColorStop(0,night?'#07172e':kind==='rain'?'#40596b':kind==='mist'?'#a6b9c4':upper);
  gradient.addColorStop(1,scene.fog.color.getStyle());
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  if(kind==='clear'){
   ctx.fillStyle=night?'#dbeaff':'#ffedb7';ctx.beginPath();
   ctx.arc(.73*w,h*(.1+.08*dusk),h*(night?.024:.04),0,2*Math.PI);ctx.fill();
  }
 }
 function show(type,isNight,routeSky,lighting,atmos){
  kind=type;night=isNight;preset=lighting;weather=atmos;
  uniforms.uNight.value=+night;uniforms.uStorm.value=+(kind==='rain');
  uniforms.uMist.value=+(kind==='mist');
  fog.set(weather.sky||routeSky);
  ambient.set(night?'#a5c4f6':kind==='rain'?'#c1d9ee':preset.sky);
  key.set(night?'#9dbaff':kind==='rain'?'#c6d3de':preset.key);
  if(renderer.isWebGLRenderer){
   if(!mesh){
    uniforms.uMask.value=skyMask();
    mesh=skyMesh(uniforms);scene.add(mesh);
   }
   mesh.visible=true;scene.background=null;
   setWet(kind==='rain');
  }else{
   scene.background=fog;renderer.drawSky=canvasSky;
  }
 }
 function hide(){
  if(mesh)mesh.visible=false;
  setWet(false);
  renderer.drawSky=null;
 }
 function tick(progress,time,shade,low,reduced,pose,rear,cars,braking=false){
  const dusk=sunset(kind,night,progress);
  uniforms.uDusk.value=dusk;
  uniforms.uDetail.value=low?0:1;
  uniforms.uDrift.value=reduced?0:(time*.0017)%10;
  uniforms.uWet.value=1-shade;
  if(wet&&!low){
   uniforms.uRear.value.set(pose.x,pose.s-rear,1.02,braking?-1.6:night?-1:-.64);
   let near=null,gap=110;
   for(const car of cars){
    const distance=car.s-pose.s;
    if(distance>=0&&distance<gap){near=car;gap=distance;}
   }
   const lamp=uniforms.uTraffic.value;
   if(near){
    const bright=(1-smooth(70,110,gap))*(near.direction<0?1.25:near.braking?-1.25:-.75);
    lamp.set(near.x,near.s-near.length*.5,near.width*.36,bright);
   }else lamp.w=0;
  }
  // Blend from the unmodified outdoor values every time, including on exit.
  const light=weather.light;
  hemi.color.copy(ambient).lerp(warmAmbient,dusk);
  hemi.intensity=THREE.MathUtils.lerp(preset.hemisphere*light*(1-.22*dusk),1,shade);
  sun.color.copy(key).lerp(warmKey,dusk);
  const direct=kind==='rain'?.46:kind==='mist'?.72:1;
  sun.intensity=THREE.MathUtils.lerp(preset.sun*light*direct*(1-.34*dusk),.22,shade);
  direction.set(39,65-49*dusk,-55);
  scene.fog.color.copy(fog).lerp(warmFog,dusk);
  scene.fog.density=THREE.MathUtils.lerp(weather.fog+.0008*dusk,.0019,shade);
  return automaticLights(kind,night,dusk,shade);
 }
 function dispose(){
  hide();
  if(!mesh)return;
  mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh=null;
  uniforms.uMask.value.dispose();uniforms.uMask.value=null;
 }
 return {show,hide,tick,dispose,direction,get dusk(){return uniforms.uDusk.value;}};
}
