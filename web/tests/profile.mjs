import assert from 'node:assert/strict';
import {FrameWindow} from '../src/profile.ts';
const w=new FrameWindow();
const main={calls:250,triangles:100000},feeds={calls:500,triangles:200000};
const baseline={meanDraws:250,peakDraws:250,meanTriangles:100000,peakTriangles:100000,peakPending:0,streamingWorst:0};
for(let i=0;i<250;i++)assert.equal(w.sample(i*20,i%5===1?feeds:main),undefined);
assert.deepEqual(w.sample(5000,main),{fps:50,p95:20,worst:20,
  peakPending:0,streamingWorst:0,
  meanDraws:300,peakDraws:500,meanTriangles:120000,peakTriangles:200000});
for(let i=1;i<=200;i++)w.sample(5000+i*15,main);
assert.deepEqual(w.sample(10000,main),{fps:40.2,p95:15,worst:2000,...baseline});
w.sample(11000,feeds);
w.reset();
assert.equal(w.sample(1e6,main),undefined);
assert.deepEqual(w.sample(1e6+5000,main),{fps:.2,p95:5000,worst:5000,...baseline});
w.reset();
w.sample(0,main);
w.sample(16,main,4);
w.sample(50,main,0);
w.sample(4984,main);
const first=w.sample(5000,main,2);
assert.equal(first.peakPending,4);
assert.equal(first.streamingWorst,34);
w.sample(5028,main);
const second=w.sample(10000,main);
assert.equal(second.peakPending,2);
assert.equal(second.streamingWorst,28);
