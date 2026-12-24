import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Switch} from '../src/switch.ts';
import {Street} from '../src/street.ts';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  const auto=new Switch(pack,0,false,1);
  const front=auto.distance-8;
  for(const midway of [false,true]){
    const points=new Switch(pack,0,true,1);
    for(const args of [[front,1,true],[front,0,false],[front-25,0,true],[front+1,0,true]]){
      points.action('q',...args);
      assert(!points.aligned);
    }
    if(midway){
      for(const k of ['k','l','f'])points.action(k,front,0,true);
      points.update(0,front,1,20);
      points.action('l',front,0,true);
      assert.equal(points.lever,'socket');
    }
    for(const occupied of [true,false]){
      Street.prototype.action.call({points,occupied},'q',{distance_m:front,speed_mps:0},true);
      assert.equal(points.aligned,!occupied);
    }
    assert(!points.outside&&!points.secured&&points.atDoor);
    assert.equal(points.lever,'holder');
  }
  auto.update(0,front-80,0,0);
  assert.equal(auto.confirmed,auto.site.other);
  auto.update(1,front-75,0,0);
  assert.equal(auto.confirmed,auto.site.required);
  assert.equal(auto.limit,undefined);
  // Pressing Q after a successful automatic change must not apply the
  // parking brake or cancel a queued door command in the input handler.
  const moving={distance_m:front-60,speed_mps:8};
  assert.equal(Street.prototype.action.call({points:auto,occupied:false},'q',moving,false),false);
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
