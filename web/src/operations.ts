import type {Pack} from './scene';

export type SignalState = {distance_m:number;release_s:number|null;remaining_s:number|null;red:boolean};

export function scriptedSignal(pack:Pack){
  return {distance_m:pack.stops[2].distance_m-65,release_s:pack.stops[0].arrival_s+150,approach_hold_s:10};
}

export function simulationRoute(pack:Pack, first=0){
  if(!Number.isInteger(first)||first<0||first>=pack.stops.length-1)
    throw new RangeError('Choose a starting platform before the terminus');
  const signal=scriptedSignal(pack);
  const passed=signal.distance_m<pack.stops[first].distance_m;
  return {
    length_m:pack.length_m,
    stops:pack.stops.map((s,i)=>({id:s.stop_id,distance_m:s.distance_m,side:s.side,
      arrival_s:s.arrival_s,departure_s:s.departure_s,timing_point:s.timepoint==='1',
      dwell_s:12+i*2,passengers:12+i*7})).slice(first),
    grades:pack.path.map(p=>({distance_m:p.distance_m,slope:p.grade})),
    signals:[passed ? {distance_m:signal.distance_m,release_s:0} : signal],
  };
}
