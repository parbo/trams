import * as T from 'three';
import {surfaceDepth} from './surfaceDepth.ts';
import {air,skyLight} from './weather.ts';
import type {Timetable} from './traffic.ts';

// Cubic Hermite interpolation in plan view. Retain the survey height
// and distance along each chord and average the adjoining tangents.
export function curvedTrack(path:Timetable['path']){
  if(path.length<3)return path;
  const result:Timetable['path']=[];
  const directions=path.slice(1).map((p,i)=>{
    const a=path[i];
    return new T.Vector2(p[1]-a[1],p[3]-a[3]).divideScalar(p[0]-a[0]);
  });
  for(let i=0;i<directions.length;i++){
    const a=path[i],b=path[i+1],length=b[0]-a[0],dir=directions[i];
    result.push(a);
    // Imported metre marks sometimes almost coincide with a survey node.
    // Keep the original neighbours there to avoid folding the inner rail.
    if(length<1.5||(i&&a[0]-path[i-1][0]<.5)||
       (path[i+2]&&path[i+2][0]-b[0]<.5))continue;
    const start=(directions[i-1]??dir).clone().sub(dir).multiplyScalar(length/2);
    const end=dir.clone().sub(directions[i+1]??dir).multiplyScalar(length/2);
    const bend=Math.max(start.length(),end.length());
    if(bend<.002)continue;
    // The correction weights sum to t(1-t) <= 1/4, limiting lateral
    // displacement to 14 cm even on sparse approaches to turnouts.
    const scale=Math.min(1,.56/bend);
    const steps=Math.max(2,Math.ceil(length/1.5));
    for(let j=1;j<steps;j++){
      const t=j/steps,w=t*(1-t)*scale;
      result.push([a[0]+length*t,
        a[1]+(b[1]-a[1])*t+w*((1-t)*start.x+t*end.x),
        a[2]+(b[2]-a[2])*t,
        a[3]+(b[3]-a[3])*t+w*((1-t)*start.y+t*end.y)]);
    }
  }
  result.push(path[path.length-1]);
  return result;
}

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
  ...surfaceDepth('steel'),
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
      gl_FragColor=vec4(mix(color,horizon,1.-exp(-.0000021904*d*d)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
