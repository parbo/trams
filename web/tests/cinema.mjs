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
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const sun=new T.DirectionalLight();
  scene.add(sun);
  const cinema=new Cinema(renderer,sun);
  const wide=scene.children[1];
  cinema.choose('high');
  assert.equal(wide.visible,supported);
  const projection=camera.projectionMatrix.clone();
  const draw=()=>cinema.render(scene,camera,1/60);
  draw();
  assert.equal(calls,supported?5:1);
  assert.equal(target,null);
  assert.ok(camera.projectionMatrix.equals(projection));
  if(!supported)continue;
  assert.equal(cinema.u.useHistory.value,false);
  assert.equal(wide.intensity,0);
  assert.equal(wide.shadow.needsUpdate,true);
  scene.updateMatrixWorld();
  wide.shadow.updateMatrices(wide);
  for(let i=0;i<16;i++){
    const angle=i*Math.PI/8;
    const point=new T.Vector3(215*Math.cos(angle),0,215*Math.sin(angle));
    point.applyMatrix4(wide.shadow.matrix);
    assert.ok(point.toArray().every(x=>x>0&&x<1));
  }
  wide.shadow.needsUpdate=false;
  draw();
  assert.equal(wide.shadow.needsUpdate,false);
  assert.equal(cinema.u.useHistory.value,true);
  camera.position.x+=10;
  draw();
  assert.equal(wide.shadow.needsUpdate,true);
  assert.equal(cinema.u.useHistory.value,false);
  cinema.choose('balanced');
  assert.equal(wide.visible,false);
  draw();
  assert.equal(cinema.u.useHistory.value,false);
  assert.equal(cinema.u.hasMotion.value,false);
  cinema.choose('low');
  calls=0;
  draw();
  assert.equal(calls,1);
}
