import assert from 'node:assert/strict';
import {Scene,Vector3} from 'three';
import {Walkers,transfer} from '../src/walkers.ts';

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
