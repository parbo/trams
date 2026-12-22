import type {Stop} from './scene';

export type Service={
  stop_index:number;served:boolean;stopping_error_m:number|null;
  arrival_s:number|null;departure_s:number|null;
};

export function stopResults(stops:Stop[],first:number,services:Service[]){
  return services.map(service=>{
    const stop=stops[first+service.stop_index];
    const error=service.stopping_error_m;
    // Match the simulator's departure-first scoring at timing points.
    const delta=!service.served||stop.timepoint!=='1'?null:
      service.departure_s!==null?service.departure_s-stop.departure_s:
      service.arrival_s!==null?service.arrival_s-stop.arrival_s:null;
    const metres=error===null?null:Math.abs(error).toFixed(1);
    const seconds=delta===null?null:Math.round(Math.abs(delta));
    const position=!service.served?'Missed':metres===null?'—':metres==='0.0'?'On mark':
      metres+' m '+(error!<0?'short':'past');
    const timing=seconds===null?'—':seconds===0?'On time':seconds+' s '+(delta!<0?'early':'late');
    return {name:stop.name,position,timing,delta};
  });
}
