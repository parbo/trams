import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {movement,nearby,position,Reservation} from '../src/traffic.ts';
import {Switch} from '../src/switch.ts';

{
  const path=[[0,0,0,0],[242,242,0,0],[500,500,0,0]];
  const runs=[0,2].map(t=>({stops:[[t,t,0],[t+100,t+100,500]]}));
  const lock=new Reservation(path,new Vector3(242,0,0));
  // No switch failure. Timetable conflicts must still delay the follower
  // in the simulation, including its boarding and crossing checks.
  for(let t=-1;t<=150;t++){
    lock.update({path,runs},t,false);
    const fronts=runs.map(run=>movement(run,lock.time(run,t))?.distance);
    if(fronts.every(d=>d!==undefined))assert(fronts[0]-fronts[1]>=40,'Opposing platform overlap at '+t);
    assert.equal(lock.occupied,fronts.some(d=>d>200&&d<310));
    if(t===6||t===52){
      const chapter=new Reservation(path,new Vector3(242,0,0));
      chapter.update({path,runs},t,false);
      assert.deepEqual(runs.map(run=>movement(run,chapter.time(run,t))?.distance),fronts);
      assert.equal(chapter.occupied,lock.occupied);
    }
    if(t===150)assert.deepEqual(fronts,[undefined,undefined]);
  }
}

{
  const path=[[0,0,0,0],[242,242,0,0],[500,500,0,0]];
  const runs=[0,12,24].map(t=>({stops:[[t,t,0],[t+100,t+100,500]]}));
  const lock=new Reservation(path,new Vector3(242,0,0));
  const front=(i,t)=>movement(runs[i],lock.time(runs[i],t)).distance;
  const delayed=new Reservation(path,new Vector3(242,0,0));
  for(let t=0;t<=100;t++){
    lock.update({path,runs},t,t>=50);
    // A missed update must preserve the queue and switch occupancy.
    if([0,49,50,80,100].includes(t)){
      delayed.update({path,runs},t,t>=50);
      assert.deepEqual(runs.map(r=>delayed.time(r,t)),runs.map(r=>lock.time(r,t)));
      assert.equal(delayed.occupied,lock.occupied);
    }
    if(t===50)assert.ok(lock.occupied);
    if(t>=55){
      assert.ok(front(1,t)<=200);
      assert.ok(front(2,t)<=front(1,t)-40);
    }
  }
  assert.equal(lock.occupied,false);
  for(let t=101;t<=108;t++)lock.update({path,runs},t,false);
  assert.ok(front(1,108)>200);
  assert.ok(front(2,108)<=front(1,108)-40);
}

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const load=file=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+file+'.json',import.meta.url)));
  const data=load('traffic'),route=load('route');
  // Hold the Domkyrkan points long enough for the queue to reach another
  // service's first stop. Check simulation positions before any render culling.
  const points=new Switch(route,0,true,0);
  const p=route.path.find(q=>q.id===points.site.id);
  const lock=new Reservation(data.path,new Vector3(p.x,p.z,-p.y));
  const completed=new Set();
  const start=Math.min(...data.runs.map(run=>run.stops[0][0]));
  const end=Math.max(...data.runs.map(run=>run.stops.at(-1)[0]))+3600;
  for(let t=start;t<=end;t++){
    lock.update(data,t,t>=22000&&t<23800);
    const fronts=[];
    for(const run of data.runs){
      const pose=movement(run,lock.time(run,t));
      if(!pose)continue;
      if(pose.distance===run.stops.at(-1)[2])completed.add(run);
      fronts.push(pose.distance);
    }
    fronts.sort((a,b)=>a-b);
    for(let i=1;i<fronts.length;i++)
      assert(fronts[i]-fronts[i-1]>=40,name+' opposing overlap at '+t);
    if(t===end)assert.equal(fronts.length,0,name+' queue did not drain');
  }
  assert.equal(completed.size,data.runs.length);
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
