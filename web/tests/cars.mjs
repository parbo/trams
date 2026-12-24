import {RoadTraffic} from '../src/cars.ts';
import {roadMesh,deckWays,gardenBridge} from '../src/roads.ts';
import {Terrain,DistrictGround} from '../src/terrain.ts';
import {PerspectiveCamera,Vector3,Matrix4} from 'three';
import {position} from '../src/traffic.ts';
import {LampSites} from '../src/lampSites.ts';
import {NightLights,roadLighting} from '../src/night.ts';
import {air} from '../src/weather.ts';
import {curvedTrack} from '../src/rails.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const traffic=new RoadTraffic();
{
  const listener=new PerspectiveCamera();
  listener.position.y=.3;
  const car={point:new Vector3(8,0,0),speed:12};
  traffic.cars.push(car);
  const [left,right]=traffic.roadNoise(listener);
  assert(left===0&&right>0);
  listener.rotateY(Math.PI);
  assert.deepEqual(traffic.roadNoise(listener),[right,0]);
  car.point.x=25;
  assert(traffic.roadNoise(listener)[0]<right);
  car.speed=0;
  assert.deepEqual(traffic.roadNoise(listener),[0,0]);
  car.speed=12;
  car.point.x=66;
  assert.deepEqual(traffic.roadNoise(listener),[0,0]);
  traffic.restart();
}
const tags={highway:'secondary',lanes:'2',maxspeed:'36'};
const road=(a,b,tags)=>roadMesh([[0,a],[0,b]],tags,(_,y)=>y*.05);
traffic.add('way/1',road(0,100,tags),tags);
traffic.add('way/2',road(100,200,tags),tags);
const [a,b]=traffic.roads.get('way/1');
assert(a.path[0][1]>0&&b.path[0][1]<0);
traffic.add('way/3',road(240,320,tags),{...tags,oneway:'yes'});
assert.equal(traffic.roads.get('way/3').length,1);
traffic.add('way/4',road(350,450,tags),{...tags,motor_vehicle:'no'});
assert(!traffic.roads.has('way/4'));
const player=new Vector3();
let followed=false;
for(let i=0;i<400;i++){
  traffic.render(i/10,player);
  for(const car of traffic.cars){
    const matrix=new Matrix4();
    traffic.meshes[0].getMatrixAt(traffic.cars.indexOf(car),matrix);
    const forward=new Vector3(0,0,-1).transformDirection(matrix);
    const path=car.lane.path;
    const dir=position(path,car.distance+1.6).sub(position(path,car.distance-1.6)).normalize();
    assert.ok(forward.dot(dir)>.99);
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
// A through street split into OSM ways must not generate extra arrivals
// at each join. The car arriving from upstream must keep its identity.
{
  const through=new RoadTraffic();
  for(let i=0;i<4;i++)through.add('way/'+(i+1),road(i*50,i*50+50,tags),{...tags,oneway:'yes'});
  const entry=through.roads.get('way/1')[0];
  const seen=new Set();
  let reached=false;
  for(let i=0;i<=600;i++){
    through.render(i/10,player);
    for(const car of through.cars){
      if(i&&!seen.has(car))assert.equal(car.lane===entry,true,'Spawned at a street seam');
      if(car.lane===entry)seen.add(car);
      if(car.lane===through.roads.get('way/4')[0]&&seen.has(car))reached=true;
    }
    if(!i)for(const car of through.cars)seen.add(car);
  }
  assert(reached);
}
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

for(const dt of [.05,1]){
  const queue=new RoadTraffic();
  queue.add('way/1',road(0,100,tags),tags);
  queue.add('way/2',road(100,200,tags),tags);
  const approach=queue.roads.get('way/1')[0],exit=queue.roads.get('way/2')[0];
  const vehicle=(lane,distance,speed)=>({lane,distance,speed,point:position(lane.path,distance),paint:0});
  const follower=vehicle(approach,84,10),leader=vehicle(exit,2,0);
  queue.cars.push(follower,leader);
  exit.speed=0;
  for(let i=0;i<=5/dt;i++){
    queue.render(i*dt,player);
    if(i===0)assert(!queue.cars.some(c=>c.lane===approach&&c.distance>follower.distance),
      'Do not spawn a moving vehicle inside the stopping distance of the queue');
    if(i===1)assert(follower.speed>0&&follower.speed<10,'Brake before reaching the join');
    assert(leader.point.distanceTo(follower.point)>=5.9,'Leave room behind the queue');
  }
  assert(follower.speed<.25&&follower.distance>95,'Settle six metres behind the stopped car');
  exit.speed=10;
  for(let i=1;i<=6/dt;i++)queue.render(5+i*dt,player);
  assert(follower.lane===exit&&follower.speed>5,'Follow the departing queue across the join');
}

for(const dt of [.05,1])for(const height of [0,5]){
  const junction=new RoadTraffic();
  const street={...tags,oneway:'yes',width:'3.2'};
  const paths=[[[0,-45],[0,45]],[[-45,0],[45,0]]];
  for(const [i,path] of paths.entries()){
    junction.add('way/'+(i+1),roadMesh(path,street,()=>i*height),street);
    const lane=junction.roads.get('way/'+(i+1))[0];
    junction.cars.push({lane,distance:25,point:position(lane.path,25),speed:10,paint:0});
  }
  const [north,east]=junction.cars;
  for(let t=0;t<=12;t+=dt){
    junction.render(t,player);
    if(height)assert.equal(east.speed,10,'Overpass traffic yielded to road below');
    else assert(Math.abs(north.point.z)>3.15||Math.abs(east.point.x)>3.15,'Cars collided at intersection');
  }
  assert(north.point.z< -5&&east.point.x>5,'Cross traffic deadlocked');
}

for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const read=f=>JSON.parse(readFileSync(new URL('../public/routes/'+name+'/'+f,import.meta.url)));
  const pack=read('route.json'),data=read('traffic.json');
  const land=new Terrain(read('../terrain.json'),pack,data);
  const outer=name.endsWith('-full')?new DistrictGround(pack,data,land,read('../sources/southern-ground.json')):null;
  const height=(x,y)=>(land.ground(x,y)??outer?.ground(x,y)??1.5)-.15;
  traffic.reset(pack,data);
  for(const chunk of read('scenery/index.json').chunks){
    for(const f of read(chunk.url).features){
      if(f.kind!=='street'||f.geometry!=='LineString'||deckWays.has(f.id))continue;
      if(['way/28482584','way/28482587'].includes(f.id))continue;
      const mesh=gardenBridge(f.id,f.coordinates,f.tags,pack.projection.origin_easting)??roadMesh(f.coordinates,f.tags,height);
      if(mesh)traffic.add(f.id,mesh,f.tags);
    }
  }
  const rail=curvedTrack(pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]));
  const at=d=>position(rail,d);
  const sites=new LampSites([rail,curvedTrack(data.path),data.branch.path],
    pack.stops.map(stop=>stop.distance_m),at,traffic.roads);
  let conflicts=0,skipped=0,total=0;
  for(let d=0;d<pack.length_m;d+=32){
    const side=total++%2?1:-1;
    const right=at(d+1).sub(at(d-1)).setY(0).normalize().cross(new Vector3(0,1,0));
    const old=at(d).addScaledVector(right,side*5.8);
    if(!sites.clear(old))conflicts++;
    const pole=sites.pick(at,d,side,pack.length_m);
    if(!pole){skipped++;continue}
    assert.ok(sites.clear(pole));
    assert.ok(pole.distanceTo(at(d))<12);
  }
  console.log(name,{total,conflicts,skipped});
  assert.ok(skipped<total*.05);
  const night=new NightLights();
  night.sites=sites;
  air.darkness.value=1;
  let dark=0;
  for(const {distance_m:d} of pack.stops){
    night.update(d,pack.length_m,at,at(d),at(d+1).sub(at(d)).normalize(),traffic.meshes[0],[]);
    const origin=roadLighting.origin.value;
    for(let i=-30;i<=4;i++){
      const right=at(d+i+1).sub(at(d+i-1)).cross(new Vector3(0,1,0)).normalize();
      const p=at(d+i).addScaledVector(right,3);
      const pixel=Math.floor(p.x-origin.x)+256*Math.floor(p.z-origin.y);
      if(!roadLighting.texture.value.image.data[pixel*2])dark++;
    }
    for(const lamp of night.lamps)assert(sites.clear(lamp));
  }
  console.log(name,'dark platform samples',dark);
  assert.equal(dark,0);
  air.darkness.value=0;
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
