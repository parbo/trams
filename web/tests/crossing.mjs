import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
import {simulationRoute} from '../src/operations.ts';
import {Crossing} from '../src/crossing.ts';
initSync({module:readFileSync(new URL('../src/generated/trams_sim_bg.wasm',import.meta.url))});
for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  const first=pack.stops.findIndex(s=>s.name==='Brunnsparken');
  const start=pack.stops[first].distance_m;
  const early=new Crossing(pack);
  assert.ok(early.distance>start+8&&early.distance<start+50);
  early.update(0,start,0,true);
  assert.ok(early.clear);
  assert.equal(early.limit,undefined);
  const empty=new Crossing({...pack,path:[]});
  empty.update(0,start,0,false);
  assert.equal(empty.limit,undefined);
  const sim=new TramSimulation(JSON.stringify(simulationRoute(pack,first)),true);
  const late=new Crossing(pack);
  const step=bell=>{
    const s=JSON.parse(sim.snapshot()).state;
    late.update(s.clock_s,s.distance_m,s.speed_mps,bell);
    sim.set_obstruction(late.limit);
    sim.advance(1,1,0,false,0);
    return JSON.parse(sim.snapshot()).state;
  };
  for(let i=0;i<20;i++)step(false);
  assert.equal(late.offset,.55);
  assert.equal(step(false).distance_m,late.distance-4);
  assert.equal(step(true).speed_mps,0);
  assert.equal(step(false).speed_mps,0);
  for(let i=0;i<6;i++)step(false);
  assert.ok(step(false).distance_m>late.distance);
  sim.free();
}
