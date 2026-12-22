import {Object3D,Quaternion,Vector3} from 'three';
import {placeCars,trackOrientation} from '../src/vehicle.ts';
import {readFileSync} from 'node:fs';
import {position} from '../src/traffic.ts';
import {curvedTrack} from '../src/rails.ts';
import assert from 'node:assert/strict';

for(let degrees=0;degrees<360;degrees++){
  const a=degrees*Math.PI/180;
  for(const grade of [-.08,0,.08]){
    const front=new Vector3(Math.sin(a),grade,Math.cos(a));
    const q=new Quaternion();
    trackOrientation(q,front,new Vector3());
    assert(new Vector3(0,0,-1).applyQuaternion(q).distanceTo(front.normalize())<1e-8);
    assert(Math.abs(new Vector3(1,0,0).applyQuaternion(q).y)<1e-8);
  }
}

for(const direction of ['outbound','inbound','outbound-full','inbound-full']){
  const {path,length_m}=JSON.parse(readFileSync(new URL('../public/routes/'+direction+'/route.json',import.meta.url)));
  const points=curvedTrack(path.map(p=>[p.distance_m,p.x,p.z,-p.y]));
  const cars=[new Object3D(),new Object3D(),new Object3D()];
  let previous;
  // Half a metre per frame at 30 fps is 54 km/h.
  for(let front=31;front<length_m;front+=.5){
    const {bogies}=placeCars(cars,front,d=>position(points,d));
    cars.forEach(({quaternion:q,position:p},i)=>{
      assert(Math.abs(new Vector3(1,0,0).applyQuaternion(q).y)<1e-8);
      if(previous)assert(previous[i].angleTo(q)<.15);
      if(i!==1){
        const pivot=new Vector3(0,0,i===0?-1.5:1.5).applyQuaternion(q).add(p);
        assert(pivot.distanceTo(bogies[i===0?0:3])<1e-7);
      }
    });
    previous=cars.map(car=>car.quaternion.clone());
  }
}
