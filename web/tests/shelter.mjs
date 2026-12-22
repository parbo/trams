import assert from 'node:assert/strict';
import {Matrix4,Raycaster,Vector3} from 'three';
import {shelterFrame} from '../src/shelter.ts';
import {platformFurniture,furnitureLayer} from '../src/monitors.ts';

for(const length of [3.2,7,7.1,13,28,44,50.13]){
  const frame=shelterFrame(length,3.8,2.87);
  const [solid,glass]=frame.children;
  assert.equal(frame.children.length,2);
  const pitch=length/glass.count;
  const matrix=new Matrix4();
  let seats=0;
  for(let i=0;i<solid.count;i++){
    solid.getMatrixAt(i,matrix);
    const [width,height]=new Vector3().setFromMatrixScale(matrix).toArray();
    const centre=new Vector3().setFromMatrixPosition(matrix);
    assert(Math.abs(centre.x)+width/2<=length/2);
    assert(centre.y+height/2<=2.871);
    if(Math.abs(centre.y-.47)<.001){
      seats++;
      assert(width<=2.601);
    }
  }
  assert.equal(seats,glass.count);
  assert(seats>=length/7);
  const ray=new Raycaster();
  for(let i=1;i<glass.count;i++)for(const offset of [-.6,0,.6]){
    ray.set(new Vector3(i*pitch-length/2+offset,1,-4),new Vector3(0,0,1));
    assert.equal(ray.intersectObject(frame).length,0);
  }
  platformFurniture(frame);
  assert(frame.children.every(m=>m.layers.isEnabled(furnitureLayer)&&!m.layers.isEnabled(0)));
}
