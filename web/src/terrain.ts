import * as T from 'three';
import {quayWall,shoreline,type Waters} from './quay.ts';
import type {Pack} from './scene';
import type {Timetable} from './traffic';

type Grid={spacing_m:number;easting:number;northing:number;centimetres:(number|null)[][];water:Waters;cutting?:[number,number][]};
const base=-5;

// Mapped squares can span the whole street. A corner on a higher pavement
// must not lift the entire polygon through either track.
export function pavingHeight(ring:number[][],height:number,path:Pack['path'],reverse:Timetable['path']){
  let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
  for(const [x,y] of ring){
    west=Math.min(west,x);east=Math.max(east,x);
    south=Math.min(south,y);north=Math.max(north,y);
  }
  const clip=(x:number,y:number,z:number)=>{
    if(x>=west-3&&x<=east+3&&y>=south-3&&y<=north+3)height=Math.min(height,z-.18);
  };
  for(const p of path)clip(p.x,p.y,p.z);
  for(const [,x,z,s] of reverse)clip(x,-s,z);
  return height;
}

export class Terrain {
  private west:number;
  private south:number;
  private step:number;
  private heights:number[][];
  private samples:(number|null)[][];
  private shore:ReturnType<typeof shoreline>;
  constructor(grid:Grid,pack:Pack,traffic:Timetable){
    this.west=grid.easting-pack.projection.origin_easting;
    this.south=grid.northing-pack.projection.origin_northing;
    this.step=grid.spacing_m;
    this.samples=grid.centimetres;
    this.shore=shoreline(grid.water,(this.samples[0].length-1)*this.step,(this.samples.length-1)*this.step,grid.cutting);
    this.heights=this.samples.map((row,j)=>row.map((h,i)=>{
      if(h===null)return base;
      if(h!==-35)return Math.max(base,h/100-.49);
      // Extend the land out to the cut. Estimate quay level from nearby
      // dry cells, excluding the sea and elevated bridge structure.
      const dry:number[]=[];
      for(let y=j-2;y<=j+2;y++)for(let x=i-2;x<=i+2;x++){
        const z=this.samples[y]?.[x];
        if(z!=null&&z>105&&z<360)dry.push(z);
      }
      return dry.length?dry.sort((a,b)=>a-b)[Math.floor(dry.length/2)]/100-.34:1.55;
    }));
    // Clip the terrain, never the track. Include the neighbouring cell
    // corners so interpolation cannot bury a rail between two samples.
    const clear=(x:number,y:number,z:number)=>{
      const u=Math.round((x-this.west)/this.step),v=Math.round((y-this.south)/this.step);
      for(let j=v-2;j<=v+2;j++)for(let i=u-2;i<=u+2;i++){
        if(this.heights[j]?.[i]!==undefined)
          this.heights[j][i]=Math.min(this.heights[j][i],z-.43);
      }
    };
    for(const p of pack.path)clear(p.x,p.y,p.z);
    for(const path of [traffic.path,traffic.branch.path])
      for(const [,x,z,south] of path)clear(x,-south,z);
  }
  ground(x:number,y:number){
    const u=(x-this.west)/this.step,v=(y-this.south)/this.step;
    const i=Math.floor(u),j=Math.floor(v);
    if(this.shore.wet(x-this.west,y-this.south))return -.35;
    const sample=(col:number,row:number)=>{
      const z=this.samples[row]?.[col];
      return z===-35?(this.heights[row][col]+.49)*100:z;
    };
    const a=sample(i,j),b=sample(i+1,j);
    const c=sample(i,j+1),d=sample(i+1,j+1);
    if(a==null||b==null||c==null||d==null)return;
    const f=T.MathUtils.lerp;
    return f(f(a,b,u-i),f(c,d,u-i),v-j)/100;
  }
  build(){
    const root=new T.Group();
    const material=new T.MeshStandardMaterial({roughness:1,vertexColors:true});
    const rows=this.heights.length,cols=this.heights[0].length;
    const width=(cols-1)*this.step,height=(rows-1)*this.step;
    const mask=this.shore.mask;
    material.onBeforeCompile=shader=>{
      shader.uniforms.shoreMask={value:mask};
      shader.vertexShader='varying vec2 landUV;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nlandUV=uv;');
      shader.fragmentShader='uniform sampler2D shoreMask; varying vec2 landUV;\n'+shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(texture2D(shoreMask,landUV).r<.5)discard;');
    };
    const release=()=>{mask.dispose();material.removeEventListener('dispose',release)};
    material.addEventListener('dispose',release);
    const wall=quayWall(this.shore,width,height,(x,y)=>{
      const a=x/this.step,b=y/this.step,i=Math.floor(a),j=Math.floor(b);
      const f=T.MathUtils.lerp;
      return Math.max(.68,f(f(this.heights[j][i],this.heights[j][i+1],a-i),
        f(this.heights[j+1][i],this.heights[j+1][i+1],a-i),b-j));
    });
    wall.name='Quays';
    wall.position.set(this.west,0,-this.south);
    root.add(wall);
    const urban=new T.Color('#939892'),bank=new T.Color('#737d71');
    // Split on shared vertices to let the frustum cull distant blocks.
    for(let j=0;j<rows-1;j+=32)for(let i=0;i<cols-1;i+=32){
      const w=Math.min(cols-1-i,32),h=Math.min(rows-1-j,32);
      const pos=[],indices=[],colors=[],uv=[];
      for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
        const z=this.heights[y+j][x+i];
        const border=Math.min(j+y,i+x,rows-1-j-y,cols-1-i-x)===0;
        pos.push(this.west+(i+x)*this.step,border?base:z,-this.south-(j+y)*this.step);
        uv.push((i+x)/(cols-1),(j+y)/(rows-1));
        const tint=z<.3?bank:urban;
        colors.push(tint.r,tint.g,tint.b);
        if(!x||!y)continue;
        const n=y*(w+1)+x;
        indices.push(n-w-2,n-w-1,n-1,n-1,n-w-1,n);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setIndex(indices);
      g.computeVertexNormals();
      g.computeBoundingBox();
      if(g.boundingBox!.max.y<=base){g.dispose();continue}
      root.add(new T.Mesh(g,material));
    }
    return root;
  }
}
