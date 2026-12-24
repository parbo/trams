import * as T from 'three';
import type {Timetable} from './traffic.ts';

type Path=Timetable['path'];
type Lane={path:Path};
type Span={a:T.Vector3,b:T.Vector3,radius:number};
const up=new T.Vector3(0,1,0);
const cell=(x:number)=>Math.floor(x/16);

// Index full segments so a long gap between surveyed points cannot hide
// a crossing. Check the height of the pole as well as its footprint.
export class LampSites {
  private cells=new Map<string,Span[]>();
  private indexed=new Set<string>();
  get revision(){return this.indexed.size}
  readonly stops:number[];
  constructor(paths:Path[],stops:number[],at:(d:number)=>T.Vector3,roads:Map<string,Lane[]>){
    this.stops=stops;
    for(const [id,lanes] of roads)this.addRoad(id,lanes);
    for(const path of paths){
      for(let i=1;i<path.length;i++){
        const [,x,y,z]=path[i-1], [,u,v,w]=path[i];
        this.add(new T.Vector3(x,y,z),new T.Vector3(u,v,w),2.65);
      }
    }
    for(const stop of stops){
      let prev:T.Vector3|undefined;
      for(let d=stop-30;d<=stop+4;d++){
        const right=at(d+1).sub(at(d-1)).cross(up).normalize();
        const p=at(d).addScaledVector(right,3);
        if(prev)this.add(prev,p,2.1);
        prev=p;
      }
    }
  }

  private add(a:T.Vector3,b:T.Vector3,radius:number){
    const span={a,b,radius};
    for(let i=cell(Math.min(a.x,b.x)-radius);i<=cell(Math.max(a.x,b.x)+radius);i++){
      for(let j=cell(Math.min(a.z,b.z)-radius);j<=cell(Math.max(a.z,b.z)+radius);j++){
        const key=i+','+j;
        if(!this.cells.has(key))this.cells.set(key,[]);
        this.cells.get(key)!.push(span);
      }
    }
  }
  private blocked(p:T.Vector3,a:T.Vector3,b:T.Vector3,r:number){
    const x=b.x-a.x,z=b.z-a.z;
    const t=T.MathUtils.clamp(((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1),0,1);
    const dy=a.y+(b.y-a.y)*t-p.y;
    return dy>=-4&&dy<=7.3&&(p.x-a.x-t*x)**2+(p.z-a.z-t*z)**2<r*r;
  }
  clear(p:T.Vector3){
    for(const {a,b,radius} of this.cells.get(cell(p.x)+','+cell(p.z))??[]){
      if(this.blocked(p,a,b,radius))return false;
    }
    return true;
  }
  // Keep the clearance when a tile streams out. Otherwise a pole could
  // switch sides as its road comes in and out of the loading radius.
  addRoad(id:string,lanes?:Lane[]){
    if(!lanes||this.indexed.has(id))return;
    this.indexed.add(id);
    for(const {path} of lanes)for(let i=1;i<path.length;i++){
      const [,x,y,z]=path[i-1], [,u,v,w]=path[i];
      this.add(new T.Vector3(x,y,z),new T.Vector3(u,v,w),2);
    }
  }
  pick(at:(d:number)=>T.Vector3,d:number,side:number,length:number){
    for(const delta of [0,5,-5,10,-10]){
      const marker=d+delta;
      if(marker<0||marker>length)continue;
      const right=at(marker+1).sub(at(marker-1)).setY(0).normalize().cross(up);
      for(const offset of [side*5.8,-side*5.8,side*4.3,-side*4.3]){
        const p=at(marker).addScaledVector(right,offset);
        if(this.clear(p))return p;
      }
    }
  }
}
