import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {movement,nearby,position} from '../src/traffic.ts';

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const load=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file+'.json',import.meta.url)));
  const data=load('traffic'),route=load('route');
  const services=new Set(data.runs.map(run=>run.line));
  for(const line of ['1','2','5','6','7'])assert(services.has(line));
  for(const run of data.runs){
    assert.equal(movement(run,run.stops[0][0]-1),undefined);
    let previous=-Infinity;
    for(const [arrival,,distance] of run.stops){
      assert.equal(movement(run,arrival).distance,distance);
      assert.equal(movement(run,arrival+3).doors,'open');
      assert(position(data.path,distance).toArray().every(Number.isFinite));
      assert(distance>previous);
      previous=distance;
    }
    assert.equal(movement(run,run.stops.at(-1)[0]+10),undefined);
  }
  if(name==='inbound'){
    const stop=route.stops[0];
    const player=new Vector3(stop.track_x,3,-stop.track_y);
    const early=nearby(data,stop.arrival_s,player);
    assert.equal(early[0].run.line,'5');
    assert(early[0].range<60);
    assert.equal(early[0].run.destination,'Länsmansgården');
    assert.deepEqual(nearby(data,stop.arrival_s,player),early);
  }
  console.log(name,data.runs.length,'scheduled movements checked');
}
