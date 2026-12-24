import * as T from 'three';
import {StreetProbe} from './probe.ts';
import {air} from './weather.ts';
import {roadLighting} from './night.ts';

// Keep Three's usual lighting loop, replacing only the sun's shadow lookup.
// Fade before each orthographic map edge, including the sides of the view.
const sunlight=T.ShaderChunk.lights_fragment_begin.replace(
  /directLight\.color \*= [^\n]*getShadow\( directionalShadowMap\[ i \][^\n]*;/,
  `#if NUM_DIR_LIGHT_SHADOWS == 2
    #if UNROLLED_LOOP_INDEX == 0
    if(directLight.visible && receiveShadow){
      vec2 edge=abs(vDirectionalShadowCoord[0].xy*2.-1.);
      float blend=smoothstep(.70,.96,max(edge.x,edge.y));
      float closeShade=1.,wideShade=1.;
      if(blend<1.){
        closeShade=getShadow(directionalShadowMap[0],directionalLightShadow.shadowMapSize,
          directionalLightShadow.shadowIntensity,directionalLightShadow.shadowBias,
          directionalLightShadow.shadowRadius,vDirectionalShadowCoord[0]);
      }
      if(blend>0.){
        DirectionalLightShadow wide=directionalLightShadows[1];
        wideShade=getShadow(directionalShadowMap[1],wide.shadowMapSize,wide.shadowIntensity,
          wide.shadowBias,wide.shadowRadius,vDirectionalShadowCoord[1]);
        wideShade=mix(wideShade,1.,smoothstep(215.,275.,length(vViewPosition)));
      }
      directLight.color*=mix(closeShade,wideShade,blend);
    }
    #endif
  #else
    $&
  #endif`);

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
    const lamp=m.userData.tramLamp?m.name:m.name==='car-trim'?'car':'';
    const pane=lamp==='glass'||lamp==='sky';
    m.customProgramCacheKey=()=>key+'-city-finish-'+surface+lamp;
    m.onBeforeCompile=(shader,renderer)=>{
      original.call(m,shader,renderer);
      shader.uniforms.finishMap={value:this.map};
      shader.uniforms.finishAmount=this.strength;
      shader.uniforms.roadRain=air.wetness;
      shader.uniforms.roadSnow=air.snowCover;
      shader.uniforms.lampLevel=roadLighting.level;
      shader.uniforms.lampMap=roadLighting.texture;
      shader.uniforms.lampOrigin=roadLighting.origin;
      shader.uniforms.streetEnv=this.probe.map;
      shader.uniforms.streetHistory=this.probe.history;
      shader.uniforms.previousOrigin=this.probe.oldCentre;
      shader.uniforms.probeMix=this.probe.mix;
      shader.uniforms.probeReady=this.probe.enabled;
      shader.uniforms.probeOrigin=this.probe.centre;
      if(surface<=0){
        const [colour,normal,arm]=this.roadMaps();
        shader.uniforms.asphaltColour={value:colour};
        shader.uniforms.asphaltNormal={value:normal};
        shader.uniforms.asphaltARM={value:arm};
      }
      shader.defines={...shader.defines,CITY_LAYER:surface};
      const eye=pane?'varying vec3 localEye;\n':'';
      shader.vertexShader=eye+'varying vec3 finishPoint;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nfinishPoint='+
          (surface<=0?'(modelMatrix*vec4(position,1.)).xyz;':'position;')+
          (pane?'localEye=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz)-position;':''));
      shader.fragmentShader=eye+'uniform float lampLevel; uniform vec2 lampOrigin; uniform sampler2D lampMap;\n'+
        'uniform float roadRain,roadSnow,probeMix; uniform samplerCube streetEnv,streetHistory; uniform bool probeReady; uniform vec3 probeOrigin,previousOrigin;\n'+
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
            float damp=mix(smoothstep(.33,.8,wear*.65+aggregate*.35),1.,roadRain);
            // Blend scans at the three nearest triangular lattice vertices.
            // Shared vertices keep both sides of each triangle edge continuous.
            vec2 roadUV=finishPoint.xz/3.;
            vec2 gx=dFdx(roadUV),gy=dFdy(roadUV);
            vec2 grid=mat2(1.,0.,-.57735,1.1547)*roadUV*1.35;
            vec2 cell=floor(grid),f=fract(grid);
            float upper=step(1.,f.x+f.y);
            vec2 w=mix(f,1.-f,upper);
            vec3 weights=max(vec3(1.-w.x-w.y,w),vec3(0.));
            weights*=weights;
            weights/=dot(weights,vec3(1.));
            vec3 arm=vec3(0.),stone=vec3(0.);
            vec2 grain=vec2(0.);
            for(int i=0;i<3;i++){
              vec2 axis=i==1?vec2(1.,0.):vec2(0.,1.);
              vec2 corner=i==0?vec2(upper):mix(axis,1.-axis,upper);
              vec3 seed=fract((cell+corner).xyx*vec3(.1031,.1030,.0973));
              seed+=dot(seed,seed.yxz+33.33);
              vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
              float angle=rnd.z*6.2831853;
              float cs=cos(angle),sn=sin(angle);
              mat2 spin=mat2(cs,sn,-sn,cs);
              vec2 uv=spin*roadUV+rnd.xy;
              // Differentiate before applying the random transform to avoid mip seams.
              vec2 dx=spin*gx,dy=spin*gy;
              arm+=weights[i]*textureGrad(asphaltARM,uv,dx,dy).rgb;
              stone+=weights[i]*textureGrad(asphaltColour,uv,dx,dy).rgb;
              grain+=weights[i]*((textureGrad(asphaltNormal,uv,dx,dy).rg-.502)*spin);
            }
            if(arm.r>.001){
              detail.rg=.502+grain;
              diffuseColor.rgb*=mix(vec3(1.),clamp(stone*7.5,.48,1.6)*arm.r,.72);
              roughnessFactor=mix(arm.g,.23,damp*.84);
            }
            diffuseColor.rgb*=mix(.95,.62,damp);
            // Wet aggregate still scatters light. Reserve clearer reflections
            // for shallow pools, which spread as rainfall increases.
            float basin=wear*.65+aggregate*.35;
            float puddle=smoothstep(.72-.14*roadRain,.86-.14*roadRain,basin);
            float wetRoughness=mix(.49,.27,puddle*roadRain);
            roughnessFactor=mix(roughnessFactor,wetRoughness,roadRain);
          #elif CITY_LAYER <= 4
            vec2 tile=finishPoint.xz*vec2(1.6,2.4);
            tile.x+=.5*mod(floor(tile.y),2.);
            vec2 edge=abs(fract(tile+.5)-.5);
            vec2 aa=max(fwidth(tile),vec2(.001));
            vec2 joint=smoothstep(vec2(.006),.008+aa,edge);
            diffuseColor.rgb*=1.-.27*(1.-joint.x*joint.y)*(1.-smoothstep(.05,.4,max(aa.x,aa.y)));
          #endif
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.81,.88),roadSnow*smoothstep(.12,.65,wear*.5+aggregate*.5));
          roughnessFactor=mix(roughnessFactor,.88,roadSnow);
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
      `).replace('#include <lights_fragment_begin>',sunlight).replace('#include <opaque_fragment>',`
        // Replace only the indirect specular lobe near the tram. Retain
        // the prefiltered sky on rough and distant surfaces.
        if(probeReady&&roughnessFactor<.58){
          vec3 viewer=normalize(vViewPosition);
          vec3 worldRay=inverseTransformDirection(reflect(-viewer,normal),viewMatrix);
          vec3 surfacePoint=cameraPosition-transpose(mat3(viewMatrix))*vViewPosition;
          vec3 origin=mix(previousOrigin,probeOrigin,probeMix);
          vec3 delta=surfacePoint-origin;
          float blend=(1.-smoothstep(20.,72.,length(delta)))*(1.-smoothstep(.2,.58,roughnessFactor));
          // Estimate the reflected facade hit in world space so wet paving
          // responds to camera travel even between completed captures.
          vec3 hit=surfacePoint+worldRay*28.;
          float lod=roughnessFactor*6.;
          vec3 radiance=textureLod(streetEnv,hit-probeOrigin,lod).rgb;
          if(probeMix<1.)radiance=mix(textureLod(streetHistory,hit-previousOrigin,lod).rgb,radiance,probeMix);
          vec3 f=mix(material.specularColorBlended,vec3(1.),pow(1.-saturate(dot(viewer,normal)),5.));
          #if CITY_LAYER <= 0
            f*=mix(1.,.52,roadRain);
          #endif
          outgoingLight+=blend*(radiance*f-reflectedLight.indirectSpecular);
        }
        #if CITY_LAYER != 99
          if(lampLevel>0.){
            vec3 location=cameraPosition-transpose(mat3(viewMatrix))*vViewPosition;
            vec2 uvLamp=(location.xz-lampOrigin)/256.;
            vec2 lightPair=texture2D(lampMap,uvLamp).rg;
            float edgeFade=1.-smoothstep(.42,.49,max(abs(uvLamp.x-.5),abs(uvLamp.y-.5)));
            outgoingLight+=diffuseColor.rgb*lampLevel*edgeFade*
              (lightPair.r*vec3(1.15,.72,.35)+lightPair.g*vec3(.86,.95,1.));
          }
        #endif
        ${pane?`
          // Project the solid model's panes onto successive interior planes.
          // Keep the front windscreen dim so the driver can see out at night.
          bool sidePane=abs(finishPoint.x)>1.25;
          vec3 eyeRay=sidePane?localEye.zyx:localEye;
          vec2 ray=clamp(eyeRay.xy/max(.4,abs(eyeRay.z)),vec2(-2.),vec2(2.));
          vec2 windowPos=sidePane?finishPoint.zy:finishPoint.xy;
          vec2 farWall=windowPos-ray*1.65;
          float opposite=smoothstep(.04,.12,abs(fract(farWall.x*.74)-.5))
            *smoothstep(1.7,1.82,farWall.y)*(1.-smoothstep(2.38,2.52,farWall.y));
          vec3 room=mix(vec3(.82,.66,.42),vec3(.18,.24,.25),opposite);
          float strip=abs(windowPos.y-ray.y*.36-2.64);
          room+=vec3(2.2,2.,1.55)*(1.-smoothstep(.035,.065+fwidth(strip),strip));
          vec2 seat=windowPos-ray*.58;
          float back=length(vec2((fract(seat.x*1.24)-.5)*2.1,(seat.y-1.65)*2.6));
          room=mix(room,vec3(.045,.15,.23),1.-smoothstep(.91,1.,back));
          float rail=abs(fract((windowPos.x-ray.x*.24)*.68)-.5);
          room=mix(room,vec3(.85,.41,.075),1.-smoothstep(.01,.02+fwidth(rail),rail));
          float saloon=sidePane||finishPoint.z>5.?1.:.045;
          outgoingLight+=room*saloon*(.06+lampLevel*.94);
        `:lamp==='car'?`
          if(abs(finishPoint.z)>2.15&&finishPoint.y>.65&&finishPoint.y<.89)
            outgoingLight+=lampLevel*(finishPoint.z<0.?vec3(6.,5.,3.8):vec3(3.,.02,.01));
        `:lamp==='light'?'outgoingLight+=lampLevel*vec3(8.,7.,5.);':lamp==='red'?'outgoingLight+=lampLevel*vec3(4.,.02,.01);':''}
        #include <opaque_fragment>
      `);
    };
    m.needsUpdate=true;
  }
}
