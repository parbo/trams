// Exercise the actual browser Wasm against both shipped route packs, including final boarding.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
import {simulationRoute} from '../src/operations.ts';
import {stopResults} from '../src/report.ts';
const timing={name:'Test',timepoint:'1',arrival_s:90,departure_s:100};
const served={stop_index:0,served:true,arrival_s:104,departure_s:98,stopping_error_m:-2.3};
const review=service=>stopResults([timing],0,[service])[0];
assert.deepEqual(review(served),{name:'Test',position:'2.3 m short',timing:'2 s early',delta:-2});
assert.deepEqual(review({...served,departure_s:null,stopping_error_m:1.1}),
  {name:'Test',position:'1.1 m past',timing:'14 s late',delta:14});
assert.equal(review({...served,served:false,stopping_error_m:null}).position,'Missed');
initSync({module:readFileSync(new URL('../src/generated/trams_sim_bg.wasm',import.meta.url))});
for(const direction of ['outbound','inbound','outbound-full','inbound-full']){
  const p=JSON.parse(readFileSync(new URL(`../public/routes/${direction}/route.json`,import.meta.url),'utf8'));
  const full=direction.endsWith('-full');
  assert.equal(p.stops.length,full?27:5);
  for(const first of (full?[0,10,24]:[0,1,2,3])){
  const route=simulationRoute(p,first);
  for(const free of [false,true]){
    const sim=new TramSimulation(JSON.stringify(route),free);
    const initial=JSON.parse(sim.snapshot());
    assert.equal(initial.state.clock_s,p.stops[first].arrival_s);
    assert.equal(initial.signals[0].red,first<p.stops.findIndex(s=>s.name==='Brunnsparken'));
    let snap;
    for(let ticks=0;ticks<250000;ticks++){
      snap=JSON.parse(sim.snapshot());const s=snap.state;if(s.finished)break;
      const stop=route.stops[s.active_stop];let target=stop.distance_m;
      const signal=snap.signals[0];if(signal.red&&signal.distance_m>=s.distance_m-.1)target=Math.min(target,signal.distance_m-1);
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
    assert.equal(snap.services.filter(s=>s.served).length,p.stops.length-first);
    assert(snap.services.every(s=>Math.abs(s.stopping_error_m)<7.5));
    if(!free){
      const rows=stopResults(p.stops,first,snap.services);
      assert.deepEqual(rows.map(r=>r.name),p.stops.slice(first).map(s=>s.name));
      const total=rows.reduce((sum,r)=>sum+Math.abs(r.delta??0),0);
      assert(Math.abs(total-snap.report.punctuality_error_s)<1e-6);
    }
    if(free)assert.equal(snap.report,null);else {assert.equal(snap.report.missed,0);assert.equal(snap.report.signal_interventions,0)}
    sim.restart();assert(Math.abs(JSON.parse(sim.snapshot()).state.distance_m-p.stops[first].distance_m)<1e-8);
    sim.free();console.log(`${direction}: ${free?'free drive':'scheduled'} finished, from ${p.stops[first].name}, all remaining stops served`);
  }
  }
}

const p=JSON.parse(readFileSync(new URL('../public/routes/outbound/route.json',import.meta.url),'utf8'));
const route=simulationRoute(p),sim=new TramSimulation(JSON.stringify(route),false);
let snap;
for(let frames=0;frames<1000;frames++){
  sim.advance(.25,1,0,false,0);snap=JSON.parse(sim.snapshot());
  if(snap.state.signal_wait!==null)break;
}
assert.equal(snap.state.signal_wait,0,'A fast arrival is held before Brunnsparken');
assert(snap.signals[0].red);assert(snap.signals[0].remaining_s>0);
const before=snap.state.clock_s;
sim.advance(0,0,1,false,0);
assert.equal(JSON.parse(sim.snapshot()).state.clock_s,before,'Paused elapsed time leaves the countdown unchanged');
const wait=Math.ceil(snap.signals[0].remaining_s);
assert(wait<=10,'The tutorial signal cannot require a long service-time wait once approached');
for(let frames=0;frames<wait;frames++)sim.advance(1,0,1,false,0);
snap=JSON.parse(sim.snapshot());
assert(Math.abs(snap.state.clock_s-before-wait)<1e-8,'Signal time advances at 1x even at 1 FPS');
assert.equal(snap.signals[0].red,false,'The renderer receives green from the actual simulation');
assert.equal(snap.signals[0].remaining_s,0);
assert.equal(snap.state.signal_wait,null);
for(let i=0;i<5;i++)sim.advance(1,1,0,false,0);
assert(JSON.parse(sim.snapshot()).state.distance_m>route.signals[0].distance_m,'The tram can proceed after clearance');
sim.free();
console.log(`Brunnsparken signal: red arrival, pause, ${wait}s wait at 1 FPS, green and departure verified`);
