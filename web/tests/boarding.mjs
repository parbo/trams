import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Walkers,transfer} from '../src/walkers.ts';
import {readFileSync} from 'node:fs';
import {position} from '../src/traffic.ts';
import {platformGeometry} from '../src/platform.ts';
import {curvedTrack} from '../src/rails.ts';
import {initSync,TramSimulation} from '../src/generated/trams_sim.js';
import {simulationRoute} from '../src/operations.ts';

initSync({module:readFileSync(new URL('../src/generated/trams_sim_bg.wasm',import.meta.url))});

for(let i=0;i<5;i++){
  assert.equal(transfer(i,false,-1),undefined);
  assert.equal(transfer(i,true,0).moving,false);
  assert.equal(transfer(i,true,12),undefined);
  assert(transfer(i,false,3.5+i*1.14).x>3);
}
const scene=new Scene(),walkers=new Walkers(scene);
const transfers=scene.children.slice(6,16);
function checkSpacing(){
  for(let i=0;i<transfers.length;i++){
    const a=transfers[i];
    if(!a.visible)continue;
    for(let j=i+1;j<transfers.length;j++){
      const b=transfers[j];
      if(b.visible)assert.ok(a.position.distanceToSquared(b.position)>=.52**2,
        'Overlapping passenger paths at riders '+i+' and '+j);
    }
  }
}
const world={pack:{stops:[{distance_m:100},{distance_m:400}]},
  at:d=>new Vector3(0,0,-d),tangent:()=>new Vector3(0,0,-1)};
const render=(phase,t,front=100)=>{
  walkers.render(world,front,200+t,{distance:1000},phase,t);
  return scene.children.slice(6).filter(p=>p.visible).map(p=>p.position.toArray());
};
assert.equal(render('closed',0).length,5);
assert.equal(render('opening',0).length,5);
assert.equal(render('open',2).length,10);
assert.deepEqual(render('open',5),render('open',5));
assert.equal(render('closing',12).length,5);
assert.deepEqual(render('closed',14,110),render('closing',12));
walkers.reset();
assert.equal(render('closed',0,400).length,0);
assert.equal(render('open',2,400).length,5);
for(const front of [92.5,107.5]){
  for(const [x,,z] of render('open',2,front))assert(x>1&&z>=-104&&z<=-70);
}

// Walk the full stopping tolerance, including transitions between usable
// doors. No waiting rider may vanish or jump when the doors start opening.
for(let k=-75;k<=75;k++){
  const front=100+k/10;
  walkers.reset();
  const waiting=render('closed',0,front);
  assert.deepEqual(render('opening',0,front),waiting);
  const boarders=scene.children.slice(11,16);
  let previous=waiting;
  for(let tick=0;tick<=120;tick++){
    render('open',tick/10,front);
    checkSpacing();
    previous=boarders.map((rider,i)=>{
      if(!rider.visible){
        if(previous[i])assert(previous[i][0]<1.3,'Rider vanished outside door');
        return;
      }
      const [x,y,z]=rider.position.toArray();
      const [a,b,c]=previous[i];
      assert(Math.hypot(x-a,y-b,z-c)<.22,'Rider jumped at '+front+' / '+tick);
      if(tick<=41)assert(x>3,'Boarding before last passenger stepped off');
      return [x,y,z];
    });
  }
  assert(boarders.every(r=>!r.visible),'Still boarding after minimum dwell');
}

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  const points=curvedTrack(pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]));
  world.pack=pack;
  world.at=d=>position(points,Math.max(0,Math.min(pack.length_m,d)));
  world.tangent=d=>world.at(d+1).sub(world.at(d-1)).normalize();
  // Drive the visuals from the real door state. An early close must not
  // skip a transfer or change the positions on paused frames.
  const route=simulationRoute(pack);
  const sim=new TramSimulation(JSON.stringify(route),false);
  const dwell=route.stops[0].dwell_s;
  assert.equal(dwell,12);
  const step=command=>{
    sim.advance(.1,0,1,false,command);
    const {state:s}=JSON.parse(sim.snapshot());
    const draw=()=>render(s.doors,dwell-s.dwell_remaining_s,s.distance_m);
    const riders=draw();
    assert.deepEqual(draw(),riders);
    return {s,riders};
  };
  walkers.reset();
  let frame=step(1);
  assert.equal(frame.s.doors,'opening');
  for(let i=0;i<34;i++)frame=step(0);
  assert.equal(frame.riders.length,10);
  frame=step(3);
  assert.equal(frame.s.last_rejection,'dwell_incomplete');
  assert.equal(frame.s.doors,'open');
  assert.equal(frame.riders.length,10);
  for(let i=0;i<100;i++)frame=step(0);
  assert.ok(frame.s.dwell_remaining_s<1e-8);
  assert.ok(transfers.slice(5).every(r=>!r.visible));
  assert.equal(step(3).s.doors,'closing');
  sim.restart();
  walkers.reset();
  assert.equal(step(0).riders.length,5);
  sim.free();
  for(const stop of pack.stops){
    // Use the top triangles of the rendered platform, including the end
    // caps in plan view. A centreline distance alone misses the corners.
    const pos=platformGeometry(stop.distance_m,world.at).attributes.position;
    const triangles=[];
    for(let i=6;i<pos.count-6;i+=24)for(const start of [i,i+3]){
      const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(pos,start+j));
      const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
      const det=bx*cz-bz*cx;
      triangles.push(({x,z})=>{
        const u=((x-a.x)*cz-(z-a.z)*cx)/det;
        const v=((z-a.z)*bx-(x-a.x)*bz)/det;
        return u>=0&&v>=0&&u+v<=1;
      });
    }
    const terminal=stop===pack.stops.at(-1);
    const errors=Array.from({length:151},(_,i)=>(i-75)/10);
    for(const error of [...errors,-.35]){
      const front=stop.distance_m+error;
      walkers.reset();
      render('closed',0,front);
      const riders=scene.children.slice(11,16);
      let prev=riders.map(r=>r.position.clone());
      for(let tick=0;tick<=120;tick++){
        render('open',tick/10,front);
        checkSpacing();
        prev=riders.map((r,i)=>{
          if(!r.visible)return;
          assert.ok(!terminal,'Unexpected boarding at '+stop.name);
          if(tick<=41)assert.ok(triangles.some(inside=>inside(r.position)),
            'Outside platform at '+stop.name+' / '+error+' / '+i);
          assert(r.position.distanceTo(prev[i])<.22,name+' '+stop.name+' at '+error+' / '+tick);
          return r.position.clone();
        });
      }
      assert(riders.every(r=>!r.visible));
    }
  }
}
