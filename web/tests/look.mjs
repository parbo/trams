import assert from 'node:assert/strict';
import {dragLook} from '../src/look.ts';

for(const exterior of [false,true])for(const walking of [false,true]){
  for(const x of [false,true])for(const y of [false,true]){
    const view={yaw:0,pitch:.3,zoom:walking?4.7:34};
    dragLook(view,25,25,exterior,walking,x,y);
    assert.equal(view.yaw>0,!x);
    assert.equal(view.pitch>.3,!y);
    dragLook(view,-25,-25,exterior,walking,x,y);
    assert(Math.abs(view.pitch-.3)<1e-8&&view.yaw===0);
    dragLook(view,0,-2000,exterior,walking,false,false);
    const min=view.pitch;
    dragLook(view,0,1,exterior,walking,false,false);
    assert(view.pitch>min);
  }
}
