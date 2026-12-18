import assert from 'node:assert/strict';
import {TramAudio} from '../src/audio.ts';

let repeat,starts=0;
globalThis.window={
  setInterval(fn,ms){assert.equal(ms,210);repeat=fn;return 1},
  clearInterval(){repeat=undefined},
};
const sound=new TramAudio();
sound.ctx={
  currentTime:0,
  createOscillator:()=>({frequency:{},connect:g=>g,start(){starts++},stop(){}}),
  createGain:()=>({gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}}),
};
sound.enabled=true;
sound.bell(true);
assert.equal(starts,5);
sound.bell(true);
repeat();
assert.equal(starts,10);
sound.bell(false);
assert.equal(repeat,undefined);
sound.enabled=false;
sound.bell(true);
repeat();
assert.equal(sound.ringing,true);
assert.equal(starts,10);
sound.bell(false);
