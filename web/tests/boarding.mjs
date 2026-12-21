import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Walkers,transfer} from '../src/walkers.ts';
import {readFileSync} from 'node:fs';
import {position} from '../src/traffic.ts';

for(let i=0;i<5;i++){
  assert.equal(transfer(i,false,-1),undefined);
  assert.equal(transfer(i,true,0).moving,false);
  assert.equal(transfer(i,true,12),undefined);
  assert(transfer(i,false,3.5+i*1.14).x>3);
}
const scene=new Scene(),walkers=new Walkers(scene);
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
  const points=pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]);
  world.pack=pack;
  world.at=d=>position(points,Math.max(0,Math.min(pack.length_m,d)));
  world.tangent=d=>world.at(d+1).sub(world.at(d-1)).normalize();
  for(const stop of pack.stops.slice(0,-1))for(const error of [-7.5,-.35,0,4,7.5]){
    const front=stop.distance_m+error;
    walkers.reset();
    render('closed',0,front);
    const riders=scene.children.slice(11,16);
    let prev=riders.map(r=>r.position.clone());
    for(let tick=0;tick<=120;tick++){
      render('open',tick/10,front);
      prev=riders.map((r,i)=>{
        if(!r.visible)return;
        assert(r.position.distanceTo(prev[i])<.22,name+' '+stop.name+' at '+error+' / '+tick);
        return r.position.clone();
      });
    }
    assert(riders.every(r=>!r.visible));
  }
}
