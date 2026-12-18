import * as T from 'three';

export type Run={id:string;line:string;colour:string;destination:string;stops:[number,number,number][]};
export type Timetable={path:[number,number,number,number][];runs:Run[]};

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

export function nearby(data:Timetable,clock:number,player:T.Vector3){
  const active=[];
  for(const run of data.runs){
    const pose=movement(run,clock);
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
