import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
import {simulationRoute} from '../src/operations.ts';
import {SharedTrack} from '../src/shared.ts';

initSync({module:readFileSync(new URL('../src/generated/trams_sim_bg.wasm',import.meta.url))});
const load=(name,file)=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file+'.json',import.meta.url)));

// Start a chapter with a platform occupied halfway through another tram's
// trip. It must wait there, retaining its stop and remaining boarding time.
{
  const run={stops:[[0,0,0],[70,90,300],[150,150,600]]};
  const track=new SharedTrack({shared:[run],branch:{exit:true,junction:500}});
  track.update(75,300);
  track.update(100,339);
  assert.equal(track.actors.length,0);
  track.update(101,340);
  assert.equal(track.actors.length,1);
  assert.equal(track.actors[0].pose.distance,300);
  assert.equal(track.actors[0].time,75);
  track.update(102,350);
  assert.equal(track.actors[0].time,76);
}

// Two trains queue behind a stopped player, without jumping back to timetable
// distance when the player departs. A third cannot spawn on the same platform.
{
  const shared=[0,12,24].map(t=>({stops:[[t,t,0],[t+100,t+100,500]]}));
  const track=new SharedTrack({shared,branch:{exit:true,junction:400}});
  for(let t=0;t<=100;t++){
    track.update(t,110);
    for(let i=0;i<track.actors.length;i++)assert(track.actors[i].pose.distance<=110-40*(i+1));
  }
  assert.equal(track.actors.length,2);
  assert(Math.abs(track.actors[0].pose.distance-70)<.01);
  track.update(101,125);
  assert(track.actors[0].pose.distance>70&&track.actors[0].pose.distance<78);
  for(let t=102;t<120;t++)track.update(t,300);
  assert.equal(track.actors.length,3);
}

for(const name of ['inbound','outbound','inbound-full','outbound-full']){
  const pack=load(name,'route'),data=load(name,'traffic');
  const branch=data.branch;
  assert(!data.shared.some(run=>run.id===pack.trip.trip_id));
  assert.equal(new Set(data.shared.map(r=>r.id)).size,data.shared.length);
  const track=new SharedTrack(data);
  const run=data.shared.find(r=>r.branch);
  const anchor=pack.path.find(p=>p.distance_m===branch.junction);
  const start=track.sample(run,branch.junction+(branch.exit?.001:-.001));
  assert(Math.hypot(start.x-anchor.x,start.z+anchor.y,start.y-anchor.z)<.002);
  for(const first of [0,Math.floor(pack.stops.length/2)]){
    const sim=new SharedTrack(data);
    let d=pack.stops[first].distance_m;
    for(let t=pack.stops[first].arrival_s;t<pack.stops.at(-1).arrival_s+600;t++){
      sim.update(t,d);
      assert(sim.limit>=d-.001,name+' at '+t+' limit '+sim.limit+' player '+d);
      for(const actor of sim.actors){
        const front=actor.pose.distance;
        if(actor.run.branch&&(branch.exit?front>branch.junction+50:front<branch.junction-85))continue;
        assert(Math.abs(front-d)>=39.99,name+' at '+t+' front '+front+' player '+d);
      }
      if(t%180<120)d=Math.min(d+10,sim.limit,pack.length_m);
    }
  }
  if(!branch.exit)continue;
  const first=pack.stops.findIndex(s=>s.name==='Frihamnen');
  const route=simulationRoute(pack,first,true);
  const sim=new TramSimulation(JSON.stringify(route),true);
  let followed=false,turned=false,passed=false;
  for(let i=0;i<260;i++){
    const {state:s}=JSON.parse(sim.snapshot());
    track.update(s.clock_s,s.distance_m);
    if(!i){
      assert.equal(track.leader.run.line,'5');
      assert(Math.abs(track.leader.pose.distance-s.distance_m-87)<2);
    }
    if(track.limit-s.distance_m<10)followed=true;
    const train=track.actors.find(a=>a.run.id==='141010001468544936');
    if(train&&train.pose.distance>branch.junction+51){
      assert(track.sample(train.run,train.pose.distance));
      assert.notEqual(track.leader,train);
      turned=true;
    }
    if(s.distance_m>branch.junction){passed=true;break}
    sim.set_obstruction(Number.isFinite(track.limit)?track.limit:undefined);
    sim.advance(1,1,0,false,0);
    assert(JSON.parse(sim.snapshot()).state.distance_m<=track.limit+.001);
  }
  assert.deepEqual({followed,turned,passed},{followed:true,turned:true,passed:true});
  sim.free();
  console.log(name,'followed Line 5 and cleared the fork');
}
