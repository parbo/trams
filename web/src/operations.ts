import type {Pack} from './scene';

export type SignalState = {distance_m:number;release_s:number|null;remaining_s:number|null;red:boolean};

export function scriptedSignal(pack:Pack){
  const junction=pack.stops.find(s=>s.name==='Brunnsparken');
  if(!junction)throw Error('Missing Brunnsparken signal reference');
  return {distance_m:junction.distance_m-65,release_s:junction.arrival_s,approach_hold_s:10};
}

export const followLeadSeconds=150;
export const dwellSeconds=(name:string,i:number)=>name==='Brunnsparken'?16:12+i%5*2;

export function simulationRoute(pack:Pack, first=0, follow=false){
  if(!Number.isInteger(first)||first<0||first>=pack.stops.length-1)
    throw new RangeError('Choose a starting platform before the terminus');
  const signal=scriptedSignal(pack);
  const passed=signal.distance_m<pack.stops[first].distance_m;
  const route={
    length_m:pack.length_m,
    stops:pack.stops.map((s,i)=>({id:s.stop_id,distance_m:s.distance_m,side:s.side,
      arrival_s:s.arrival_s,departure_s:s.departure_s,timing_point:s.timepoint==='1',
      dwell_s:dwellSeconds(s.name,i),passengers:12+i*7%31})).slice(first),
    grades:pack.path.map(p=>({distance_m:p.distance_m,slope:p.grade})),
    signals:[passed ? {distance_m:signal.distance_m,release_s:0} : signal],
  };
  if(follow){
    if(pack.stops[first].name!=='Frihamnen'||passed)
      throw new RangeError('Follow Line 5 starts at inbound Frihamnen');
    route.stops[0].arrival_s-=followLeadSeconds;
    route.stops[0].departure_s-=followLeadSeconds;
  }
  return route;
}
