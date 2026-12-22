import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TramAudio} from '../src/audio.ts';

const read=path=>readFileSync(new URL(path,import.meta.url));
const sounds=JSON.parse(read('../../tools/swedish-phonemes.json'));
for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  for(const stop of JSON.parse(read('../public/routes/'+name+'/route.json')).stops)
    assert(sounds[stop.name]);
}
assert(sounds.Domkyrkan.includes('ɕ'));
assert(sounds.Brunnsparken.includes('ɵnn'));
for(const name of Object.keys(sounds))assert(read('../public/sv/'+name+'.mp3').length>3000);

const scheduled=[],requests=[];
const sound=new TramAudio();
globalThis.fetch=async url=>{
  requests.push(url);
  return {ok:true,arrayBuffer:async()=>url};
};
const c={currentTime:42,decodeAudioData:async url=>({url,duration:1.75}),
  createBufferSource:()=>({
    connect(){},
    start(when){this.when=when;scheduled.push(this)},
    stop(){this.cancelled=true}
  })};
await sound.announce(c,'Grönsakstorget',false);
assert.deepEqual(requests,['/sv/Gr%C3%B6nsakstorget.mp3']);
await sound.announce(c,'Domkyrkan',true);
assert(scheduled[0].cancelled);
assert.deepEqual(scheduled.slice(1).map(s=>[s.buffer.url,s.when]),[
  ['/sv/next.mp3',42],['/sv/Domkyrkan.mp3',43.75]]);
sound.silence();
assert(scheduled.every(s=>s.cancelled));
const pending=sound.announce(c,'Brunnsparken',true);
sound.reset();
await pending;
assert.equal(scheduled.length,3);
assert.equal(requests.filter(url=>url==='/sv/next.mp3').length,1);

// Interrupt both downloads before the first upcoming announcement is ready.
for(const action of ['silence','reset','toggle']){
  const audio=new TramAudio();
  audio.ctx=c;
  audio.enabled=true;
  audio.master={gain:{setTargetAtTime(){}}};
  const downloads=[];
  globalThis.fetch=(url,{signal})=>new Promise((resolve,reject)=>{
    downloads.push(signal);
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  });
  const loading=audio.announce(c,'Brunnsparken',true);
  assert.equal(downloads.length,2);
  audio[action]();
  assert(downloads.every(signal=>signal.aborted),action);
  await loading;
  assert.equal(scheduled.length,3);
}
