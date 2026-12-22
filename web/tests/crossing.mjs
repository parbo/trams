import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
import {simulationRoute} from '../src/operations.ts';
import {Crossing} from '../src/crossing.ts';
import {Walkers} from '../src/walkers.ts';
import {Scene,Vector3} from 'three';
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
  const scene=new Scene(),walkers=new Walkers(scene);
  const world={pack,at:d=>new Vector3(0,0,-d),tangent:()=>new Vector3(0,0,-1)};
  const person=walkers.people[0];
  for(const delay of [0,4]){
    const crossing=new Crossing(pack);
    const tick=(t,bell=true)=>{
      crossing.update(t,start,0,bell);
      walkers.render(world,start,t,crossing,'closed',0);
    };
    tick(0,false);
    tick(delay);
    assert.equal(crossing.warnedAt,delay);
    const initial=crossing.offset;
    const facing=person.root.rotation.y;
    tick(delay+.2);
    assert.equal(crossing.offset,initial);
    assert.equal(person.head.rotation.x,0);
    assert(person.root.rotation.y>facing&&person.root.rotation.y<facing+Math.PI/2);
    tick(delay+.5);
    const arm=person.limbs[3];
    assert(delay?arm.rotation.x< -2:arm.rotation.z>2);
    const paused=person.root.position.clone();
    tick(delay+.5);
    assert(person.root.position.equals(paused));
    if(delay){
      assert(crossing.offset>initial&&!crossing.clear);
      assert.equal(crossing.limit,crossing.distance-4);
    }else assert.equal(crossing.offset,4.2);
    tick(delay+3);
    assert.equal(person.limbs[3].rotation.z,0);
    assert.equal(crossing.warnedAt,delay);
    assert(crossing.clear);
  }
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
