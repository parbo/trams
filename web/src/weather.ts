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
  panorama:{value:null as T.Texture|null},
  skyExposure:{value:0},
  horizon:{value:new T.Color('#d3d9d9')},
  clouds:{value:noise()},
  // Brightest cloud in the panorama at (478,157) in the 1024×512 source.
  lightDir:{value:new T.Vector3(.80,.57,-.17).normalize()},
};

export const skyLight=`
  uniform sampler2D panorama;
  uniform float skyExposure;
  uniform vec3 horizon;
  uniform vec3 lightDir;
  uniform sampler2D clouds;
  vec3 overcast(vec3 dir){
    if(skyExposure>0.){
      vec2 uv=vec2(atan(dir.z,dir.x)*.159154943+.5,asin(clamp(dir.y,-1.,1.))*.318309886+.5);
      vec3 radiance=texture2D(panorama,uv).rgb*skyExposure;
      return mix(horizon,radiance,smoothstep(0.,.14,abs(dir.y)));
    }
    float altitude=max(dir.y,0.);
    vec2 p=dir.xz/(altitude+.085)*vec2(.014,.019);
    float n=.5*texture2D(clouds,p).r+.27*texture2D(clouds,p*2.7).r
           +.15*texture2D(clouds,p*6.4).r+.08*texture2D(clouds,p*15.3).r;
    float glow=pow(max(0.,dot(dir,lightDir)),7.);
    vec3 sheet=mix(vec3(.19,.255,.32),vec3(.75,.79,.80),smoothstep(.12,.87,n));
    sheet+=glow*vec3(.38,.315,.23);
    return mix(horizon,sheet,smoothstep(.0,.48,altitude));
  }
`;

export const visibilityRange=1250;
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
  interior?.add(cabSun,cabSky);
  if(!hdr)return light;
  // The HDR sky drives both GGX prefiltering (Three's automatic PMREM)
  // and explicit reflection rays in the water, glass and rail shaders.
  new HDRLoader().load('/overcast.hdr',map=>{
    map.mapping=T.EquirectangularReflectionMapping;
    map.wrapS=T.RepeatWrapping;
    air.panorama.value=map;
    air.skyExposure.value=.59;
    scene.environment=map;
    scene.environmentIntensity=.43;
    diffuse.intensity=.32;
    light.intensity=1.6;
    if(interior){
      interior.environment=map;
      interior.environmentIntensity=scene.environmentIntensity;
      cabSky.intensity=diffuse.intensity;
      cabSun.intensity=light.intensity;
    }
  },undefined,()=>console.warn('Using procedural overcast lighting'));
  return light;
}
