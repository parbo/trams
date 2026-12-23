import * as T from 'three';
import {StreetProbe} from './probe.ts';

// Pack signed tangent normals in RG and microsurface roughness in B.
// Tile the height field before differentiation so mipmaps have no seam.
export function surfaceMap(){
  const size=256,field=new Float32Array(size*size);
  let seed=127;
  for(let step=1;step<=32;step*=2){
    const n=size/step;
    const values=Float32Array.from({length:n*n},()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296-.5;
    });
    const read=(x:number,y:number)=>values[(x%n)+(y%n)*n];
    for(let i=0;i<field.length;i++){
      const u=(i%size)/step,v=Math.floor(i/size)/step;
      const x=Math.floor(u),y=Math.floor(v);
      const row=(j:number)=>T.MathUtils.lerp(read(x,j),read(x+1,j),u-x);
      field[i]+=T.MathUtils.lerp(row(y),row(y+1),v-y);
    }
  }
  const pixels=new Uint8Array(field.length*4);
  const height=(x:number,y:number)=>field[(x&255)+(y&255)*size];
  for(let i=0;i<field.length;i++){
    const x=i%size,y=Math.floor(i/size);
    pixels.set([128+48*(height(x-1,y)-height(x+1,y)),128+48*(height(x,y-1)-height(x,y+1)),
      T.MathUtils.clamp(128+field[i]*60,0,255),255],4*i);
  }
  const texture=new T.DataTexture(pixels,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export class CityFinish {
  readonly probe=new StreetProbe();
  private map=surfaceMap();
  private asphalt?:T.Texture[];
  private roadMaps(){
    return this.asphalt??=['diff','nor_gl','arm'].map(name=>{
      const map=new T.TextureLoader().load('/asphalt-'+name+'.jpg');
      if(name==='diff')map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.anisotropy=4;
      return map;
    });
  }
  private materials=new WeakSet<T.Material>();
  private nodes=new WeakSet<T.Object3D>();
  readonly strength={value:1};
  // Subscribe once, including children attached after a tile or GLB arrives.
  watch(node:T.Object3D){
    if(this.nodes.has(node))return;
    this.nodes.add(node);
    if(node instanceof T.Mesh){
      for(const m of Array.isArray(node.material)?node.material:[node.material]){
        if(m instanceof T.MeshStandardMaterial){
          node.receiveShadow=true;
          if(!m.transparent&&!m.polygonOffset)node.castShadow=true;
        }
        this.apply(m);
      }
    }
    node.addEventListener('childadded',e=>this.watch(e.child));
    for(const child of node.children)this.watch(child);
  }
  apply(m:T.Material){
    if(!(m instanceof T.MeshStandardMaterial)||this.materials.has(m))return;
    this.materials.add(m);
    const original=m.onBeforeCompile,key=m.customProgramCacheKey();
    const surface=m.polygonOffset?m.polygonOffsetUnits:99;
    if(m.name==='blue'||m.name==='cream')m.roughness=.32;
    if(m.name==='glass')m.roughness=.12;
    m.customProgramCacheKey=()=>key+'-city-finish-'+surface;
    m.onBeforeCompile=(shader,renderer)=>{
      original.call(m,shader,renderer);
      shader.uniforms.finishMap={value:this.map};
      shader.uniforms.finishAmount=this.strength;
      shader.uniforms.streetEnv=this.probe.map;
      shader.uniforms.probeReady=this.probe.enabled;
      shader.uniforms.probeOrigin=this.probe.centre;
      if(surface<=0){
        const [colour,normal,arm]=this.roadMaps();
        shader.uniforms.asphaltColour={value:colour};
        shader.uniforms.asphaltNormal={value:normal};
        shader.uniforms.asphaltARM={value:arm};
      }
      shader.defines={...shader.defines,CITY_LAYER:surface};
      shader.vertexShader='varying vec3 finishPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nfinishPoint=position;');
      shader.fragmentShader='uniform samplerCube streetEnv; uniform bool probeReady; uniform vec3 probeOrigin;\n'+
        'varying vec3 finishPoint; uniform sampler2D finishMap,asphaltColour,asphaltNormal,asphaltARM; uniform float finishAmount;\n'+
        shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Object-space mapping also covers meshes without authored UVs.
        #if CITY_LAYER != 99
          vec2 detailUV=finishPoint.xz*.58;
        #else
          vec2 detailUV=(finishPoint.xy+finishPoint.z*vec2(.72,-.83))*.62;
        #endif
        vec3 detail=texture2D(finishMap,detailUV).rgb;
        float amount=finishAmount*(1.-smoothstep(20.,95.,length(vViewPosition)));
        #if CITY_LAYER != 99
          float aggregate=texture2D(finishMap,detailUV*.18).b;
          float wear=texture2D(finishMap,detailUV*.035).b;
          diffuseColor.rgb*=clamp(.65+.38*(detail.b-.5)+.39*(aggregate-.5)+.31*wear,.42,1.15);
          #if CITY_LAYER <= 0
            // Polished aggregate and patchy dampness on asphalt and track beds.
            float damp=smoothstep(.33,.8,wear*.65+aggregate*.35);
            vec2 roadUV=finishPoint.xz/3.;
            vec3 arm=texture2D(asphaltARM,roadUV).rgb;
            vec3 stone=texture2D(asphaltColour,roadUV).rgb;
            if(arm.r>.001){
              detail.rg=texture2D(asphaltNormal,roadUV).rg;
              diffuseColor.rgb*=clamp(stone*7.5,.32,1.8)*arm.r;
              roughnessFactor=mix(arm.g,.23,damp*.84);
            }
            diffuseColor.rgb*=mix(.95,.62,damp);
          #elif CITY_LAYER <= 4
            vec2 tile=finishPoint.xz*vec2(1.6,2.4);
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 edge=abs(fract(tile+.5)-.5);
            vec2 aa=max(fwidth(tile),vec2(.001));
            vec2 joint=smoothstep(vec2(.006),.008+aa,edge);
            diffuseColor.rgb*=1.-.27*(1.-joint.x*joint.y)*(1.-smoothstep(.05,.4,max(aa.x,aa.y)));
          #endif
        #endif
        #ifndef USE_ROUGHNESSMAP
          roughnessFactor=clamp(roughnessFactor*(1.+amount*((detail.b-.5)*.54-.04)),.055,1.);
        #endif
        #ifndef USE_NORMALMAP
        {
          vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);
          vec3 c=cross(b,normal),d=cross(normal,a);
          vec2 du=dFdx(detailUV),dv=dFdy(detailUV);
          vec3 U=c*du.x+d*dv.x,V=c*du.y+d*dv.y;
          float norm=inversesqrt(max(max(dot(U,U),dot(V,V)),1.e-16));
          vec2 slope=(detail.rg-vec2(.502))*amount*.42*roughnessFactor;
          normal=normalize(normal+(U*slope.x+V*slope.y)*norm);
        }
        #endif
      `).replace('#include <opaque_fragment>',`
        // Replace only the indirect specular lobe near the tram. Retain
        // the prefiltered sky on rough and distant surfaces.
        if(probeReady&&roughnessFactor<.58){
          vec3 viewer=normalize(vViewPosition);
          vec3 worldRay=inverseTransformDirection(reflect(-viewer,normal),viewMatrix);
          vec3 delta=cameraPosition-probeOrigin-transpose(mat3(viewMatrix))*vViewPosition;
          float blend=(1.-smoothstep(20.,72.,length(delta)))*(1.-smoothstep(.2,.58,roughnessFactor));
          vec3 radiance=textureLod(streetEnv,worldRay,roughnessFactor*6.).rgb;
          vec3 f=mix(material.specularColorBlended,vec3(1.),pow(1.-saturate(dot(viewer,normal)),5.));
          outgoingLight+=blend*(radiance*f-reflectedLight.indirectSpecular);
        }
        #include <opaque_fragment>
      `);
    };
    m.needsUpdate=true;
  }
}
