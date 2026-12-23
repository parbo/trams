import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Box3,Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {PerspectiveCamera} from 'three';
import {Cab,frameCab} from '../src/cab.ts';

const camera=new PerspectiveCamera();
globalThis.document={createElement:()=>({})};
const cab=new Cab();
delete globalThis.document;
assert.equal(cab.interior.fog,null);
assert.equal(cab.root.parent,cab.interior);
const passes=[];
const renderer={autoClear:true,clearDepth(){passes.push('depth')},render(scene,lens){
  assert.equal(this.autoClear,false);
  assert.equal(lens,camera);
  passes.push(scene);
}};
cab.draw(renderer,camera);
assert.deepEqual(passes,['depth',cab.interior]);
assert.equal(renderer.autoClear,true);
camera.position.z=.2;
camera.rotation.x=-.1;
camera.updateMatrixWorld();
for(const [width,height] of [[360,669],[390,844],[320,568],[412,915]]){
  frameCab(camera,width,height,80);
  for(const point of [[1.56,.35,-1.63],[1.56,-.19,-1.63],[-.53,-.6,-.62],[.53,-.6,-.62]]){
    const p=new Vector3(...point).project(camera);
    assert(Math.abs(p.x)<1,'Cab edges cropped');
    assert((1-p.y)*height/2<height-235,'Desk behind controls');
  }
  frameCab(camera,width,height,null);
  assert(!camera.view.enabled&&camera.fov===65&&camera.aspect===width/height);
}

const bytes=readFileSync(new URL('../public/models/line2.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const room=scene.getObjectByName('Cab'),handle=scene.getObjectByName('TractionHandle');
assert(room&&handle);
const bounds=new Box3().setFromObject(room);
assert(bounds.max.x-bounds.min.x<2.75); // includes mirror arm
const hit=(x,y,z)=>new Raycaster(new Vector3(),new Vector3(x,y,z).normalize()).intersectObject(room)[0];
assert(hit(.8,.2,-1)?.point.z< -1.7,'Missing right-side mirror support');
for(const x of [-.8,-.4,0,.4,.65]){
  for(const y of [-.36,-.1,.2,.39])assert(!hit(x,y,-1),'Blocked windscreen '+[x,y,hit(x,y,-1)?.point.toArray()]);
}
for(const side of [-1,1])assert(!hit(side,0,0),'Blocked platform view');
assert(hit(0,0,1)&&hit(0,1,0)&&hit(0,-1,0));
for(const x of [-.52,0,.52]){
  const centre=new Vector3(x,-.49,-.69);
  const panel=hit(...centre.toArray());
  assert(panel&&panel.distance>centre.length()&&panel.distance<centre.length()+.08);
}
assert(new Box3().setFromObject(handle).max.y>.15);
