import assert from 'node:assert/strict';
import {Group,Scene,Vector3} from 'three';
import {DoorMonitors,furnitureLayer,platformFurniture} from '../src/monitors.ts';

const panel={hidden:true},feeds=new DoorMonitors(panel);
const scene=new Scene(),cars=[new Group(),new Group(),new Group()];
const shelter=new Group(),roof=new Group();
shelter.add(roof);
platformFurniture(shelter);
assert(roof.layers.isEnabled(furnitureLayer));
cars.forEach((car,i)=>{
  car.position.set(200+i,15,350+i*10);
  car.rotation.set(.04,.4+i*.22,0);
  car.updateMatrixWorld();
});
let target=null,count=0;
const renderer={
  getRenderTarget:()=>target,
  setRenderTarget:t=>target=t,
  render(_,camera){
    const i=count++%3;
    assert(!camera.layers.test(roof.layers));
    assert(camera.layers.test(cars[i].layers));
    assert.deepEqual(target.scissor.toArray(),[320*i,0,320,200]);
    camera.updateMatrixWorld();
    for(const z of [[-3.73,3.14],[0],[-3.65,3.65]][i]){
      for(const x of [1.4,2.1,2.7])for(const y of [.2,2.05])for(const dz of [-.4,.4]){
        const point=cars[i].localToWorld(new Vector3(x,y,z+dz)).project(camera);
        assert(point.toArray().every(n=>Math.abs(n)<1),[i,x,y,z+dz,point.toArray()].join(' '));
      }
    }
  }
};
for(const [time,active,expected] of [[0,false,0],[1,true,3],[1.04,true,3],[1.2,true,6],
  [1.21,false,6],[1.23,true,9],[0,true,12],[2,false,12]]){
  feeds.capture(renderer,scene,cars,time,active);
  assert.equal(panel.hidden,!active);
  assert.equal(count,expected);
  assert.equal(target,null);
}
