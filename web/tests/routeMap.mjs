import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeMap} from '../src/routeMap.ts';
import {curvedTrack} from '../src/rails.ts';
import {position} from '../src/traffic.ts';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  const track=curvedTrack(pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]));
  const at=d=>position(track,d);
  for(let first=0;first<pack.stops.length-1;first++){
    const map=routeMap(pack,first,at);
    assert.equal(map.stops.length,pack.stops.length-first);
    assert.deepEqual(map.path[0],map.stops[0]);
    for(const [i,p] of map.stops.entries()){
      assert.deepEqual(p,map.project(at(pack.stops[first+i].distance_m)));
      assert(p.x>=18&&p.x<=242&&p.y>=23&&p.y<=297);
    }
    const xs=map.stops.map(p=>p.x),ys=map.stops.map(p=>p.y);
    assert(Math.max(...xs)-Math.min(...xs)>150||Math.max(...ys)-Math.min(...ys)>180,
      name+' chapter '+first+' is too small');
  }
}
