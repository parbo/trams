import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
import {simulationRoute} from '../src/operations.ts';
import {Switch} from '../src/switch.ts';
import {Street} from '../src/street.ts';
import {mappedPaths} from '../src/footpaths.ts';

initSync({module:readFileSync(new URL('../src/generated/trams_sim_bg.wasm',import.meta.url))});
const load=(name,file)=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file+'.json',import.meta.url)));

for(const name of ['inbound','outbound','inbound-full','outbound-full']){
  const pack=load(name,'route'),data=load(name,'traffic');
  // A new service can enter after the pedestrian leaves the kerb. Keep its
  // starting platform free until the walker clears, including a late bell.
  {
    const points=new Switch(pack,0,false,1);
    const timetable={...data,runs:[],shared:[]};
    const crossing=pack.stops.find(s=>s.name==='Brunnsparken');
    const d=crossing.distance_m;
    const run={stops:[[2,12,d],[90,90,d+300]]};
    timetable.shared.push(run);
    const street=new Street(pack,timetable,points);
    const state={distance_m:d-45,speed_mps:14,clock_s:0};
    const tick=(t,bell=false)=>{
      state.clock_s=t;
      return street.update(state,1,0,bell);
    };
    tick(0);
    state.speed_mps=0;
    for(let i=1;i<=6;i++){
      tick(i,i===4);
      if(i<=5)assert.equal(street.shared.actors.length,0,name+' entered occupied footway');
    }
    assert(street.crossing.clear);
    tick(7);
    assert.equal(street.shared.actors[0].pose.distance,d);
    assert.equal(street.shared.actors[0].time,run.stops[0][0]);
  }
  for(const site of mappedPaths(pack,data)){
    // The leading tram clears at t=4. Its follower missed the t=1 departure,
    // so the timetable alone cannot predict its entry during the walk.
    const d=site.distance;
    const leader={stops:[[-6,-6,d+36]]};
    const follower={stops:[[1,11,d],[90,90,d+300]]};
    const street=new Street(pack,{...data,runs:[],shared:[leader,follower]},new Switch(pack,0,false,1));
    const path=street.paths.find(p=>p.way===site.way);
    for(let t=0;t<=14;t++){
      street.update({clock_s:t,distance_m:d-52,speed_mps:0},1,0,false);
      if(t===4)assert(path.walking);
      if(path.walking)assert(!street.shared.actors.some(a=>a.run===follower));
    }
    assert.equal(path.offset,path.right);
    assert.equal(street.shared.actors[0].run,follower);
  }
  for(const follow of name.startsWith('inbound')?[true,false]:[false]){
    const first=follow?pack.stops.findIndex(s=>s.name==='Frihamnen'):0;
    const route=simulationRoute(pack,first,follow);
    if(follow)assert.equal(route.stops[0].arrival_s,24210);
    const sim=new TramSimulation(JSON.stringify(route),follow);
    const sw=new Switch(pack,first,true,0);
    const street=new Street(pack,data,sw);
    let snap,securedAt,returned=false,sawFive=false,usedBell=false;
    const dt=.1;
    for(let ticks=0;ticks<65000;ticks++){
      snap=JSON.parse(sim.snapshot());
      const s=snap.state;
      if(s.finished)break;
      const {distance_m:d,speed_mps:speed}=s;
      const key=k=>street.action(k,s,true);
      let walk=0;
      if(sw.secured){
        assert.equal(d,securedAt);
        assert.equal(speed,0);
        assert(!street.occupied);
        if(!sw.outside){
          if(!sw.aligned)key(sw.lever==='holder'?'l':'f');
          else if(sw.lever==='hand')key('l');
          else {key('k');returned=true}
        }else if(sw.lever==='socket'||(!sw.aligned&&sw.atPoints))key('l');
        else if(sw.aligned&&sw.atDoor)key('f');
        else walk=sw.aligned?-1:1;
      }else if(!sw.aligned&&sw.distance-d<25&&speed===0){
        key('k');
        if(sw.secured)securedAt=d;
      }
      const bell=street.crossing.limit!==undefined&&street.crossing.offset<1.6;
      if(bell)usedBell=true;
      const limit=street.update(s,dt,walk,bell);
      assert(limit>=d-.001,name+' unexpected obstruction '+limit+' at '+d);
      if(street.shared.leader?.run.line==='5'&&street.shared.limit-d<120)sawFive=true;
      sim.set_obstruction(Number.isFinite(limit)?limit:undefined);
      const stop=route.stops[s.active_stop],signal=snap.signals[0];
      let target=Math.min(stop.distance_m,limit);
      if(signal.red&&signal.distance_m>=d-.1)target=Math.min(target,signal.distance_m-1);
      const remaining=target-d;
      const desired=Math.min(11,Math.sqrt(Math.max(0,remaining-1)*1.1));
      let doors=0;
      if(Math.abs(stop.distance_m-d)<7.5&&speed<.05){
        if(s.doors==='closed')doors=1;
        if(s.doors==='open'&&s.dwell_remaining_s<=0)doors=3;
      }
      const brake=remaining<1.5||speed>desired+.15?1:0;
      const power=brake||speed>desired-.25?0:.65;
      sim.advance(dt,power,brake,false,doors);
    }
    assert(snap.state.finished,name+' stalled at '+JSON.stringify(snap.state));
    assert.equal(snap.services.filter(s=>s.served).length,route.stops.length);
    assert(sw.aligned&&returned&&sw.lever==='holder'&&!sw.secured);
    assert(usedBell&&street.crossing.clear);
    const passed=street.paths.filter(path=>path.distance>route.stops[0].distance_m);
    assert(passed.some(path=>path.offset===path.right),name+' no routine pedestrian crossed');
    assert(passed.every(path=>!path.walking&&path.limit===undefined));
    if(follow)assert(sawFive);
    else assert.equal(snap.report.signal_interventions,0);
    console.log(name,route.stops.length,'stops, bell, manual switch and'+(sawFive?' Line 5':' traffic'));
    sim.free();
  }
}
