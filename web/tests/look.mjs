import assert from 'node:assert/strict';
import {dragLook,ViewGesture,zoomDistance} from '../src/look.ts';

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

const gesture=new ViewGesture();
assert(gesture.down(1,20,80));
assert(gesture.down(2,220,80));
assert(!gesture.down(3,120,80));
const pinch=gesture.move(2,120,80);
assert.deepEqual(pinch,{dx:0,dy:0,scale:2});
assert.equal(zoomDistance(34,pinch.scale,false),68);
assert.equal(zoomDistance(4.7,pinch.scale,true),9);
assert.equal(gesture.move(2,220,80).scale,.5);
gesture.up(1);
assert.deepEqual(gesture.move(2,230,83),{dx:10,dy:3,scale:1});
gesture.up(2);
assert.equal(gesture.move(2,1,1),undefined);
assert.equal(zoomDistance(10,.5,false),9);
assert.equal(zoomDistance(3,.5,true),2.8);
assert.equal(zoomDistance(98,1.25,false),100);
