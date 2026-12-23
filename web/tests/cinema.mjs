import assert from 'node:assert/strict';
import * as T from 'three';
import {RenderBudget} from '../src/quality.ts';
import {Cinema} from '../src/cinema.ts';

const budget=new RenderBudget(true,false);
function run(seconds,fps){
  for(let i=0;i<seconds*fps;i++)budget.sample(1/fps);
}
run(5,30);
assert.equal(budget.level,3);
run(15,60);
assert.equal(budget.level,3);
run(20,60);
assert.equal(budget.level,4);
assert.ok(budget.ratio(3840,2160,2)**2*3840*2160<=3000001);
budget.choose('balanced');
run(10,20);
assert.equal(budget.level,2);
assert.equal(new RenderBudget(true,true).level,1);

Object.assign(globalThis,{innerWidth:1280,innerHeight:720,devicePixelRatio:1,matchMedia:()=>({matches:false})});
for(const supported of [true,false]){
  let calls=0,target=null;
  const renderer={extensions:{has:()=>supported},shadowMap:{},domElement:{width:1280,height:720},
    setPixelRatio(){},setSize(){},setRenderTarget(t){target=t},render(){calls++},
    getClearAlpha(){return 1},setClearAlpha(){}};
  const cinema=new Cinema(renderer,new T.DirectionalLight());
  cinema.choose('high');
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const projection=camera.projectionMatrix.clone();
  const draw=()=>cinema.render(scene,camera,1/60);
  draw();
  assert.equal(calls,supported?5:1);
  assert.equal(target,null);
  assert.ok(camera.projectionMatrix.equals(projection));
  if(!supported)continue;
  assert.equal(cinema.u.useHistory.value,false);
  draw();
  assert.equal(cinema.u.useHistory.value,true);
  camera.position.x+=10;
  draw();
  assert.equal(cinema.u.useHistory.value,false);
  cinema.choose('balanced');
  draw();
  assert.equal(cinema.u.useHistory.value,false);
  assert.equal(cinema.u.hasMotion.value,false);
  cinema.choose('low');
  calls=0;
  draw();
  assert.equal(calls,1);
}
