import assert from 'node:assert/strict';
import {TramAudio} from '../src/audio.ts';

const target=()=>({setTargetAtTime(value){this.value=value}});
const layer=()=>({gain:target()});
const sound=new TramAudio();
sound.ctx={currentTime:0};
sound.enabled=true;
sound.motor={frequency:target()};
for(const name of ['master','roll','traction','air','flange','city'])sound[name]=layer();
sound.tyres=[layer(),layer()];
function listen(outside,doors){
  sound.update(0,0,0,doors,-1,'',outside,[0,.6]);
  assert.equal(sound.tyres[0].gain.value,0);
  return sound.tyres[1].gain.value*sound.master.gain.value;
}
const closed=listen(false,'closed'),open=listen(false,'open'),street=listen(true,'closed');
assert(0<closed&&closed<open&&open<street);
sound.silence();
assert.equal(sound.master.gain.value,0);
