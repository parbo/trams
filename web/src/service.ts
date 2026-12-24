import type {TramSimulation} from './generated/trams_sim';
import type {Service} from './report.ts';
import type {SignalState} from './operations.ts';
import type {Street} from './street.ts';
import type {Traction} from './traction.ts';

type State={
  clock_s:number;distance_m:number;speed_mps:number;doors:string;door_remaining_s:number;
  dwell_remaining_s:number;active_stop:number|null;signal_wait:number|null;
  last_rejection:string|null;door_command_tick:number;finished:boolean;
};
export type Snapshot={
  state:State;signals:SignalState[];services:Service[];
  report:null|{
    served:number;missed:number;points:number;total_stopping_error_m:number;
    punctuality_error_s:number;braking_comfort_cost:number;signal_interventions:number;
  };
};
type Frame={
  simulation:TramSimulation;street:Street;drive:Traction;state:State;
  dt:number;walk:number;bell:boolean;
};

// A short bell press can start a reaction between frames, without advancing
// time or consuming a pending door command.
export function applyStreet({simulation,street,drive,state,dt,walk,bell}:Frame){
  const limit=street.update(state,dt,walk,bell);
  simulation.set_obstruction(Number.isFinite(limit)?limit:undefined);
  if(limit-state.distance_m<.1)drive.set(-4);
}

export function advanceService(input:Frame,command:number,emergency:boolean):Snapshot{
  const {simulation,street,drive,state,dt}=input;
  if(command===1||state.doors!=='closed')drive.release();
  drive.advance(dt);
  applyStreet(input);
  const handle=drive.notch;
  simulation.advance(dt,Math.max(0,handle)/4,Math.max(0,-handle)/4,emergency,command);
  const snapshot:Snapshot=JSON.parse(simulation.snapshot());
  // Check the old boundary before the leader advances again.
  if(street.shared.limit-snapshot.state.distance_m<.01)drive.set(-4);
  return snapshot;
}
