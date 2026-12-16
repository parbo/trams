// Exercise the actual browser Wasm against both shipped route packs, including final boarding.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
initSync({module:readFileSync(new URL('../src/generated/trams_sim_bg.wasm',import.meta.url))});
for(const direction of ['outbound','inbound']){
  const p=JSON.parse(readFileSync(new URL(`../public/routes/${direction}/route.json`,import.meta.url),'utf8'));
  const route={length_m:p.length_m,stops:p.stops.map((s,i)=>({id:s.stop_id,distance_m:s.distance_m,side:s.side,arrival_s:s.arrival_s,departure_s:s.departure_s,timing_point:s.timepoint==='1',dwell_s:12+i*2,passengers:12+i*7})),grades:p.path.map(p=>({distance_m:p.distance_m,slope:p.grade})),signals:[{distance_m:p.stops[2].distance_m-65,release_s:p.stops[0].arrival_s+150}]};
  for(const free of [false,true]){
    const sim=new TramSimulation(JSON.stringify(route),free);
    let snap;
    for(let ticks=0;ticks<90000;ticks++){
      snap=JSON.parse(sim.snapshot());const s=snap.state;if(s.finished)break;
      const stop=route.stops[s.active_stop];let target=stop.distance_m;
      const signal=route.signals[0];if(s.clock_s<signal.release_s&&signal.distance_m>=s.distance_m-.1)target=Math.min(target,signal.distance_m-1);
      const remaining=target-s.distance_m;
      const desired=Math.min(11,Math.sqrt(Math.max(0,remaining-1)*1.1));
      let doors=0;
      if(Math.abs(stop.distance_m-s.distance_m)<7.5&&s.speed_mps<.05){
        if(s.doors==='closed')doors=1;
        if(s.doors==='open'&&s.dwell_remaining_s<=0)doors=3;
      }
      const brake=remaining<1.5||s.speed_mps>desired+.15?1:0;
      const power=brake||s.speed_mps>desired-.25?0:.65;
      sim.advance(.02,power,brake,false,doors);
    }
    assert(snap.state.finished,`${direction} completes`);
    assert.equal(snap.services.filter(s=>s.served).length,5);
    assert(snap.services.every(s=>Math.abs(s.stopping_error_m)<7.5));
    if(free)assert.equal(snap.report,null);else {assert.equal(snap.report.missed,0);assert.equal(snap.report.signal_interventions,0)}
    sim.restart();assert(Math.abs(JSON.parse(sim.snapshot()).state.distance_m-p.stops[0].distance_m)<1e-8);
    sim.free();console.log(`${direction}: ${free?'free drive':'scheduled'} finished, all 5 stops served`);
  }
}
