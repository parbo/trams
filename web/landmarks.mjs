// Rank building silhouettes in the centre of the default desktop windscreen.
// Run with node web/landmarks.mjs after preparing the two full route packs.
import {readFileSync} from 'node:fs';
import {Object3D,Vector3} from 'three';
import {Terrain} from './src/terrain.ts';
import {placeCars} from './src/vehicle.ts';
import {position} from './src/traffic.ts';

const load=file=>JSON.parse(readFileSync(new URL('./public/routes/'+file,import.meta.url)));
const step=5;
const angles=Array.from({length:91},(_,i)=>Math.tan((i-45)*Math.PI/180));
const levels=[0,5,12,20].map(deg=>Math.tan(deg*Math.PI/180));
const buildings=new Map();
for(const direction of ['outbound-full','inbound-full','outbound','inbound']){
  const read=file=>load(direction+'/'+file);
  const pack=read('route.json'),traffic=read('traffic.json');
  const terrain=new Terrain(load('terrain.json'),pack,traffic);
  const path=pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]);
  const at=d=>position(path,d);
  const hidden=new Set(pack.hidden_buildings);
  const blocks=[];
  for(const tile of read('scenery/index.json').chunks){
    for(const f of read(tile.url).features){
      if(f.kind!=='building'||hidden.has(f.id)||['ship','houseboat'].includes(f.tags.building))continue;
      hidden.add(f.id);
      const ring=f.coordinates[0];
      const [x,y]=ring[0];
      const hash=[...f.id].reduce((sum,c)=>sum+c.charCodeAt(0),0);
      const base=terrain.ground(x,y)??pack.path.reduce((a,b)=>
        Math.hypot(x-a.x,y-a.y)<Math.hypot(x-b.x,y-b.y)?a:b).z;
      const height=f.height_m??(Number(f.tags['building:levels'])*3.2||10+hash%5*3);
      const block={id:f.id,ring,base,top:base-.25+Math.min(100,Math.max(3,height)),bounds:f.bounds};
      blocks.push(block);
      if(f.tags.name&&!buildings.has(f.id))buildings.set(f.id,{name:f.tags.name,id:f.id});
    }
  }
  const cars=[new Object3D(),new Object3D(),new Object3D()];
  for(let d=Math.ceil(pack.stops[0].distance_m);d<=pack.stops.at(-1).distance_m;d+=step){
    placeCars(cars,d,at);
    const eye=cars[0].localToWorld(new Vector3(0,2.3,-4.04));
    const dir=new Vector3(0,0,-1).applyQuaternion(cars[0].quaternion);
    const {x,y:z,z:south}=eye,y=-south;
    const u=dir.x,v=-dir.z;
    const depth=new Float64Array(angles.length*levels.length).fill(480);
    const ids=[];
    for(const block of blocks){
      const [l,b,r,t]=block.bounds;
      if(x<l-480||x>r+480||y<b-480||y>t+480)continue;
      let a,bearing;
      for(const [east,north] of block.ring){
        const c=(east-x)*u+(north-y)*v;
        const side=(east-x)*v-(north-y)*u;
        if(a!==undefined&&(c>0||a>0)){
          const first=a>0&&c>0?Math.max(0,Math.ceil(45+180/Math.PI*Math.atan(Math.min(bearing/a,side/c)))):0;
          const last=a>0&&c>0?Math.min(90,Math.floor(45+180/Math.PI*Math.atan(Math.max(bearing/a,side/c)))):90;
          for(let i=first;i<=last;i++){
            const m=angles[i];
            const f=(a*m-bearing)/(side-bearing-(c-a)*m);
            if(!(f>=0&&f<=1))continue;
            const distance=a+(c-a)*f;
            if(distance<.2)continue;
            for(let j=0;j<levels.length;j++){
              const k=i*levels.length+j;
              const h=z+distance*(dir.y+levels[j]);
              if(distance>=depth[k]||h>block.top||h<block.base-.25)continue;
              depth[k]=distance;
              ids[k]=block.id;
            }
          }
        }
        a=c;bearing=side;
      }
    }
    const frame=new Map();
    ids.forEach((id,k)=>{
      if(!buildings.has(id))return;
      const sample=frame.get(id)??{count:0,bearing:0};
      sample.count++;
      sample.bearing+=Math.floor(k/levels.length)-45;
      frame.set(id,sample);
    });
    for(const [id,{count,bearing}] of frame){
      if(count<8)continue;
      const row=buildings.get(id);
      const view=row[direction]??={metres:0,peak:0};
      view.metres+=step;
      if(count>view.peak){
        const stop=pack.stops.reduce((a,b)=>Math.abs(a.distance_m-d)<Math.abs(b.distance_m-d)?a:b);
        Object.assign(view,{peak:count,stop:stop.name,offset:Math.round(d-stop.distance_m),bearing:Math.round(bearing/count)});
      }
    }
  }
}
const score=row=>['outbound-full','inbound-full'].reduce((sum,d)=>sum+(row[d]?.metres??0),0);
console.log(JSON.stringify([...buildings.values()].sort((a,b)=>score(b)-score(a)),null,2));
