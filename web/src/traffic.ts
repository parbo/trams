import * as T from 'three';

export type Run={id:string;line:string;colour:string;destination:string;stops:[number,number,number][];branch?:boolean};
type Path=[number,number,number,number][];
type Opposing={path:Path;runs:Run[]};
export type Branch={path:Path;junction:number;exit:boolean};
export type Timetable=Opposing & {shared:Run[];branch:Branch;bridgeRoads?:[number,number,number][][]};

export function position(path:Timetable['path'],d:number){
  let low=0,high=path.length-1;
  while(high-low>1){
    const mid=(low+high)>>1;
    if(path[mid][0]<=d)low=mid;
    else high=mid;
  }
  const a=path[low],b=path[high];
  const t=T.MathUtils.clamp((d-a[0])/(b[0]-a[0]),0,1);
  return new T.Vector3(a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t);
}

// Use GTFS arrival times, with a short boarding interval at zero-dwell timing points.
export function movement(run:Run,clock:number){
  const stops=run.stops;
  if(clock<stops[0][0]||clock>=stops.at(-1)![0]+10)return;
  for(let i=0;i<stops.length;i++){
    const [arrival,departure,distance]=stops[i];
    const next=stops[i+1];
    if(next&&clock>=next[0])continue;
    const leave=next?Math.min(next[0]-1,Math.max(departure,arrival+10)):arrival+10;
    if(clock<leave){
      const t=clock-arrival,left=leave-clock;
      return {distance,doors:t<1.5?'opening':left<1.5?'closing':'open',remaining:t<1.5?1.5-t:left};
    }
    const duration=next[0]-leave,elapsed=clock-leave;
    const ramp=Math.min(14,duration*.35);
    const area=elapsed<ramp?elapsed**2/(2*ramp):elapsed>duration-ramp?
      duration-ramp-(duration-elapsed)**2/(2*ramp):elapsed-ramp/2;
    return {distance:distance+(next[2]-distance)*area/(duration-ramp),doors:'closed',remaining:0};
  }
}

// Freeze the affected services' individual clocks at the approach, including
// followers. A service already in the junction must finish clearing it first.
export class Reservation {
  private boundary:number;
  private delays=new Map<Run,number>();
  private previous?:number;
  occupied=false;
  constructor(path:Timetable['path'],junction:T.Vector3){
    const range=([,x,y,z]:Timetable['path'][number])=>
      (x-junction.x)**2+(y-junction.y)**2+(z-junction.z)**2;
    this.boundary=path.reduce((a,b)=>range(a)<range(b)?a:b)[0]-42;
  }
  time(run:Run,clock:number){return clock-(this.delays.get(run)??0)}
  update(data:Opposing,clock:number,reserved:boolean){
    // A chapter can start in the middle of a queue. Reconstruct the
    // timetable before applying the player's first switch reservation.
    if(this.previous===undefined||clock<this.previous){
      this.delays.clear();
      this.previous=Math.min(clock,...data.runs.map(run=>run.stops[0][0]))-1;
      while(this.previous+1<clock)this.advance(data,this.previous+1,false);
    }
    // Keep platform entries and junction approaches in order after a clock jump.
    while(this.previous+1<clock)this.advance(data,this.previous+1,reserved);
    this.advance(data,clock,reserved);
  }
  private advance(data:Opposing,clock:number,reserved:boolean){
    const dt=clock-(this.previous??clock);
    this.previous=clock;
    this.occupied=false;
    const entering:Run[]=[];
    const active=data.runs.flatMap(run=>{
      const time=this.time(run,clock);
      const before=movement(run,time-dt),next=movement(run,time);
      if(!before&&next)entering.push(run);
      if(!before||!next)return [];
      return [{run,before:before.distance,next:next.distance}];
    }).sort((a,b)=>b.before-a.before);
    let limit=Infinity;
    const fronts:number[]=[];
    for(const {run,before,next} of active){
      if(reserved&&before<=this.boundary)limit=Math.min(limit,this.boundary);
      const held=next>limit;
      if(held)this.delays.set(run,(this.delays.get(run)??0)+dt);
      const front=held?before:next;
      fronts.push(front);
      if(front>this.boundary&&front<this.boundary+110)this.occupied=true;
      limit=front-40;
    }
    // A delayed queue can back up past a service's first shared platform.
    // Keep that service off the section until its whole slot is available.
    for(const run of entering){
      const front=movement(run,this.time(run,clock))!.distance;
      const inJunction=front>this.boundary&&front<this.boundary+110;
      if((reserved&&inJunction)||fronts.some(d=>Math.abs(d-front)<40)){
        this.delays.set(run,(this.delays.get(run)??0)+dt);
      }else{
        fronts.push(front);
        if(inJunction)this.occupied=true;
      }
    }
  }
}

export function nearby(data:Opposing,clock:number,player:T.Vector3,reservation?:Reservation){
  const active=[];
  for(const run of data.runs){
    const pose=movement(run,reservation?.time(run,clock)??clock);
    if(!pose)continue;
    const range=position(data.path,pose.distance).distanceTo(player);
    if(range<500)active.push({run,pose,range});
  }
  active.sort((a,b)=>b.pose.distance-a.pose.distance);
  for(let i=1;i<active.length;i++){
    const limit=active[i-1].pose.distance-40;
    if(active[i].pose.distance>limit)active[i].pose={distance:limit,doors:'closed',remaining:0};
  }
  return active.sort((a,b)=>a.range-b.range);
}
