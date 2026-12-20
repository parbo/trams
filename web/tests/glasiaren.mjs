import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Shape,Vector2,Raycaster,Vector3} from 'three';
import {glasiaren} from '../src/glasiaren.ts';

for(const direction of ['outbound-full','inbound-full']){
  const read=file=>JSON.parse(readFileSync(new URL('../public/routes/'+direction+'/'+file,import.meta.url)));
  const feature=read('scenery/index.json').chunks.flatMap(c=>read(c.url).features)
    .find(f=>f.id==='way/215300276');
  const ring=feature.coordinates[0];
  const mesh=glasiaren(new Shape(ring.map(([x,y])=>new Vector2(x,y))),3);
  mesh.updateMatrixWorld();
  const [x,y]=ring[5];
  for(let floor=0;floor<5;floor++){
    const ray=new Raycaster(new Vector3(x+15,5+floor*4,-y+30),new Vector3(0,0,-1));
    const [hit]=ray.intersectObject(mesh);
    assert.equal(hit.face.materialIndex,1);
    assert(Math.abs(hit.uv.y-floor-.5)<.001);
    assert(hit.uv.x>1&&hit.uv.x<32);
  }
}
