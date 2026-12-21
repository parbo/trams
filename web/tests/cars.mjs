import {RoadTraffic} from '../src/cars.ts';
import {roadMesh,deckWays} from '../src/roads.ts';
import {Vector3} from 'three';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const traffic=new RoadTraffic();
const tags={highway:'secondary',lanes:'2',maxspeed:'36'};
const road=(a,b,tags)=>roadMesh([[0,a],[0,b]],tags,(_,y)=>y*.05);
traffic.add('way/1',road(0,100,tags),tags);
traffic.add('way/2',road(100,200,tags),tags);
const [a,b]=traffic.roads.get('way/1');
assert(a.path[0][1]>0&&b.path[0][1]<0);
assert.equal(traffic.continuation(a),traffic.roads.get('way/2')[0]);
traffic.add('way/3',road(240,320,tags),{...tags,oneway:'yes'});
assert.equal(traffic.roads.get('way/3').length,1);
traffic.add('way/4',road(350,450,tags),{...tags,motor_vehicle:'no'});
assert(!traffic.roads.has('way/4'));
const player=new Vector3();
let followed=false;
for(let i=0;i<400;i++){
  traffic.render(i/10,player);
  for(const car of traffic.cars){
    if(car.lane===a)followed=car;
    assert(Math.abs(car.point.y+.05*car.point.z)<.001);
  }
  if(followed&&followed.lane!==a)break;
}
assert.equal(followed.lane,traffic.roads.get('way/2')[0]);
const paused=followed.point.clone();
traffic.render(traffic.last,player);
assert(paused.equals(followed.point));
traffic.remove('way/2');
assert(!traffic.cars.includes(followed));
traffic.restart();
assert(traffic.meshes.every(m=>m.count===0));
traffic.reset({path:[{x:-25,y:50,z:2.5},{x:25,y:50,z:2.5}]},{path:[],branch:{path:[]}});
traffic.add('way/5',road(0,100,tags),{...tags,oneway:'-1'});
const parts=traffic.roads.get('way/5');
assert.equal(parts.length,2,'Break the lane at both sides of the rails');
for(const lane of parts){
  assert(lane.path[0][3]<lane.path.at(-1)[3],'Reversed one-way road');
  assert(lane.path.every(p=>Math.abs(p[3]+50)>=5));
}
traffic.add('way/6',road(150,250,tags),{...tags,access:'private'});
assert(!traffic.roads.has('way/6'));

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const read=f=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+f,import.meta.url)));
  const pack=read('route.json'),data=read('traffic.json');
  traffic.reset(pack,data);
  for(const chunk of read('scenery/index.json').chunks){
    for(const f of read(chunk.url).features){
      if(f.kind!=='street'||f.geometry!=='LineString'||deckWays.has(f.id))continue;
      const mesh=roadMesh(f.coordinates,f.tags,()=>0);
      if(mesh)traffic.add(f.id,mesh,f.tags);
    }
  }
  let visible=0;
  for(const stop of pack.stops){
    traffic.restart();
    const player=new Vector3(stop.track_x,0,-stop.track_y);
    for(let i=0;i<18;i++){
      traffic.render(stop.arrival_s+i,player);
      for(const car of traffic.cars)assert(car.point.toArray().every(Number.isFinite));
    }
    if(traffic.cars.length)visible++;
  }
  console.log(name,traffic.roads.size,'streets, traffic near',visible,'stops');
  assert(visible>=pack.stops.length*.7);
}
