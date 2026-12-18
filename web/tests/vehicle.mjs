import {Quaternion,Vector3} from 'three';
import {trackOrientation} from '../src/vehicle.ts';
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
