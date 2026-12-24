import * as T from 'three';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';

// A repeatable field shared by sky, reflected light and the wet rail heads.
function noise(){
  const pixels=new Uint8Array(256*256);
  let state=24059735;
  for(let i=0;i<pixels.length;i++){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    pixels[i]=state>>>24;
  }
  const map=new T.DataTexture(pixels,256,256,T.RedFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.needsUpdate=true;
  return map;
}

export const air={
  tint:{value:new T.Color(1,1,1)},
  clearSky:{value:0},
  wetness:{value:0},
  snowCover:{value:0},
  darkness:{value:0},
  panorama:{value:null as T.Texture|null},
  skyExposure:{value:0},
  horizon:{value:new T.Color('#d3d9d9')},
  clouds:{value:noise()},
  // Brightest cloud in the panorama at (478,157) in the 1024×512 source.
  lightDir:{value:new T.Vector3(.80,.57,-.17).normalize()},
};

export const skyLight=`
  uniform vec3 tint;
  uniform float clearSky;
  uniform float darkness;
  uniform sampler2D panorama;
  uniform float skyExposure;
  uniform vec3 horizon;
  uniform vec3 lightDir;
  uniform sampler2D clouds;
  vec3 cloudLayer(vec3 dir){
    if(skyExposure>0.){
      vec2 uv=vec2(atan(dir.z,dir.x)*.159154943+.5,asin(clamp(dir.y,-1.,1.))*.318309886+.5);
      vec3 radiance=texture2D(panorama,uv).rgb*skyExposure;
      return radiance;
    }
    float altitude=max(dir.y,0.);
    vec2 p=dir.xz/(altitude+.085)*vec2(.014,.019);
    float n=.5*texture2D(clouds,p).r+.27*texture2D(clouds,p*2.7).r
           +.15*texture2D(clouds,p*6.4).r+.08*texture2D(clouds,p*15.3).r;
    float glow=pow(max(0.,dot(dir,lightDir)),7.);
    vec3 sheet=mix(vec3(.19,.255,.32),vec3(.75,.79,.80),smoothstep(.12,.87,n));
    sheet+=glow*vec3(.38,.315,.23);
    return sheet;
  }
  vec3 overcast(vec3 dir){
    float sun=max(0.,dot(dir,lightDir));
    vec3 clear=mix(vec3(.74,1.05,1.45),vec3(.09,.31,.89),sqrt(abs(dir.y)));
    clear+=vec3(1.,.84,.58)*(pow(sun,60.)*.8+smoothstep(.99989,.99998,sun)*12.);
    vec3 sky=mix(cloudLayer(dir),clear,clearSky)*tint;
    float dusk=smoothstep(.15,.55,darkness)*(1.-smoothstep(.65,1.,darkness));
    sky+=vec3(.42,.14,.035)*dusk*pow(sun,5.)*exp(-abs(dir.y)*6.);
    return mix(horizon,sky,smoothstep(0.,.14,abs(dir.y)));
  }
`;

export const visibilityRange=1250;
export const times=['Day','Morning','Evening','Night'];
export const forecasts=['Overcast','Sunny','Light rain','Heavy rain','Snow','Fog'];

export function conditions(time:string,weather:string){
  const night=time==='Night',evening=time==='Evening',morning=time==='Morning';
  const sunny=weather==='Sunny',snow=weather==='Snow',fog=weather==='Fog';
  const rain=weather==='Heavy rain'?1:weather==='Light rain'?.55:0;
  const shade=fog?.72:snow?.96:1-.55*rain;
  const daylight=night?.065:evening?.47:morning?.77:1;
  const tint=new T.Color(night?'#95bbff':evening?'#b9ceee':morning?'#ffddb1':'#ffffff').multiplyScalar(daylight*shade);
  const horizon=new T.Color(sunny?'#bfddff':snow?'#e4edf5':'#d3d9d9').multiply(tint);
  const density=fog?.0105:snow?.0048:rain?.0018+rain*.003:sunny?.00084:.00148;
  return {night,evening,morning,sunny,snow,rain,tint,horizon,density,ambient:daylight*shade,
    direct:(night?.11:evening?.62:morning?.85:1)*(sunny?2.45:fog?.14:snow?.32:1-.86*rain)};
}

export function lightCity(scene:T.Scene,hdr=true,interior?:T.Scene){
  scene.background=air.horizon.value;
  scene.fog=new T.FogExp2(air.horizon.value,.00148);
  const diffuse=new T.HemisphereLight('#f0f5ff','#96938a',3.05);
  const light=new T.DirectionalLight('#fff0d6',1.14);
  light.position.copy(air.lightDir.value).multiplyScalar(700);
  const sky=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:air,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
      }`,
    fragmentShader:skyLight+`
      varying vec3 ray;
      void main(){
        gl_FragColor=vec4(overcast(normalize(ray)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  // Only shade pixels left uncovered by opaque city geometry.
  sky.frustumCulled=false;
  sky.renderOrder=1000;
  scene.add(diffuse,light,sky);
  const cabSun=light.clone(),cabSky=diffuse.clone();
  const cabFill=new T.HemisphereLight(0xffefd5,0x939fae,0);
  interior?.add(cabSun,cabSky,cabFill);
  let time='Day',weather='Overcast';
  function set(t:string,w:string){
    time=t;weather=w;
    const c=conditions(t,w);
    air.tint.value.copy(c.tint);
    air.horizon.value.copy(c.horizon);
    air.clearSky.value=c.sunny?1:0;
    air.wetness.value=c.rain;
    air.snowCover.value=Number(c.snow);
    air.darkness.value=c.night?1:c.evening?.58:c.morning?.16:0;
    air.lightDir.value.set(c.evening?-.8:.8,c.evening||c.morning?.25:.57,-.17).normalize();
    light.position.copy(air.lightDir.value).multiplyScalar(700);
    light.color.set(c.night?'#aecaff':c.evening?'#ffdbb0':c.morning?'#ffd19b':'#fff0d6');
    light.intensity=(scene.environment?1.6:1.14)*c.direct;
    diffuse.intensity=(scene.environment? .32:3.05)*c.ambient;
    scene.environmentIntensity=.43*c.ambient;
    const fog=scene.fog as T.FogExp2;
    fog.color.copy(c.horizon);
    fog.density=c.density;
    cabSun.color.copy(light.color);
    cabSun.position.copy(light.position);
    cabSky.intensity=Math.max(.22,diffuse.intensity);
    cabFill.intensity=.95*air.darkness.value;
    cabSun.intensity=Math.max(.23,light.intensity);
    if(interior)interior.environmentIntensity=Math.max(.13,scene.environmentIntensity);
  }
  if(hdr)new HDRLoader().load('/overcast.hdr',map=>{
    map.mapping=T.EquirectangularReflectionMapping;
    map.wrapS=T.RepeatWrapping;
    air.panorama.value=map;
    air.skyExposure.value=.59;
    scene.environment=map;
    if(interior)interior.environment=map;
    set(time,weather);
  },undefined,()=>console.warn('Using procedural overcast lighting'));
  return {light,set};
}

// Recycle a camera-centred volume of drops in world space. Only the main
// outdoor pass sees it, so no drops are drawn over the desk or controls.
export class Precipitation {
  private uniforms={seconds:{value:0},flakes:{value:0},strength:{value:0}};
  readonly mesh:T.InstancedMesh;
  constructor(){
    const mat=new T.ShaderMaterial({
      uniforms:this.uniforms,transparent:true,depthWrite:false,
      vertexShader:`
        uniform float seconds,flakes,strength;
        varying vec2 coord;
        varying float opacity;
        void main(){
          float i=float(gl_InstanceID);
          vec3 seed=fract(vec3(i*.618034,i*.414214,i*.732051));
          vec3 box=vec3(42.,26.,42.);
          vec3 velocity=mix(vec3(1.+strength*2.,-17.-seed.z*5.,.65),vec3(.75,-1.7-seed.z,.26),flakes);
          vec3 offset=seed*box+velocity*seconds;
          offset.x+=flakes*sin(seconds*1.6+i)*.55;
          vec3 p=mod(offset-cameraPosition+box*.5,box)-box*.5;
          float d=length(p);
          opacity=smoothstep(1.7,3.8,d)*(1.-smoothstep(11.,20.,d));
          vec3 v=mat3(viewMatrix)*p;
          vec2 dir=normalize((mat3(viewMatrix)*velocity).xy+vec2(.0001));
          vec2 side=vec2(dir.y,-dir.x);
          coord=uv*2.-1.;
          float width=mix(.009,.034,flakes)*(.65+seed.x);
          v.xy+=side*coord.x*width+dir*coord.y*mix(.13+.12*strength,width,flakes);
          gl_Position=projectionMatrix*vec4(v,1.);
        }`,
      fragmentShader:`
        uniform float flakes,strength;
        varying vec2 coord;
        varying float opacity;
        void main(){
          float alpha=(1.-smoothstep(.15,1.,length(coord)))*opacity;
          gl_FragColor=vec4(vec3(.74,.84,.96),alpha*mix(.24+.2*strength,.93,flakes));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    });
    this.mesh=new T.InstancedMesh(new T.PlaneGeometry(),mat,12500);
    this.mesh.frustumCulled=false;
    this.mesh.visible=false;
    this.mesh.renderOrder=1100;
  }
  update(clock:number,low:boolean){
    const rain=air.wetness.value,snow=air.snowCover.value;
    this.mesh.visible=!!(rain||snow);
    this.mesh.count=Math.floor((snow?7600:rain===1?12500:rain?3900:0)*(low?.48:1));
    this.uniforms.seconds.value=clock%1024;
    this.uniforms.flakes.value=snow;
    this.uniforms.strength.value=rain;
  }
}
