import {movement,type Reservation,type Timetable} from './traffic.ts';
import type {Pack} from './scene';
import type {SharedTrack} from './shared';

// Each pair identifies the two rail intersections of one mapped footway.
// The slope is metres along the track per metre to the driver's right.
const paths=[
  {way:4276187,nodes:['1759742063','292121248'],slope:-.08,kerb:2.9},
  {way:28638730,nodes:['1386124055','1386124052'],slope:.033,kerb:3.9},
  {way:955889917,nodes:['9037367001','9037367000'],slope:-.027,kerb:4.1},
  {way:48792892,nodes:['619113296','1517531751'],slope:0,kerb:2.65},
];

export class PedestrianPath {
  readonly way:number;
  readonly distance:number;
  readonly opposing:number;
  readonly left:number;
  readonly right:number;
  readonly slope:number;
  offset:number;
  warned=false;
  private last?:number;
  private target?:number;
  constructor(site:typeof paths[number],distance:number,opposing:number,separation:number){
    this.way=site.way;
    this.distance=distance;
    this.opposing=opposing;
    this.left=-separation-site.kerb;
    this.right=site.kerb;
    this.offset=this.left;
    this.slope=site.slope;
  }
  get walking(){return this.target!==undefined&&this.target!==this.offset}
  get returning(){return this.target===this.left}
  get limit(){return this.walking?this.distance-4:undefined}
  get along(){return this.distance+this.offset*this.slope}
  update(clock:number,front:number,speed:number,bell:boolean,busy:()=>boolean){
    const gap=this.distance-front;
    if(this.target===undefined){
      // Wait at the far kerb for a gap in both directions. Never introduce
      // an obstruction inside the player's braking distance at a chapter start.
      const braking=4+speed*1.5+speed*speed/2;
      if(gap>Math.max(58,speed*5.5+10,braking+15)||gap<0)return;
      if(bell||gap<Math.max(12,braking)){
        this.warned=bell;
        this.target=this.left;
        return;
      }
      if(busy())return;
      this.last=clock;
      this.target=this.right;
    }
    if(!this.walking)return;
    const dt=Math.max(0,clock-this.last!);
    this.last=clock;
    const step=dt*(this.warned?2.05:1.55);
    this.offset=this.returning?Math.max(this.left,this.offset-step):Math.min(this.right,this.offset+step);
    if(bell&&!this.warned){
      this.warned=true;
      this.target=this.offset-this.left<this.right-this.offset?this.left:this.right;
    }
  }
}

export function mappedPaths(pack:Pack,data:Timetable){
  return paths.flatMap(site=>{
    const p=pack.path.find(point=>site.nodes.includes(point.id)&&point.tags?.railway==='crossing');
    if(!p||!data.path.length)return [];
    const range=([,x,,s]:Timetable['path'][number])=>Math.hypot(x-p.x,s+p.y);
    const other=data.path.reduce((a,b)=>range(a)<range(b)?a:b);
    return [new PedestrianPath(site,p.distance_m,other[0],range(other))];
  });
}

export function busyPath(site:PedestrianPath,clock:number,front:number,
                         data:Timetable,reservation:Reservation,shared:SharedTrack){
  // Reserve enough time to walk the entire path, including the tram tail.
  const horizon=(site.right-site.left)/1.55+1;
  if(shared.actors.some(({pose})=>pose.distance>front&&pose.distance<=site.distance+33))return true;
  if(data.shared.some(({stops})=>{
    const [start,,d]=stops[0];
    return start>=clock&&start<=clock+horizon&&d>front&&d<=site.distance+33;
  }))return true;
  return data.runs.some(run=>{
    const time=reservation.time(run,clock);
    const start=Math.max(time,run.stops[0][0]);
    if(start>time+horizon)return false;
    const now=movement(run,start);
    if(!now||now.distance>site.opposing+33)return false;
    const future=movement(run,time+horizon);
    return (future?.distance??run.stops.at(-1)![2])>=site.opposing-3;
  });
}
