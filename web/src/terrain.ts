import * as T from 'three';
import {surfaceDepth} from './surfaceDepth.ts';
import {arenaSite} from './stadium.ts';
import {quayWall,shoreline,type Waters} from './quay.ts';
import type {Pack} from './scene';
import type {Timetable} from './traffic';

type Grid={spacing_m:number;easting:number;northing:number;centimetres:(number|null)[][];water:Waters;cutting?:[number,number][]};
const base=-5;

// Keep a level roof above the uphill wall and expose complete storeys downhill.
export function hillsideBuilding(ring:number[][],height:number,ground:(x:number,y:number)=>number){
  let low=Infinity,high=-Infinity;
  for(let i=0;i<ring.length;i++){
    const [x,y]=ring[i],[u,v]=ring[(i+1)%ring.length];
    const steps=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/4));
    for(let j=0;j<steps;j++){
      const z=ground(x+(u-x)*j/steps,y+(v-y)*j/steps);
      low=Math.min(low,z);
      high=Math.max(high,z);
    }
  }
  const relief=high-low;
  const extra=Math.round(relief/6.5)*3.25;
  return {bottom:low-.25,height:height+Math.max(extra,relief+.75-height)};
}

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
    const material=new T.MeshStandardMaterial({roughness:1,vertexColors:true,...surfaceDepth('ground')});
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

// Shared grid vertices avoid folds on tight curves. Each city block has
// nine samples per side, with the last row shared by the next block.
type Patch={east:number;north:number;cm:number[][]};
export type SouthernGrid={step:number;areas:Patch[];east:number;north:number;
  corridor:[number,number,number[]][]};
export class DistrictGround {
  private patches:{x:number;y:number;heights:number[]}[]=[];
  private nodes=new Map<number,number>();
  private step=16;
  private key(i:number,j:number){return i*65536+j}
  constructor(pack:Pack,traffic:Timetable,terrain?:Terrain,survey?:SouthernGrid){
    if(survey){
      const ox=(survey.east-pack.projection.origin_easting)/this.step;
      const oy=(survey.north-pack.projection.origin_northing)/this.step;
      const dx=Math.ceil(ox)-ox,dy=Math.ceil(oy)-oy;
      for(const [x,y,h] of survey.corridor){
        for(let j=0;j<8;j++)for(let i=0;i<8;i++){
          const k=9*j+i;
          const cm=T.MathUtils.lerp(T.MathUtils.lerp(h[k],h[k+1],dx),
            T.MathUtils.lerp(h[k+9],h[k+10],dx),dy);
          this.nodes.set(this.key(Math.ceil(ox)+8*x+i,Math.ceil(oy)+8*y+j),cm/100-.4);
        }
      }
    }
    const add=(x:number,y:number,z:number)=>{
      const u=x/this.step,v=y/this.step;
      for(let j=Math.floor(v)-1;j<=v+2;j++)for(let i=Math.floor(u)-1;i<=u+2;i++){
        const d=(u-i)**2+(v-j)**2,key=this.key(i,j);
        if(d<3)this.nodes.set(key,Math.min(z-.54,this.nodes.get(key)??Infinity));
      }
    };
    for(const p of pack.path)add(p.x,p.y,p.z);
    for(const [,x,z,s] of traffic.path)add(x,-s,z);
    for(const area of survey?.areas??[]){
      const x0=area.east-pack.projection.origin_easting,y0=area.north-pack.projection.origin_northing;
      const x=Math.round(x0/16)*16-256,y=Math.round(y0/16)*16-256;
      const heights:number[]=[];
      for(let j=0;j<=128;j++)for(let i=0;i<=128;i++){
        const px=x+i*4,py=y+j*4;
        const u=(px-x0)/4+72,v=(py-y0)/4+72,a=Math.floor(u),b=Math.floor(v);
        const row=(k:number)=>T.MathUtils.lerp(area.cm[k][a],area.cm[k][a+1],u-a);
        const measured=T.MathUtils.lerp(row(b),row(b+1),v-b)/100-.4;
        const mix=Math.min(1,i/8,j/8,(128-i)/8,(128-j)/8);
        heights.push(T.MathUtils.lerp((this.ground(px,py)??measured+.4)-.4,measured,mix));
      }
      const clear=(px:number,py:number,h:number)=>{
        const i=Math.round((px-x)/4),j=Math.round((py-y)/4);
        for(let a=i-2;a<=i+2;a++)for(let b=j-2;b<=j+2;b++){
          if(a<0||b<0||a>128||b>128)continue;
          const k=b*129+a;
          heights[k]=Math.min(heights[k],h-.42);
        }
      };
      for(const p of pack.path)clear(p.x,p.y,p.z);
      for(const [,px,h,s] of traffic.path)clear(px,-s,h);
      this.patches.push({x,y,heights});
    }
    if(terrain)for(const key of this.nodes.keys()){
      const i=Math.round(key/65536),j=key-i*65536;
      const h=terrain.ground(i*this.step,j*this.step);
      if(h!==undefined)this.nodes.set(key,Math.min(h-.65,this.nodes.get(key)!));
    }
    if(survey){
      // Include the corners of cells straddling the running track.
      const cx=arenaSite.east-pack.projection.origin_easting,cy=arenaSite.north-pack.projection.origin_northing;
      const c=Math.cos(arenaSite.yaw),s=Math.sin(arenaSite.yaw);
      const clearOval=(x:number,y:number,step:number,h:number)=>{
        const across=c*x+s*y,along=c*y-s*x;
        const radius=Math.hypot(across,Math.max(0,Math.abs(along)-42.195));
        return radius<47+step*Math.SQRT2?Math.min(h,arenaSite.level-.18):h;
      };
      for(const patch of this.patches){
        if(Math.abs(patch.x+256-cx)>320||Math.abs(patch.y+256-cy)>360)continue;
        patch.heights.forEach((h,k)=>{
          patch.heights[k]=clearOval(patch.x+4*(k%129)-cx,patch.y+4*Math.floor(k/129)-cy,4,h);
        });
      }
      for(let i=Math.floor(cx/16)-5;i<=Math.ceil(cx/16)+5;i++){
        for(let j=Math.floor(cy/16)-7;j<=Math.ceil(cy/16)+7;j++){
          const key=this.key(i,j),h=this.nodes.get(key);
          if(h!==undefined)this.nodes.set(key,clearOval(i*16-cx,j*16-cy,16,h));
        }
      }
    }
  }
  ground(x:number,y:number){
    for(const patch of this.patches){
      const u=(x-patch.x)/4,v=(y-patch.y)/4;
      if(u<0||v<0||u>=128||v>=128)continue;
      const i=Math.floor(u),j=Math.floor(v),k=129*j+i,dx=u-i,dy=v-j;
      const h=patch.heights,a=h[k],b=h[k+1],c=h[k+129],d=h[k+130];
      return .4+(dx+dy<=1?a+(b-a)*dx+(c-a)*dy:d+(c-d)*(1-dx)+(b-d)*(1-dy));
    }
    const u=x/this.step,v=y/this.step,i=Math.floor(u),j=Math.floor(v);
    const k=this.key(i,j),a=this.nodes.get(k),b=this.nodes.get(k+65536);
    const c=this.nodes.get(k+1),d=this.nodes.get(k+65537);
    if(a===undefined||b===undefined||c===undefined||d===undefined)return;
    const dx=u-i,dy=v-j;
    return .4+(dx+dy<=1?a+(b-a)*dx+(c-a)*dy:d+(c-d)*(1-dx)+(b-d)*(1-dy));
  }
  build(terrain?:Terrain){
    const positions:number[]=[],indices:number[]=[],vertices=new Map<number,number>();
    for(const [key,h] of this.nodes){
      const i=Math.round(key/65536),j=key-i*65536;
      vertices.set(key,positions.length/3);
      positions.push(i*this.step,h,-j*this.step);
    }
    for(const [k,a] of vertices){
      const b=vertices.get(k+65536),c=vertices.get(k+1),d=vertices.get(k+65537);
      if(b===undefined||c===undefined||d===undefined)continue;
      const x=positions[a*3],y=-positions[a*3+2];
      if(this.patches.some(p=>x>=p.x&&x<p.x+512&&y>=p.y&&y<p.y+512))continue;
      if(terrain?.ground(x+8,y+8)!==undefined)continue;
      indices.push(a,b,c,b,d,c);
    }
    for(const p of this.patches){
      for(let j=0;j<=128;j++)for(let i=0;i<=128;i++){
        const a=positions.length/3;
        positions.push(p.x+4*i,p.heights[j*129+i],-p.y-4*j);
        if(i<128&&j<128)indices.push(a,a+1,a+129,a+1,a+130,a+129);
      }
    }
    // Compute normals on the continuous grid first. Tiles share the same
    // vertex buffers, so light and elevation agree across every cut.
    const surface=new T.BufferGeometry();
    surface.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    surface.setIndex(indices);
    surface.computeVertexNormals();
    const tiles=new Map<string,{faces:number[];bounds:T.Box3}>();
    const point=new T.Vector3();
    for(let i=0;i<indices.length;i+=6){
      point.fromBufferAttribute(surface.attributes.position,indices[i]);
      // Subdivide the 4 m hillside patches more finely than the 16 m grid.
      const size=indices[i]>=vertices.size?96:256;
      const key=size+':'+this.key(Math.floor(point.x/size),Math.floor(-point.z/size));
      let tile=tiles.get(key);
      if(!tile){
        tile={faces:[],bounds:new T.Box3()};
        tiles.set(key,tile);
      }
      for(let j=i;j<i+6;j++){
        tile.faces.push(indices[j]);
        tile.bounds.expandByPoint(point.fromBufferAttribute(surface.attributes.position,indices[j]));
      }
    }
    const root=new T.Group();
    const material=new T.MeshStandardMaterial({color:'#849b77',...surfaceDepth('ground')});
    for(const {faces,bounds} of tiles.values()){
      const g=new T.BufferGeometry();
      g.setAttribute('position',surface.attributes.position);
      g.setAttribute('normal',surface.attributes.normal);
      g.setIndex(faces);
      g.boundingBox=bounds;
      g.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
      root.add(new T.Mesh(g,material));
    }
    return root;
  }
}
