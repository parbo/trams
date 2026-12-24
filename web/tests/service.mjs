import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
import {simulationRoute} from '../src/operations.ts';
import {Street} from '../src/street.ts';
import {Switch} from '../src/switch.ts';
import {Traction} from '../src/traction.ts';
import {advanceService,applyStreet} from '../src/service.ts';

initSync({module:readFileSync(new URL('../src/generated/trams_sim_bg.wasm',import.meta.url))});
const load=(dir,file)=>JSON.parse(readFileSync(new URL('../public/routes/'+dir+'/'+file+'.json',import.meta.url)));

for(const [name,follow] of [['inbound',true],['inbound-full',true],['inbound-full',false],
                            ['outbound',false],['outbound-full',false]]){
  const pack=load(name,'route'),traffic=load(name,'traffic');
  const first=follow?pack.stops.findIndex(s=>s.name==='Frihamnen'):0;
  const route=simulationRoute(pack,first,follow);
  const simulation=new TramSimulation(JSON.stringify(route),follow);
  const initial=simulation.snapshot();
  const drive=new Traction();
  for(const restart of [true,false]){
    const sw=new Switch(pack,first,true,0);
    const street=new Street(pack,traffic,sw);
    let snap=JSON.parse(simulation.snapshot());
    assert.ok(Math.abs(snap.state.distance_m-route.stops[0].distance_m)<1e-8);
    assert.ok(!street.crossing.warned&&!sw.secured&&sw.lever==='holder');
    const events=[];
    let sawFive=false,held=false,stoppedAt;
    function release(){drive.release('key');held=false}
    function action(k){
      if(!street.action(k,snap.state,drive.notch<0))return;
      events.push(k);
      if(sw.secured){release();drive.set(-4)}
    }
    for(let tick=0;tick<80000&&!snap.state.finished;tick++){
      const state=snap.state,{distance_m:d,speed_mps:v}=state;
      const dt=.1;
      const input={simulation,street,drive,state,dt,walk:0,bell:false};
      const next=route.stops[state.active_stop];
      let command=0;
      if(sw.secured){
        assert.equal(d,stoppedAt);
        assert.equal(v,0);
        assert.ok(!street.occupied&&drive.notch<0);
        if(!sw.outside){
          if(!sw.aligned)action(sw.lever==='holder'?'l':'f');
          else action(sw.lever==='hand'?'l':'k');
        }else if(sw.lever==='socket'||(!sw.aligned&&sw.atPoints))action('l');
        else if(sw.aligned&&sw.atDoor)action('f');
        else input.walk=sw.aligned?-1:1;
      }else if(sw.canRecover(d,v,drive.notch<0)){
        stoppedAt=d;
        action('k');
      }else{
        const signal=snap.signals[0];
        let goal=Math.min(next.distance_m,street.shared.limit,street.pedestrianLimit,sw.limit??Infinity);
        if(signal.red&&signal.distance_m>=d)goal=Math.min(goal,signal.distance_m-1);
        if(street.crossing.limit!==undefined&&!street.crossing.warned&&street.crossing.offset<1.6){
          const before=simulation.snapshot();
          applyStreet({...input,dt:0,bell:true});
          assert.equal(JSON.parse(before).state.clock_s,JSON.parse(simulation.snapshot()).state.clock_s);
          events.push('b');
        }
        if(Math.abs(next.distance_m-d)<7.5&&v<.05){
          if(state.doors==='closed')command=1;
          if(state.doors==='open'&&state.dwell_remaining_s<=0)command=3;
        }
        const gap=goal-d,desired=Math.min(11,Math.sqrt(Math.max(0,gap-1)*1.05));
        if(command||state.doors!=='closed'||gap<1.5||v>desired+.1){
          release();
          drive.manualStopControl('brake',false);
        }else if(v<desired-.25){
          if(!held){drive.power('key');held=true}
        }else{
          release();
          drive.manualStopControl('coast',false);
        }
      }
      if(sw.lever==='socket'&&sw.confirmed===null&&restart)break;
      snap=advanceService(input,command,false);
      if(street.shared.leader?.run.line==='5'&&street.shared.limit-d<120)sawFive=true;
      if(drive.notch<=0)held=false;
      assert.ok(snap.state.distance_m<=street.shared.limit+.01);
    }
    if(restart){
      assert.ok(sw.outside&&sw.secured&&sw.lever==='socket'&&sw.confirmed===null);
      simulation.restart();
      drive.set(-4);
      assert.deepEqual(JSON.parse(simulation.snapshot()),JSON.parse(initial));
      continue;
    }
    assert.ok(snap.state.finished,JSON.stringify(snap.state));
    assert.equal(snap.services.filter(s=>s.served).length,route.stops.length);
    assert.ok(street.crossing.clear&&events.includes('b'));
    assert.equal(events.filter(k=>k!=='b').join(''),'klflllflk');
    assert.ok(sw.aligned&&!sw.secured&&!sw.outside&&sw.lever==='holder');
    if(follow)assert.ok(sawFive);
    console.log(name,route.stops.length,'stops after interrupted manual recovery',events.join(''));
  }
  simulation.free();
}
