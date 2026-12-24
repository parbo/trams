import {Windscreen} from '../src/wipers.ts';
import assert from 'node:assert/strict';
const w=new Windscreen();
for(let i=0;i<6;i++)w.update(1,1);
assert.ok(w.water.every(v=>v===255));
w.mode=2;
w.update(.36,1);
assert.ok(w.water[10]<30&&w.water[180]===255);
w.update(.36,1);
assert.ok(w.water.every(v=>v<55));
w.mode=0;
w.update(1,1);
assert.equal(w.phase,0);
w.mode=1;
w.update(1.6,.55);
assert.ok(w.delay>0&&w.phase===0);
w.update(1,0);
assert.ok(!w.pane.visible&&w.water.every(v=>!v));
w.mode=3;
w.update(.34,1);
const wet=w.water.slice(),moving=w.angle;
assert.ok(moving>0&&wet.some(v=>v>0));
w.update(0,1);
assert.deepEqual(w.water,wet);
assert.equal(w.angle,moving);
w.clear();
assert.equal(w.mode,3);
assert.equal(w.angle,0);
assert.equal(w.pane.material.uniforms.sweep.value,0);
assert.equal(w.pane.material.uniforms.elapsed.value,0);
assert.ok(w.water.every(v=>v===0));

for(const mode of [1,2,3]){
  const run=fps=>{
    const pane=new Windscreen();
    pane.update(5,1);
    pane.mode=mode;
    for(let i=0;i<5*fps;i++)pane.update(1/fps,1);
    return pane;
  };
  const smooth=run(120);
  for(const fps of [1,15,30,60]){
    const slow=run(fps);
    assert(Math.abs(slow.angle-smooth.angle)<1e-8);
    assert(slow.water.every((v,i)=>Math.abs(v-smooth.water[i])<=1));
  }
}
