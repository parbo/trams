import * as T from 'three';
import {air,skyLight} from './weather.ts';

// Keep both running surfaces in one draw. UV.x measures metres from the
// centre of each steel head, positive towards the groove inside the gauge.
export function runningRails(points:T.Vector3[]){
  const positions:number[]=[],indices:number[]=[],uv:number[]=[];
  const up=new T.Vector3(0,1,0),side=new T.Vector3(),v=new T.Vector3();
  let distance=0;
  points.forEach((p,i)=>{
    if(i)distance+=p.distanceTo(points[i-1]);
    side.subVectors(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]).cross(up).normalize();
    for(const sign of [-1,1]){
      for(const edge of [-1,1]){
        v.copy(p).addScaledVector(side,sign*.7175+edge*.085);
        positions.push(v.x,v.y,v.z);
        uv.push(-edge*sign*.085,distance);
      }
      if(i){
        const n=positions.length/3-2;
        indices.push(n-4,n-3,n,n-3,n+1,n);
      }
    }
  });
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export const steel=new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:air,
  vertexShader:`
    varying vec3 world,up;
    varying vec2 track;
    void main(){
      track=uv;
      up=mat3(modelMatrix)*normal;
      world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
  fragmentShader:skyLight+`
    varying vec3 world,up;
    varying vec2 track;
    void main(){
      vec3 eye=cameraPosition-world;
      float d=length(eye);
      vec3 viewDir=normalize(eye);
      vec3 n=normalize(up);
      vec3 reflected=reflect(-viewDir,n);
      float grazing=pow(1.-clamp(dot(viewDir,n),0.,1.),4.);
      float wet=texture2D(clouds,world.xz*.003).r;
      float highlight=pow(max(0.,dot(reflected,lightDir)),14.);
      vec3 head=mix(vec3(.135,.15,.16),overcast(reflected),
                    .17+.25*wet+.47*grazing);
      head+=highlight*vec3(.39,.36,.32);
      float aa=clamp(fwidth(track.x)*.5,.001,.06);
      float polish=1.-smoothstep(.0325-aa,.0325+aa,abs(track.x));
      float groove=1.-smoothstep(.017-aa,.017+aa,abs(track.x-.052));
      vec3 edge=mix(vec3(.092,.077,.066),vec3(.016,.022,.028),groove);
      vec3 color=mix(edge,head,polish);
      gl_FragColor=vec4(mix(color,horizon,smoothstep(320.,1250.,d)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
