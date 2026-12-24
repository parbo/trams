import assert from 'node:assert/strict';
import * as T from 'three';
import {StreetProbe} from '../src/probe.ts';

const probe=new StreetProbe(),scene=new T.Scene(),front=new T.Vector3(),tram=new T.Group(),cab=new T.Group();
let frames=0;
const renderer={
  setRenderTarget(target,face){
    if(!target)return;
    assert.notEqual(target.texture,probe.map.value);
    assert.notEqual(target.texture,probe.history.value);
    assert.equal(face,frames%6);
  },
  render(){
    assert(!tram.visible&&!cab.visible);
    frames++;
  }
};
function draw(active=true){
  probe.update(renderer,scene,front,tram,cab,0,active);
  assert(tram.visible&&cab.visible);
}
for(let i=0;i<6;i++)draw();
assert(probe.enabled.value);
draw();
assert.equal(frames,6,'A stationary view should reuse the latest capture');
for(let pass=0;pass<6;pass++){
  const old=probe.map.value,centre=probe.centre.value.clone();
  for(let i=0;i<6;i++){
    front.x+=1;
    draw();
    if(i<5&&pass)assert(Math.abs(probe.mix.value-(i+1)/6)<1e-6);
  }
  assert.notEqual(probe.map.value,old);
  assert.equal(probe.history.value,old);
  assert.deepEqual(probe.oldCentre.value,centre);
  assert.equal(probe.mix.value,0);
}
draw(false);
assert(!probe.enabled.value);
assert.equal(probe.history.value,null);
assert.equal(probe.map.value,null);
