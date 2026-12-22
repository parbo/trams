import assert from 'node:assert/strict';
import {TramAudio} from '../src/audio.ts';

let repeat;
const starts=[];
globalThis.window={
  setInterval(fn,ms){assert.equal(ms,210);repeat=fn;return 1},
  clearInterval(){repeat=undefined},
};
const sound=new TramAudio();
sound.ctx={
  currentTime:0,
  sampleRate:48000,
  createBuffer:(_,length)=>{
    const data=new Float32Array(length);
    return {getChannelData:()=>data};
  },
  createBufferSource:()=>({connect(){},start(){starts.push(this.buffer)}}),
};
sound.enabled=true;
sound.bell(true);
assert.equal(starts.length,1);
const samples=starts[0].getChannelData(0);
const rms=t=>{
  const segment=samples.slice(t*48000,(t+.05)*48000);
  return Math.sqrt(segment.reduce((sum,v)=>sum+v*v,0)/segment.length);
};
assert(rms(0)>rms(.21)&&rms(.21)>.02&&rms(1.25)<.002);
assert.equal(Math.abs(samples.at(-1)),0);
sound.bell(true);
repeat();
assert.equal(starts.length,2);
assert.equal(starts[0],starts[1]);
sound.bell(false);
assert.equal(repeat,undefined);
sound.enabled=false;
sound.bell(true);
repeat();
assert.equal(sound.ringing,true);
assert.equal(starts.length,2);
sound.bell(false);
