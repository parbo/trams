import * as T from 'three';
import {surfaceDepth} from './surfaceDepth.ts';

// The modeled Arpeggio deck already includes these streets and paths.
export const deckWays=new Set(['480082394','480082395','480082401','480082404',
  '480082422','732070273','480082411','1389860026','480082424','707347005','655070758',
  '1158436804','1215786776','480082418',
  '28938148','539515642','539515645','754283078','1355329860',
  '28599540','125074853','183291581',
  '1363879304','1363879305','1363879306','1363879307','1363879308','1363879309',
  '1443773288','941019067','941019073','941019074','969808750'].map(id=>'way/'+id));

type Tags=Record<string,string>;
const gardenSpans=new Set(['4303184','28661705','151743826','151743829','174966909',
  '210830091','1015934906','1015934910','1100905970','28661701','32463838',
  '1015934909','1015934907'].map(id=>'way/'+id));

// City ground samples under the spans describe the highway and rails.
// Interpolate between the west and east landings in the outbound grid.
export function gardenBridge(id:string,coords:number[][],tags:Tags,easting:number){
  if(!gardenSpans.has(id))return;
  const mesh=roadMesh(coords,tags,x=>20.65-.023*(x+easting-316796.964132-1030));
  if(!mesh)return;
  const pos=mesh.geometry.getAttribute('position');
  const fascia:number[]=[];
  for(let i=3;i<pos.count;i+=3)for(const edge of [0,2]){
    const a=i+edge-3,b=i+edge;
    for(const [j,depth] of [[a,0],[b,0],[b,.49],[a,0],[b,.49],[a,.49]]){
      fascia.push(pos.getX(j),pos.getY(j)-depth,pos.getZ(j));
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(fascia,3));
  geo.computeVertexNormals();
  mesh.add(new T.Mesh(geo,new T.MeshStandardMaterial({color:0x858681,side:T.DoubleSide})));
  return mesh;
}
export function roadStyle(tags:Tags){
  const kind=tags.highway;
  if(tags.tunnel==='yes'||tags.indoor==='yes'||kind==='corridor'||kind==='elevator')return;
  const major=/^(motorway|trunk|primary|secondary|tertiary)(_link)?$/.test(kind);
  const local=/^(service|unclassified|residential|living_street)$/.test(kind);
  const lanes=major&&/^[1-5]$/.test(tags.lanes)?Number(tags.lanes):0;
  const fallback=lanes?lanes*3.2+.4:major?6.4:local?tags.highway==='service'?4:5.6:
    kind==='pedestrian'?5:kind==='cycleway'?3:2.5;
  const measured=Number(tags.width);
  const width=measured>=1&&measured<=16?measured:fallback;
  const color=kind==='cycleway'?'#996d60':major?'#505960':local?'#70787a':'#a4aaa5';
  return {width,color,lanes};
}

// Interpolate lane coordinates on the asphalt itself. This keeps paint on
// the surface through bends and avoids extra draw calls and coplanar decals.
function markLanes(material:T.MeshStandardMaterial){
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 lane; varying vec3 roadUV;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nroadUV=lane;');
    shader.fragmentShader='varying vec3 roadUV;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
      float line=abs(fract(roadUV.x+.5)-.5);
      float aa=max(fwidth(roadUV.x),.001);
      float dash=1.-smoothstep(2.8,3.1,mod(roadUV.y,9.));
      float paint=(1.-smoothstep(.012,.019+aa,line))*min(1.,.04/aa);
      if(roadUV.x>.25 && roadUV.x<roadUV.z-.25)
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.77,.71),paint*dash);
      `);
  };
}

export function roadMesh(coords:number[][],tags:Tags,height:(x:number,y:number)=>number){
  const style=roadStyle(tags);
  if(!style||coords.length<2)return;
  const {width,color,lanes}=style;
  const path=[coords[0]];
  for(let i=1;i<coords.length;i++){
    const [x,y]=coords[i-1],[u,v]=coords[i];
    const count=Math.ceil(Math.hypot(u-x,v-y)/5);
    for(let j=1;j<=count;j++)path.push([x+(u-x)*j/count,y+(v-y)*j/count]);
  }
  if(path.length<2)return;
  const pos=[],index=[],uv=[];
  let distance=0;
  for(let i=0;i<path.length;i++){
    const [x,y]=path[i],[a,b]=path[Math.max(0,i-1)],[c,d]=path[Math.min(i+1,path.length-1)];
    distance+=Math.hypot(x-a,y-b);
    const scale=width/2/(Math.hypot(c-a,d-b)||1);
    const centre=height(x,y);
    for(const side of [-1,0,1]){
      const u=x+side*(d-b)*scale,v=y-side*(c-a)*scale;
      // Wide streets follow the local cross slope. Keep their edges below
      // the rails and the bridge asphalt even on sloping side streets.
      pos.push(u,side?Math.min(centre+.2,height(u,v)):centre,-v);
      uv.push((side+1)*lanes/2,distance+4,lanes);
    }
    if(i)for(const n of [3*i,3*i+1])index.push(n-3,n-2,n,n-2,n+1,n);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(index);
  g.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color,side:T.DoubleSide,roughness:.85});
  // Where a path shares vertices with a street, keep their depth values
  // ordered without lifting the whole street through the tram rails.
  Object.assign(material,surfaceDepth(tags.highway==='cycleway'?'cycleway':
    ['footway','path','pedestrian','steps','bridleway'].includes(tags.highway)?'footway':'road'));
  if(lanes>1){
    g.setAttribute('lane',new T.Float32BufferAttribute(uv,3));
    markLanes(material);
  }
  return new T.Mesh(g,material);
}
