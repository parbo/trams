import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Mesh,Raycaster,Scene,Vector3} from 'three';
import {Walkers} from '../src/walkers.ts';
import {platformGeometry} from '../src/platform.ts';
import {curvedTrack} from '../src/rails.ts';
import {position} from '../src/traffic.ts';

const up=new Vector3(0,1,0),ray=new Raycaster();
for(const name of ['outbound','inbound','outbound-full','inbound-full']){
  const pack=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  const track=curvedTrack(pack.path.map(p=>[p.distance_m,p.x,p.z,-p.y]));
  const at=d=>position(track,d);
  const scene=new Scene(),walkers=new Walkers(scene);
  const world={pack,at,tangent:d=>at(d+1).sub(at(d-1)).normalize()};
  for(const stop of pack.stops){
    const mesh=new Mesh(platformGeometry(stop.distance_m,at));
    function checkFeet(riders,error,time){
      for(const rider of riders.filter(r=>r.visible)){
        ray.set(rider.position.clone().add(up),new Vector3(0,-1,0));
        const [hit]=ray.intersectObject(mesh);
        assert(hit&&Math.abs(hit.distance-1)<.08,[name,stop.name,error,time,hit?.distance].join(' '));
      }
    }
    walkers.reset();
    walkers.render(world,stop.distance_m,0,{distance:Infinity},'closed',0);
    const boarding=scene.children.slice(11,16),leaving=scene.children.slice(6,11);
    checkFeet(boarding,0,0);
    // Sample the walk to the queue before entry, then the alighters after exit.
    for(let k=-75;k<=75;k++){
      const error=k/10;
      for(const time of [1,2,3,4,4.2,5]){
        walkers.render(world,stop.distance_m+error,time,{distance:Infinity},'open',time);
        checkFeet(time===5?leaving:boarding,error,time);
      }
    }
    for(let offset=-29.75;offset<4;offset+=.5){
      const d=stop.distance_m+offset;
      const right=at(d+1).sub(at(d-1)).cross(up).normalize();
      for(const x of [1.4,1.7,3.28,4.18]){
        const origin=at(d).addScaledVector(right,x).add(up);
        ray.set(origin,new Vector3(0,-1,0));
        const [hit]=ray.intersectObject(mesh);
        const label=[name,stop.name,offset,x,hit?.distance].join(' ');
        if(x===1.4)assert(!hit,label);
        else assert(hit&&Math.abs(hit.distance-.82)<.015,label);
      }
    }
  }
  console.log(name,pack.stops.length,'platforms checked');
}
