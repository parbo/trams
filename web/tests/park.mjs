import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Raycaster,Vector3} from 'three';

const bytes=readFileSync(new URL('../public/models/brunnsparken.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const platforms=scene.getObjectByName('Brunnsparken');
const uv=scene.getObjectByName('NordstanGlass').geometry.getAttribute('uv');
assert(uv.count>=26);
for(let i=0;i<uv.count;i++){
  assert(uv.getX(i)>.25&&uv.getX(i)<.73);
  assert(uv.getY(i)>.22&&uv.getY(i)<.70);
}
const {originEasting,originNorthing}=platforms.userData;
const fountain=new Box3().setFromObject(scene.getObjectByName('Johanna'));
assert(fountain.max.y-fountain.min.y>7);

for(const name of ['inbound','outbound','inbound-full','outbound-full']){
  const p=JSON.parse(readFileSync(new URL('../public/routes/'+name+'/route.json',import.meta.url)));
  scene.position.set(originEasting-p.projection.origin_easting,0,p.projection.origin_northing-originNorthing);
  scene.updateMatrixWorld(true);
  const stop=p.stops.find(s=>s.name==='Brunnsparken');
  assert.equal(stop.platform_code,name.startsWith('out')?'B2':'C1');
  const ray=new Raycaster(),up=new Vector3(0,1,0),down=new Vector3(0,-1,0);
  let board=0;
  for(let offset=-85;offset<=80;offset++){
    const d=stop.distance_m+offset;
    const index=p.path.findIndex(q=>q.distance_m>d);
    const a=p.path[index-1],b=p.path[index];
    const at=q=>new Vector3(q.x,q.z,-q.y);
    const right=at(b).sub(at(a)).cross(up).normalize();
    const origin=at(a).lerp(at(b),(d-a.distance_m)/(b.distance_m-a.distance_m));
    if(offset<=-3&&offset>=-30){
      ray.set(origin.clone().addScaledVector(right,2).add(up),down);
      const [hit]=ray.intersectObject(platforms);
      assert(hit&&hit.distance>.62&&hit.distance<1.01,'Platform gap at '+name+' '+offset+' '+hit?.distance);
      board++;
    }
    for(const h of [.4,1.8,3.2]){
      for(const side of [-1,1]){
        ray.set(origin.clone().addScaledVector(up,h),right.clone().multiplyScalar(side));
        const [hit]=ray.intersectObject(scene);
        assert(!hit||hit.distance>1.41,'Obstruction at '+name+' '+offset+' '+hit?.distance);
      }
    }
  }
  console.log(name,stop.platform_code,board,'boarding samples and 166 clearance sections checked');
}
