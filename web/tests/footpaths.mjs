import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {busyPath,mappedPaths} from '../src/footpaths.ts';
import {Scene,Vector3} from 'three';
import {Walkers} from '../src/walkers.ts';

const load=path=>JSON.parse(readFileSync(new URL('../public/routes/'+path+'.json',import.meta.url)));
const free=()=>false;
for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=load(name+'/route'),data=load(name+'/traffic');
  const sites=mappedPaths(pack,data);
  assert.equal(sites.length,name.endsWith('-full')?4:2);
  for(const path of sites){
    const front=path.distance-55;
    const fresh=()=>mappedPaths(pack,data).find(p=>p.way===path.way);
    const update=(p,t,bell=false,busy=free)=>p.update(t,front,8,bell,busy);
    assert(path.left< -5.5&&path.left> -8&&path.right>=2.6);
    const start=path.left;
    update(path,0,false,()=>true);
    assert.equal(path.limit,undefined);
    assert.equal(path.offset,start);
    update(path,10);
    assert.equal(path.offset,start,'Waiting time cannot count as walking');
    assert.equal(path.limit,path.distance-4);
    update(path,12);
    const paused=path.offset;
    update(path,12);
    assert.equal(path.offset,paused);
    update(path,20);
    assert.equal(path.offset,path.right);
    assert.equal(path.limit,undefined);
    const early=fresh();
    update(early,0,true);
    update(early,12);
    assert.equal(early.offset,start);
    assert(early.warned&&!early.walking);
    for(const fraction of [.2,.7]){
      const late=fresh();
      update(late,0);
      const t=(late.right-start)*fraction/1.55;
      update(late,t,true);
      assert.equal(late.returning,fraction<.5);
      assert.equal(late.limit,late.distance-4);
      update(late,t+1,true);
      update(late,t+3);
      assert.equal(late.offset,fraction<.5?start:late.right);
      assert.equal(late.limit,undefined);
    }
    const fast=fresh();
    fast.update(0,fast.distance-24,18,false,free);
    assert(!fast.walking);
    const traffic={runs:[],shared:[]},reservation={time:(_,t)=>t};
    const shared={actors:[]};
    const busy=()=>busyPath(path,0,front,traffic,reservation,shared);
    assert(!busy());
    shared.actors.push({pose:{distance:path.distance+28}});
    assert(busy(),'Leading vehicle tail still over crossing');
    shared.actors.length=0;
    traffic.runs.push({stops:[[-20,-10,path.opposing-120],[8,8,path.opposing+50]]});
    assert(busy(),'Approaching opposing tram');
    traffic.runs[0].stops=[[-1,8,path.opposing+35]];
    assert(!busy());
    traffic.shared.push({stops:[[2,12,path.distance-8]]});
    assert(busy(),'Incoming service starting at the crossing');
  }
}

// Keep a single character per path and hide surplus characters after a route change.
const scene=new Scene(),walkers=new Walkers(scene);
const paths=mappedPaths(load('outbound-full/route'),load('outbound-full/traffic'));
const world={pack:{stops:[]},streetState:{paths},at:d=>new Vector3(0,0,-d),
             tangent:()=>new Vector3(0,0,-1)};
const path=paths[0],front=path.distance-52;
const render=t=>walkers.render(world,front,t,{distance:Infinity},'closed',0);
path.update(1,front,7,false,free);
render(1);
const [actor]=scene.children.filter(o=>o.visible);
assert.equal(actor.position.x,path.left);
path.update(4,front,7,false,free);
render(4);
assert.equal(actor.position.x,path.offset);
assert.equal(actor.position.z,-path.along);
world.streetState.paths=[];
render(5);
assert(!actor.visible);
