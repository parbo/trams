import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Box3,Raycaster,Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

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
