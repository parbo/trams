import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Switch} from '../src/switch.ts';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  const auto=new Switch(pack,0,false,1);
  const front=auto.distance-8;
  auto.update(0,front-80,0,0);
  assert.equal(auto.confirmed,auto.site.other);
  auto.update(1,front-75,0,0);
  assert.equal(auto.confirmed,auto.site.required);
  assert.equal(auto.limit,undefined);
  const sw=new Switch(pack,0,true,1);
  const key=k=>sw.action(k,front,0,true);
  const walk=dir=>sw.update(100,front,dir,20);
  walk(1);
  assert.equal(sw.limit,front);
  sw.action('k',front,1,true);
  assert.equal(sw.secured,false);
  key('k');key('f');walk(1);key('l');
  assert.equal(sw.lever,'holder');
  assert.equal(sw.aligned,false);
  walk(-1);key('f');key('l');
  assert.equal(sw.lever,'hand');
  key('f');walk(1);key('l');
  assert.equal(sw.lever,'socket');
  assert.equal(sw.confirmed,null);
  const reset=new Switch(pack,0,true,1);
  assert.equal(reset.lever,'holder');
  assert.equal(reset.outside,false);
  key('l');walk(-1);
  assert.ok(sw.atPoints&&sw.aligned);
  key('l');walk(-1);key('f');key('k');
  assert.ok(sw.secured&&!sw.outside);
  key('l');key('k');
  assert.equal(sw.lever,'holder');
  assert.equal(sw.secured,false);
}
